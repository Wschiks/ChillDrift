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
  };
}

const _r = {};
const _a = {};

export function stepVehicle(s, steerInput, dt, road, T = TUNING) {
  if (T.handling === 'rails') return stepRails(s, steerInput, dt, road, T);
  return stepFree(s, steerInput, dt, road, T);
}

const angleDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// ─────────────────────────────────────────────────────────────
// FREE DRIFT (default). You really drive: the wheel turns the car's NOSE, and the
// direction the car actually travels follows the nose with a lag. That lag IS the
// drift: hold the wheel and the tail hangs out, let go and it straightens up,
// steer the other way to catch it (countersteer).
// To keep it relaxed there's no crashing: the road edges are soft cushions that
// slow your sideways slide and turn you back along the road.
// ─────────────────────────────────────────────────────────────
function stepFree(s, steerInput, dt, road, T) {
  if (!s.started) {
    road.sample(s.roadDist, _r);
    s.x = _r.x; s.z = _r.z; s.y = _r.y;
    s.heading = s.travel = s.roadHeading = _r.heading;
    s.started = true;
  }
  s.steer = steerInput;
  s.steerSmooth += (steerInput - s.steerSmooth) * (1 - Math.exp(-T.steerResponse * dt));

  // speed: settles at cruising speed; sliding sideways costs a little
  const slip0 = angleDiff(s.heading, s.travel);
  s.speed += (T.cruiseSpeed - s.speed) * (1 - Math.exp(-T.acceleration * dt));
  s.speed -= T.slideDrag * Math.abs(Math.sin(slip0)) * s.speed * dt;
  s.speed = Math.max(0, s.speed);
  const speed = s.speed;

  // 1. the wheel turns the nose (a little weight so it isn't twitchy)
  const grip = Math.min(1, speed / 6);
  const wantYaw = s.steerSmooth * T.turnRate * DEG * grip;
  s.yawRate += (wantYaw - s.yawRate) * (1 - Math.exp(-T.yawResponse * dt));
  const prevHeading = s.heading;
  s.heading -= s.yawRate * dt;                      // + yawRate = turning right = heading down

  let slip = angleDiff(s.heading, s.travel);
  // Drift state (how drift games keep you sideways): once the tail is out past
  // driftStart degrees the tyres let go and the car KEEPS sliding (low traction) until
  // you straighten it below driftEnd. Gripping, it straightens itself when you let go.
  const absSlip = Math.abs(slip);
  if (!s.drifting && absSlip > T.driftStart * DEG && speed > 6) s.drifting = true;
  else if (s.drifting && (absSlip < T.driftEnd * DEG || speed < 4)) s.drifting = false;
  if (!s.drifting) {
    s.heading -= slip * (1 - Math.exp(-T.selfAlign * (1 - Math.min(1, Math.abs(s.steerSmooth) * 1.5)) * dt));
  } else {
    // holding the wheel INTO the slide holds a big angle, even through gentle bends
    const side = Math.sign(slip);                    // + = nose left of travel (drifting left)
    const into = -s.steerSmooth * side;              // > 0 = steering into the drift
    // wheel straight = the slide carries on at a medium angle; into the slide = full angle;
    // countersteer = the car comes back in line and grips again
    // (a little countersteer is normal while drifting and keeps the angle; only a firm
    // countersteer straightens the car)
    const k = into >= 0 ? 0.7 + 0.3 * Math.min(1, into)
      : into > -0.35 ? 0.7 : 0.7 * Math.max(0, 1 + (into + 0.35) * 2.2);
    const hold = T.driftHold * DEG * Math.max(0, k);
    s.heading += side * (hold - absSlip) * (1 - Math.exp(-T.driftKick * dt));
  }

  // 2. the travel direction follows the nose with a lag (= the drift)
  slip = angleDiff(s.heading, s.travel);
  const traction = s.drifting ? T.driftTraction : T.traction;
  s.travel += slip * (1 - Math.exp(-traction * dt));
  // while sliding, the wheel also carves the car's line round the bend, so you can stay
  // properly sideways AND still make the corner (the arcade-drift trick)
  if (s.drifting) s.travel -= s.steerSmooth * T.driftCarve * DEG * Math.min(1, speed / 10) * dt;
  slip = angleDiff(s.heading, s.travel);
  const maxA = T.maxDriftAngle * DEG;
  if (Math.abs(slip) > maxA) s.travel = s.heading - Math.sign(slip) * maxA;

  // 3. move
  const oldVx = s.vx, oldVz = s.vz;
  s.vx = Math.sin(s.travel) * speed;
  s.vz = Math.cos(s.travel) * speed;
  s.x += s.vx * dt;
  s.z += s.vz * dt;

  // 4. where am I on the road? (progress along it + how far from the middle)
  for (let i = 0; i < 2; i++) {
    road.sample(s.roadDist, _r);
    s.roadDist += (s.x - _r.x) * _r.tx + (s.z - _r.z) * _r.tz;
  }
  road.sample(s.roadDist, _r);
  const rx = -_r.tz, rz = _r.tx;
  s.offset = (s.x - _r.x) * rx + (s.z - _r.z) * rz;
  const prevRoad = s.roadHeading;
  s.roadHeading = _r.heading;
  s.roadTurn = dt > 0 ? -(s.roadHeading - prevRoad) / dt : 0;

  // 5. soft road edges: past the white line the cushion turns you back along the road
  const rel = angleDiff(s.travel, s.roadHeading);    // + = heading left of the road
  const soft = road.halfWidth - T.edgeSoft;
  const over = Math.abs(s.offset) - soft;
  if (over > 0) {
    const side = Math.sign(s.offset);
    const outward = (side > 0 && rel < 0) || (side < 0 && rel > 0);
    const k = Math.min(1, over / T.edgeSoft);
    if (outward) {
      const turn = rel * (1 - Math.exp(-T.edgeGrip * (0.3 + k) * dt));
      s.travel -= turn;
      s.heading -= turn * 0.7; // the cushion turns the whole car, not just its path
    }
    // never past the very edge
    const hard = road.halfWidth - 0.35;
    if (Math.abs(s.offset) > hard) {
      const push = Math.abs(s.offset) - hard;
      s.x -= rx * side * push; s.z -= rz * side * push;
      s.offset = side * hard;
    }
  }
  // always roughly going forward along the road (no driving back the way you came)
  const rel2 = angleDiff(s.travel, s.roadHeading);
  const maxRel = 80 * DEG;
  if (Math.abs(rel2) > maxRel) s.travel = s.roadHeading + Math.sign(rel2) * maxRel;
  // a soft hand on the shoulder: the slide drifts a touch toward the road's direction
  s.travel -= rel2 * (1 - Math.exp(-T.roadHelp * dt));
  // the nose can't spin round either: keep it within reach of the travel direction
  const slip2 = angleDiff(s.heading, s.travel);
  if (Math.abs(slip2) > maxA + 0.2) s.heading = s.travel + Math.sign(slip2) * (maxA + 0.2);

  // ── values for visuals, camera and sound ──
  s.y = _r.y;
  s.pitch = Math.atan(_r.grade);
  s.vx = Math.sin(s.travel) * speed; s.vz = Math.cos(s.travel) * speed;
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const ax = dt > 0 ? (s.vx - oldVx) / dt : 0, az = dt > 0 ? (s.vz - oldVz) / dt : 0;
  s.latAccel = s.roadDist > 1 ? ax * -fz + az * fx : 0;
  s.longAccel = 0;
  s.forwardSpeed = s.vx * fx + s.vz * fz;
  const slipF = angleDiff(s.heading, s.travel);     // + = nose left of travel
  s.slipAngle = slipF;
  s.bodyYaw = -angleDiff(s.heading, s.roadHeading); // for readouts
  s.drift = Math.min(1, Math.abs(slipF) / (28 * DEG)) * Math.min(1, speed / 8);
  // front wheels point where the car is going (countersteer), plus a bit of the wheel
  s.steerAngle = Math.max(-0.7, Math.min(0.7, slipF * 0.9 + s.steerSmooth * 0.25));
  s.wheelSpin += (speed / CAR.wheelRadius) * dt;
  void prevHeading;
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
