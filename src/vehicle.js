// Shared vehicle controller. Every car skin uses this one.
//
// RELAXED ARCADE DRIFT — the physics is faked on purpose.
//   1. The ROAD moves the car: it rolls along the road's line (and over its hills)
//      at a steady speed, easing off a little in tight hairpins.
//   2. The wheel slides the car SIDEWAYS across the road. Let go and it eases back
//      to the middle. It can never leave the road.
//   3. The car BODY swings into a drift angle on a soft spring, so flicking left-right
//      swings the tail through. The front wheels point where the car is going (countersteer).
//
// Conventions (also used by the visuals and camera):
//   Y up. heading 0 = +Z. forward = (sin h, cos h), right = (-cos h, sin h).
//   Turning right makes heading smaller. steer / yawRate / steerAngle: + = right.

import { TUNING } from './tuning.js';

// Wheel layout shared by all car skins (metres). Car faces +Z, pivot on the ground
// halfway between the axles. Car local +X is the car's LEFT.
export const CAR = {
  cgToFront: 1.25,
  cgToRear: 1.3,
  trackWidth: 1.55,
  wheelRadius: 0.32,
};

export const PHYSICS_DT = 1 / 240;
const DEG = Math.PI / 180;

export function createVehicle() {
  return {
    x: 0, y: 0, z: 0, heading: 0, pitch: 0,
    vx: 0, vz: 0,
    roadDist: 0,      // metres travelled along the road
    roadHeading: 0,   // direction of the road here
    roadTurn: 0,      // rad/s the road is bending (+ = right)
    offset: 0,        // metres sideways from the road's middle (+ = right)
    latVel: 0,        // sideways speed (m/s)
    steerSmooth: 0,   // smoothed steering (-1..1)
    bodyYaw: 0,       // body turned into the drift, relative to the road (+ = nose right)
    bodyYawVel: 0,
    yawRate: 0,
    steer: 0,
    steerAngle: 0,
    drift: 0,         // 0..1, how much the car is drifting (sound, tyre smoke, readout)
    slipAngle: 0,
    speed: 0,
    forwardSpeed: 0,
    latAccel: 0,
    longAccel: 0,
    wheelSpin: 0,
    started: false,
    travel: 0,        // direction the car is actually moving (free drift)
    drifting: false,  // free drift: tyres have let go
    driftAmt: 0,      // 0..1 how loose the rear tyres are
    wantAngle: 0,     // drift angle the player is asking for (eased)
    travelRate: 0,    // how fast the travel direction turns (+ = right)
  };
}

const _r = {};
const _a = {};

// pedals (Mode 2 only): { gas, brake, handbrake } each 0..1. Without pedals = Mode 1.
export function stepVehicle(s, steerInput, dt, road, T = TUNING, pedals = null) {
  if (pedals) return stepManual(s, steerInput, pedals, dt, road, T);
  if (T.handling === 'rails') return stepRails(s, steerInput, dt, road, T);
  return stepFree(s, steerInput, dt, road, T);
}

const angleDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// ─────────────────────────────────────────────────────────────
// FREE DRIFT (default) — assisted, CarX-style.
//
// Real ingredients (simplified): the car has a velocity (with momentum), a heading and
// a yaw rate. Tyres grip SIDEWAYS: they bleed off the car's sideways speed, strongly
// when gripping, weakly once the rear has broken loose (drifting). Because the sideways
// speed is bled off slowly in a drift, the car keeps sliding with its nose pointed into
// the corner, and the more sideways it is, the tighter it turns. The auto throttle
// pushes along the nose and keeps the speed up.
//
// The assists (the game secretly does the hard work):
//   • Wheel = how much drift you want. Turn left → the car swings into a left drift and
//     holds an angle that matches how far you turn. You never balance it yourself.
//   • Automatic countersteer: the front wheels point where the car is going, and the
//     nose is steered to hold your chosen angle, so it doesn't spin or snap straight.
//   • Smooth transitions: turn the other way and the tail swings across in one motion;
//     the tyres stay loose through the swing so momentum carries it.
//   • Let go: the car eases out of the slide and grips again.
//   • Road help: if you're about to run off the road the car is nudged back along it;
//     the edges are soft cushions. You still choose the line.
// ─────────────────────────────────────────────────────────────
function stepFree(s, steerInput, dt, road, T) {
  if (!s.started) {
    road.sample(s.roadDist, _r);
    s.x = _r.x; s.z = _r.z; s.y = _r.y;
    s.heading = s.travel = s.roadHeading = _r.heading;
    s.vx = 0; s.vz = 0; s.yawRate = 0; s.wantAngle = 0; s.driftAmt = 0;
    s.started = true;
  }
  s.steer = steerInput;
  s.steerSmooth += (steerInput - s.steerSmooth) * (1 - Math.exp(-T.steerResponse * dt));
  const u = s.steerSmooth;

  // car axes and velocity in the car's own frame
  let fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  let rx = -fz, rz = fx;
  let vF = s.vx * fx + s.vz * fz;                    // forward speed
  let vL = s.vx * rx + s.vz * rz;                    // sideways speed (+ = sliding to the car's right)
  const speed0 = Math.hypot(vF, vL);
  // drift angle β: + = nose LEFT of where the car is going
  const beta = speed0 > 0.5 ? Math.atan2(vL, Math.max(0.1, vF)) : 0;
  const prevTravel = s.travel;

  // ── 1. how much drift you ask for (eased, so the car never snaps) ──
  const dead = Math.abs(u) < 0.06 ? 0 : (Math.abs(u) - 0.06) / 0.94 * Math.sign(u);
  // a curve: even a modest turn of the wheel gives a properly sideways drift
  const target = -Math.sign(dead) * Math.pow(Math.abs(dead), T.angleCurve) * T.holdAngle * DEG; // wheel left (u<0) → nose left (β>0)
  // The angle moves like a pendulum with weight: it swings into the drift, carries a
  // touch past and settles (more swing on big left-right changes, never a wobble).
  const releasing = Math.abs(target) < Math.abs(s.wantAngle) && Math.sign(target) === Math.sign(s.wantAngle);
  const w = releasing ? T.releaseEase * 1.6 : T.angleEase * 1.35;   // spring speed
  const z = releasing ? 1 : T.swingDamping;                           // 1 = no overshoot
  s.angleVel = s.angleVel || 0;
  s.angleVel += (w * w * (target - s.wantAngle) - 2 * z * w * s.angleVel) * dt;
  s.wantAngle += s.angleVel * dt;
  const capA = T.maxDriftAngle * DEG * 0.85;
  if (Math.abs(s.wantAngle) > capA) { s.wantAngle = Math.sign(s.wantAngle) * capA; s.angleVel = 0; }

  // ── 2. tyres: gripping or broken loose (stays loose through left-right swings) ──
  const loose = Math.abs(beta) > T.driftStart * DEG || Math.abs(s.wantAngle) > T.driftStart * DEG;
  s.driftAmt += ((loose && speed0 > 6 ? 1 : 0) - s.driftAmt) * (1 - Math.exp(-(loose ? 6 : 1.8) * dt));
  s.drifting = s.driftAmt > 0.5;
  const sideGrip = T.gripLat + (T.driftLat - T.gripLat) * s.driftAmt;

  // ── 3. nose: automatic countersteer holds the chosen angle ──
  // turn with the slide's own path, plus steer the angle toward what you asked for
  const pathRate = s.travelRate || 0;                // how fast the slide's direction is turning (+ = right)
  // gripping: the wheel simply turns the car (small inputs = gentle, precise corrections)
  const gripYaw = u * T.gripTurn * DEG * Math.min(1, speed0 / 8);
  // drifting: follow the slide's own path and steer the angle toward what you asked for
  const driftYaw = pathRate - T.assist * (s.wantAngle - beta);
  let wantYaw = gripYaw + (driftYaw - gripYaw) * s.driftAmt;
  // hands off the wheel: the car calmly finds its way along the road by itself
  // (fades out as soon as you steer, so you're always the one driving)
  const free = Math.max(0, 1 - Math.abs(u) / 0.15);
  if (free > 0 && T.handsOff > 0) {
    road.sample(s.roadDist + 8 + speed0 * 0.6, _r);
    const aim = Math.atan2(_r.x - s.x, _r.z - s.z);
    wantYaw -= T.handsOff * angleDiff(aim, s.travel) * free;
  }
  const maxYaw = T.turnRate * DEG * (1 + 0.6 * s.driftAmt) * Math.min(1, speed0 / 5);
  wantYaw = Math.max(-maxYaw, Math.min(maxYaw, wantYaw));
  s.yawRate += (wantYaw - s.yawRate) * (1 - Math.exp(-T.yawResponse * dt));
  // spin protection: past the comfortable angle the nose is caught firmly
  const maxA = T.maxDriftAngle * DEG;
  if (Math.abs(beta) > maxA * 0.85) {
    const over = (Math.abs(beta) - maxA * 0.85) / (maxA * 0.15);
    s.yawRate += Math.sign(beta) * Math.min(1, over) * 6 * dt * Math.abs(s.yawRate + 1);
  }
  s.heading -= s.yawRate * dt;                       // + yawRate = turning right = heading down

  // ── 4. forces on the velocity (in the new car frame) ──
  fx = Math.sin(s.heading); fz = Math.cos(s.heading);
  rx = -fz; rz = fx;
  vF = s.vx * fx + s.vz * fz;
  vL = s.vx * rx + s.vz * rz;
  // sideways grip bleeds off sideways speed. Tyres have a limit (they saturate), so the
  // car can't turn tighter than its grip allows: in a drift it carves a wide arc.
  const spdBefore = Math.hypot(vF, vL);
  const maxLat = (T.gripLimit + (T.driftLimit - T.gripLimit) * s.driftAmt) * dt;
  const dL = Math.max(-maxLat, Math.min(maxLat, vL * (1 - Math.exp(-sideGrip * dt))));
  vL -= dL;
  // momentum: the slide's energy mostly carries on (the velocity swings round, it doesn't vanish)
  const spdAfter = Math.hypot(vF, vL);
  if (spdAfter > 0.01) {
    const keep = spdAfter + (spdBefore - spdAfter) * T.momentum;
    // the kept speed goes along the nose: the velocity swings toward where the car points
    vF = Math.sign(vF || 1) * Math.sqrt(Math.max(0, keep * keep - vL * vL));
  }
  // auto throttle: holds cruising speed, settles a bit slower the more sideways you are
  const spd = Math.hypot(vF, vL);
  const wantSpd = T.cruiseSpeed * (1 - T.driftSlow * Math.abs(Math.sin(beta)) * s.driftAmt);
  const dv = (wantSpd - spd) * (1 - Math.exp(-T.acceleration * dt));
  if (spd > 0.5) { vF += dv * vF / spd; vL += dv * vL / spd; } else vF += dv;
  if (vF < 0) vF *= 1 - 3 * dt;                      // no driving backwards
  const oldVx = s.vx, oldVz = s.vz;
  s.vx = fx * vF + rx * vL;
  s.vz = fz * vF + rz * vL;

  // ── 5. move, and find where we are on the road ──
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  for (let i = 0; i < 2; i++) {
    road.sample(s.roadDist, _r);
    s.roadDist += (s.x - _r.x) * _r.tx + (s.z - _r.z) * _r.tz;
  }
  road.sample(s.roadDist, _r);
  const qx = -_r.tz, qz = _r.tx;                     // road's right
  s.offset = (s.x - _r.x) * qx + (s.z - _r.z) * qz;
  const prevRoad = s.roadHeading;
  s.roadHeading = _r.heading;
  s.roadTurn = dt > 0 ? -(s.roadHeading - prevRoad) / dt : 0;

  // ── 6. road help (not rails): only acts when you're heading off the road ──
  let along = s.vx * _r.tx + s.vz * _r.tz;
  let across = s.vx * qx + s.vz * qz;               // + = moving toward the right edge
  const edge = road.halfWidth;
  // look ahead: where will I be in a moment? if that's off the road, ease the sideways motion
  const ahead = s.offset + across * 0.7;
  const safe = edge - T.edgeSoft;
  if (Math.abs(ahead) > safe && Math.sign(across) === Math.sign(ahead)) {
    const k = Math.min(1, (Math.abs(ahead) - safe) / 3);
    const cut = across * (1 - Math.exp(-T.roadHelp * k * dt));
    across -= cut;
    along += Math.abs(cut) * 0.7;                    // the slide is redirected, not stopped
    // turn the car with it, so it keeps sliding along the road rather than into the edge
    s.heading += Math.sign(cut) * Math.abs(cut) / Math.max(5, Math.hypot(along, across)) * 0.6;
  }
  // soft cushion at the very edge
  const over = Math.abs(s.offset) - (edge - 0.9);
  if (over > 0 && Math.sign(across) === Math.sign(s.offset)) {
    const cut = across * (1 - Math.exp(-T.edgeGrip * (0.5 + over) * dt));
    across -= cut;
    along += Math.abs(cut) * 0.5;
    s.heading += Math.sign(cut) * Math.abs(cut) / Math.max(5, Math.hypot(along, across)) * 0.8;
  }
  const hard = edge - 0.35;
  if (Math.abs(s.offset) > hard) {
    const side = Math.sign(s.offset), push = Math.abs(s.offset) - hard;
    s.x -= qx * side * push; s.z -= qz * side * push;
    s.offset = side * hard;
    if (Math.sign(across) === side) across = 0;
  }
  // always roughly forward along the road
  if (along < 2) along += (2 - along) * (1 - Math.exp(-4 * dt));
  s.vx = _r.tx * along + qx * across;
  s.vz = _r.tz * along + qz * across;

  // ── values for visuals, camera and sound ──
  const speed = Math.hypot(s.vx, s.vz);
  s.speed = speed;
  s.travel = speed > 0.3 ? Math.atan2(s.vx, s.vz) : s.heading;
  s.travelRate = dt > 0 ? -angleDiff(s.travel, prevTravel) / dt : 0;
  s.y = _r.y;
  s.pitch = Math.atan(_r.grade);
  fx = Math.sin(s.heading); fz = Math.cos(s.heading);
  const ax = dt > 0 ? (s.vx - oldVx) / dt : 0, az = dt > 0 ? (s.vz - oldVz) / dt : 0;
  s.latAccel = s.roadDist > 1 ? ax * -fz + az * fx : 0;
  s.longAccel = 0;
  s.forwardSpeed = s.vx * fx + s.vz * fz;
  const slipF = angleDiff(s.heading, s.travel);     // + = nose left of travel
  s.slipAngle = slipF;
  s.bodyYaw = -angleDiff(s.heading, s.roadHeading);
  s.drift = Math.min(1, Math.abs(slipF) / (28 * DEG)) * Math.min(1, speed / 8);
  // automatic countersteer you can see: the front wheels point where the car is going
  s.steerAngle = Math.max(-0.7, Math.min(0.7, slipF * 0.9 + u * 0.15));
  s.wheelSpin += (speed / CAR.wheelRadius) * dt;
}

// ─────────────────────────────────────────────────────────────
// MODE 2 — YOU DRIVE: gas, brake, handbrake. Real (simplified) drift physics:
//   • a rear-wheel-drive car: two axles with tyres that grip up to a peak slip angle
//     and then slide (and grip a little less while sliding)
//   • weight moves: braking loads the nose (more front grip, a light tail: easy to
//     swing out), gas loads the rear
//   • too much gas for the rear tyres = wheelspin = the rear lets go: power oversteer.
//     Gas holds and pushes a drift; lift off and it grips up again
//   • the handbrake locks the rear wheels: the tail swings out at once
// A few CarX-style helpers keep it fun on a phone: the front wheels countersteer by
// themselves, steering softens at speed, a spin past ~75° is gently caught, and the
// road edges are soft (no crashing).
// ─────────────────────────────────────────────────────────────
const G = 9.81;
function tyre(alpha, B, C) {          // normalised lateral force for a slip angle (Pacejka-like)
  return Math.sin(C * Math.atan(B * alpha));
}
function stepManual(s, steerInput, pedals, dt, road, T) {
  if (!s.started) {
    road.sample(s.roadDist, _r);
    s.x = _r.x; s.z = _r.z; s.y = _r.y;
    s.heading = s.travel = s.roadHeading = _r.heading;
    const v0 = T.mStartSpeed;
    s.vx = Math.sin(s.heading) * v0; s.vz = Math.cos(s.heading) * v0;
    s.yawRate = 0; s.axSmooth = 0; s.gas = 0; s.brake = 0; s.hand = 0; s.spin = 0;
    s.started = true;
  }
  s.steer = steerInput;
  s.steerSmooth += (steerInput - s.steerSmooth) * (1 - Math.exp(-T.steerResponse * dt));
  // pedals ease in a touch (a finger is on/off, a foot isn't)
  s.gas += ((pedals.gas || 0) - s.gas) * (1 - Math.exp(-14 * dt));
  s.brake += ((pedals.brake || 0) - s.brake) * (1 - Math.exp(-18 * dt));
  s.hand += ((pedals.handbrake || 0) - s.hand) * (1 - Math.exp(-25 * dt));

  const a = CAR.cgToFront, b = CAR.cgToRear, L = a + b;
  let fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  let rx = -fz, rz = fx;
  const u = s.vx * fx + s.vz * fz;                     // forward speed
  const v = s.vx * rx + s.vz * rz;                     // sideways speed (+ = to the right)
  const r = s.yawRate;                                 // + = turning right
  const uAbs = Math.max(Math.abs(u), 3);
  const beta = Math.atan2(v, uAbs);                    // + = sliding right = nose LEFT of travel

  // ── steering: your wheel (softer at speed) + automatic countersteer ──
  const maxSteer = T.mMaxSteer * DEG;
  const playerSteer = s.steerSmooth * maxSteer / (1 + Math.abs(u) / T.mSteerFade);
  let delta = playerSteer + T.mCounterAssist * beta;   // wheels turn toward where the car is going
  delta = Math.max(-maxSteer, Math.min(maxSteer, delta));

  // ── loads: weight moves with braking / accelerating ──
  const mu = T.mGrip;
  const transfer = s.axSmooth * T.mWeightShift / L;    // + when accelerating: rear gets heavier
  const Nf = Math.max(0.15 * G, G * b / L - transfer);
  const Nr = Math.max(0.15 * G, G * a / L + transfer);

  // ── rear: engine, handbrake, wheelspin ──
  const dir = u >= 0 ? 1 : -1;
  const engine = s.gas * Math.min(T.mMaxAccel, T.mPower / Math.max(Math.abs(u), 1));
  const capR = mu * Nr;
  let FxR = engine - s.brake * T.mBrake * 0.4 * dir - s.hand * T.mHandbrake * dir;
  if (Math.abs(u) < 0.5 && s.gas < 0.05) FxR = -u * 4;  // stopped: stay stopped
  const usage = Math.min(1.3, Math.abs(FxR) / capR);   // >1 = more than the tyres can take
  s.spin += ((engine > capR * 0.95 ? 1 : 0) - s.spin) * (1 - Math.exp(-8 * dt));
  FxR = Math.sign(FxR) * Math.min(Math.abs(FxR), capR * 0.95);
  // what's left for sideways grip (friction circle); a spinning or locked tyre slides
  let latCapR = capR * Math.max(T.mSpinGrip, Math.sqrt(Math.max(0, 1 - Math.min(1, usage) ** 2)));
  latCapR *= 1 - s.hand * (1 - T.mHandbrakeGrip);
  // front: brakes eat into its grip a little
  const FxF = -s.brake * T.mBrake * 0.6 * dir;
  const capF = mu * Nf;
  const latCapF = capF * Math.sqrt(Math.max(0.2, 1 - Math.min(1, Math.abs(FxF) / capF) ** 2));

  // ── tyre slip angles and sideways forces ──
  const alphaF = Math.atan2(v + r * a, uAbs) - delta;
  const alphaR = Math.atan2(v - r * b, uAbs);
  const Ff = -latCapF * tyre(alphaF, T.mTyreB, T.mTyreC);   // + = pushes to the right
  const Fr = -latCapR * tyre(alphaR, T.mTyreB, T.mTyreC * T.mRearSlide);

  // ── forces → motion (per kg) ──
  const drag = T.mDrag * u * Math.abs(u) + 0.15 * Math.sign(u);
  const ax = FxR + FxF * Math.cos(delta) - Ff * Math.sin(delta) - drag;
  const ay = Fr + Ff * Math.cos(delta) + FxF * Math.sin(delta);
  s.axSmooth += (ax - s.axSmooth) * (1 - Math.exp(-6 * dt));  // the body takes a moment to shift
  const k2 = a * b * T.mInertia;                        // yaw inertia (per kg)
  let yawAcc = (a * (Ff * Math.cos(delta) + FxF * Math.sin(delta)) - b * Fr) / k2;
  // spin catch: past the comfortable angle the car is gently straightened
  const maxB = T.mSpinGuard * DEG;
  // (works on the real drift angle, so it also catches a car sliding nearly sideways)
  const realBeta = Math.atan2(v, Math.abs(u) + 0.01);
  const startB = maxB - 20 * DEG;
  if (Math.abs(realBeta) > startB && Math.hypot(u, v) > 4) {
    const over = Math.min(1.5, (Math.abs(realBeta) - startB) / (20 * DEG));
    // rotation that makes the angle grow is resisted; past the limit, it's turned back
    const growing = -Math.sign(realBeta) * r < 0 ? 0 : 1;   // r<0 (turning left) grows a left-nose angle
    yawAcc += -r * over * T.mSpinCatch * (growing ? 1 : 0.3) + (over > 0.7 ? Math.sign(realBeta) * (over - 0.7) * 40 : 0);
  }
  // flick help: steer hard the other way mid-drift and the weight swings the tail across
  if (Math.sign(s.steerSmooth) === Math.sign(beta) && Math.abs(beta) > 8 * DEG) {
    yawAcc += T.mFlick * s.steerSmooth * Math.min(1, Math.abs(beta) / (30 * DEG));
  }
  s.yawRate += yawAcc * dt;
  // low speed: tyres stop sliding, the car just rolls where its wheels point
  const spd0 = Math.hypot(u, v);
  if (spd0 < 3) s.yawRate += (u * Math.tan(delta) / L - s.yawRate) * (1 - Math.exp(-10 * dt) * 1) * Math.max(0, 1 - spd0 / 3);
  // the car's natural steadiness (tyres resist sudden rotation)
  s.yawRate -= s.yawRate * T.mYawDamp * dt;
  s.heading -= s.yawRate * dt;

  const oldVx = s.vx, oldVz = s.vz;
  s.vx += (fx * ax + rx * ay) * dt;
  s.vz += (fz * ax + rz * ay) * dt;
  if (spd0 < 3) {                                      // kill sideways creep at walking pace
    fx = Math.sin(s.heading); fz = Math.cos(s.heading); rx = -fz; rz = fx;
    const vv = s.vx * rx + s.vz * rz;
    const k = 1 - Math.exp(-8 * dt);
    s.vx -= rx * vv * k; s.vz -= rz * vv * k;
  }

  // ── move and find the road ──
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  for (let i = 0; i < 2; i++) {
    road.sample(s.roadDist, _r);
    s.roadDist += (s.x - _r.x) * _r.tx + (s.z - _r.z) * _r.tz;
  }
  road.sample(s.roadDist, _r);
  const qx = -_r.tz, qz = _r.tx;
  s.offset = (s.x - _r.x) * qx + (s.z - _r.z) * qz;
  const prevRoad = s.roadHeading;
  s.roadHeading = _r.heading;
  s.roadTurn = dt > 0 ? -(s.roadHeading - prevRoad) / dt : 0;

  // ── soft road edges (no crashing); you still drive the line yourself ──
  const travelBefore = Math.atan2(s.vx, s.vz);
  let along = s.vx * _r.tx + s.vz * _r.tz;
  let across = s.vx * qx + s.vz * qz;
  const edge = road.halfWidth;
  const ahead = s.offset + across * 0.5;
  const safe = edge - T.edgeSoft;
  if (T.mRoadHelp > 0 && Math.abs(ahead) > safe && Math.sign(across) === Math.sign(ahead)) {
    const k = Math.min(1, (Math.abs(ahead) - safe) / 3);
    const cut = across * (1 - Math.exp(-T.mRoadHelp * k * dt));
    across -= cut; along += Math.abs(cut) * 0.6;
  }
  const over = Math.abs(s.offset) - (edge - 0.9);
  if (over > 0 && Math.sign(across) === Math.sign(s.offset)) {
    const cut = across * (1 - Math.exp(-T.edgeGrip * (0.5 + over) * dt));
    across -= cut; along += Math.abs(cut) * 0.5;
  }
  const hard = edge - 0.35;
  if (Math.abs(s.offset) > hard) {
    const side = Math.sign(s.offset), push = Math.abs(s.offset) - hard;
    s.x -= qx * side * push; s.z -= qz * side * push;
    s.offset = side * hard;
    if (Math.sign(across) === side) across = 0;
  }
  s.vx = _r.tx * along + qx * across;
  s.vz = _r.tz * along + qz * across;
  // the edge turns the whole car with its slide (the drift angle stays as it was)
  if (Math.hypot(s.vx, s.vz) > 2) s.heading += angleDiff(Math.atan2(s.vx, s.vz), travelBefore);
  // spun round or stopped facing the wrong way: the car turns itself back toward the road
  // (also when slow and nosed into the road edge, so you never get stuck)
  const rel = angleDiff(s.heading, s.roadHeading);
  const slowNow = Math.hypot(s.vx, s.vz) < 7;
  const stuckAtEdge = slowNow && Math.abs(s.offset) > edge - 1.4 && Math.abs(rel) > 12 * DEG &&
    Math.sign(-rel) === Math.sign(s.offset);           // nose pointing at the edge it's against (rel < 0 = nose right)
  if ((Math.abs(rel) > 100 * DEG && slowNow) || stuckAtEdge) {
    s.heading -= rel * (1 - Math.exp(-2.5 * dt));
    s.yawRate *= 1 - 3 * dt;
  }

  // ── values for visuals, camera and sound ──
  const speed = Math.hypot(s.vx, s.vz);
  const prevTravel = s.travel;
  s.speed = speed;
  s.travel = speed > 0.5 ? Math.atan2(s.vx, s.vz) : s.heading;
  s.travelRate = dt > 0 ? -angleDiff(s.travel, prevTravel) / dt : 0;
  s.y = _r.y;
  s.pitch = Math.atan(_r.grade);
  fx = Math.sin(s.heading); fz = Math.cos(s.heading);
  const axw = dt > 0 ? (s.vx - oldVx) / dt : 0, azw = dt > 0 ? (s.vz - oldVz) / dt : 0;
  s.latAccel = s.roadDist > 1 ? axw * -fz + azw * fx : 0;
  s.longAccel = s.axSmooth;
  s.forwardSpeed = s.vx * fx + s.vz * fz;
  const slipF = speed > 1 ? angleDiff(s.heading, s.travel) : 0;   // + = nose left of travel
  s.slipAngle = slipF;
  s.drifting = Math.abs(slipF) > 10 * DEG && speed > 5;
  s.bodyYaw = -angleDiff(s.heading, s.roadHeading);
  // smoke/sound: sliding sideways, or wheelspin, or locked rear wheels
  const slide = Math.min(1, Math.abs(slipF) / (28 * DEG)) * Math.min(1, speed / 8);
  s.drift = Math.max(slide, s.spin * 0.4 * Math.min(1, speed / 4 + 0.3), s.hand * Math.min(1, speed / 6) * 0.8);
  s.steerAngle = Math.max(-0.7, Math.min(0.7, delta));
  s.wheelSpin += ((speed + s.spin * 12) / CAR.wheelRadius) * dt * (s.hand > 0.5 ? 0 : 1);
}

// ─────────────────────────────────────────────────────────────
// RAILS (the earlier version): the road drives the car, the wheel only slides it sideways.
// ─────────────────────────────────────────────────────────────
function stepRails(s, steerInput, dt, road, T) {
  // ── 1. advance along the road ──
  // Speed: steady cruise, a little slower through tight bends just ahead (smooth, never a brake).
  road.sample(s.roadDist + 18, _a);
  const tight = Math.min(1, Math.abs(_a.k) * 22);   // 1 at a ~22 m radius hairpin
  const target = T.railSpeed * (1 - T.bendSlow * tight);
  s.speed += (target - s.speed) * (1 - Math.exp(-1.2 * dt)); // gentle launch, soft slow-downs
  if (!s.started) {
    road.sample(s.roadDist, _r);
    s.roadHeading = _r.heading; s.heading = _r.heading; s.started = true;
  }
  const speed = Math.max(s.speed, 0.01);
  s.roadDist += speed * dt;
  road.sample(s.roadDist, _r);
  const prevRoad = s.roadHeading;
  s.roadHeading = _r.heading;                         // already continuous (no ±180° jumps)
  const roadTurn = -(s.roadHeading - prevRoad) / dt;  // rad/s, + = bend to the right
  s.roadTurn = roadTurn;

  // ── 2. sideways slide from the wheel ──
  s.steer = steerInput;
  const limit = Math.max(0.5, Math.min(T.sideLimit, road.halfWidth - 0.9));
  let wantLat = steerInput * T.sideSpeed - s.offset * T.centerPull * (1 - Math.min(1, Math.abs(steerInput) * 2));
  // soft edge: sliding toward the edge slows smoothly, so it never hits a wall
  const room = 1 - Math.min(1, Math.abs(s.offset) / limit);
  if (Math.sign(wantLat) === Math.sign(s.offset)) wantLat *= Math.min(1, room * 3);
  s.latVel += (wantLat - s.latVel) * (1 - Math.exp(-T.sideResponse * dt));
  s.offset = Math.max(-limit, Math.min(limit, s.offset + s.latVel * dt));
  if (Math.abs(s.offset) >= limit && Math.sign(s.latVel) === Math.sign(s.offset)) s.latVel = 0;

  // ── 3. drift angle of the body ──
  const travelYaw = Math.atan2(s.latVel, speed);      // where the car goes vs the road (+ = right)
  s.steerSmooth += (steerInput - s.steerSmooth) * (1 - Math.exp(-T.sideResponse * dt));
  const maxA = T.maxBodyAngle * DEG;
  // mostly what you ask for (holding the wheel = holding the drift, even at the edge),
  // a bit from the actual sideways motion, a bit from the road's own bends
  let wantBody = s.steerSmooth * T.driftAngle * DEG + travelYaw * 0.6 + roadTurn * T.bendDrift;
  wantBody = maxA * Math.tanh(wantBody / maxA);       // soft cap, never a hard stop
  const w = T.swingSpeed, zeta = T.swingSettle;
  s.bodyYawVel += (w * w * (wantBody - s.bodyYaw) - 2 * zeta * w * s.bodyYawVel) * dt;
  s.bodyYaw += s.bodyYawVel * dt;

  // ── put it together for the rest of the game ──
  const rx = -_r.tz, rz = _r.tx;                      // road's "right"
  const prevHeading = s.heading;
  s.heading = s.roadHeading - s.bodyYaw;
  const oldVx = s.vx, oldVz = s.vz;
  s.vx = _r.tx * speed + rx * s.latVel;
  s.vz = _r.tz * speed + rz * s.latVel;
  s.x = _r.x + rx * s.offset;
  s.z = _r.z + rz * s.offset;
  s.y = _r.y;
  s.pitch = Math.atan(_r.grade);

  s.yawRate = -(s.heading - prevHeading) / dt;
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const ax = (s.vx - oldVx) / dt, az = (s.vz - oldVz) / dt;
  s.latAccel = s.roadDist > 1 ? ax * -fz + az * fx : 0;
  s.longAccel = 0;
  s.forwardSpeed = s.vx * fx + s.vz * fz;
  s.slipAngle = -(s.bodyYaw - travelYaw);             // body vs travel
  s.drift = Math.min(1, Math.abs(s.bodyYaw - travelYaw) / (28 * DEG)) * Math.min(1, speed / 8);
  // front wheels: follow the road's bend, and point along the travel direction (countersteer)
  const bendWheel = Math.atan(2.55 * roadTurn / speed);
  s.steerAngle = Math.max(-0.7, Math.min(0.7, bendWheel + (travelYaw - s.bodyYaw) * 0.9));
  s.wheelSpin += (speed / CAR.wheelRadius) * dt;
}
