// Shared vehicle controller: pure driving physics, no rendering.
//
// PREDICTABLE DRIFT MODEL
// The earlier versions let the nose turn first and the car's path follow later.
// That looks like drifting but makes the car hard to place on the road: what your
// finger does now only shows up in the car's line a second later.
//
// Here it's the other way round, the way relaxed hyper-casual drift games feel:
//   1. Steering bends the car's PATH directly and smoothly. Where you steer is
//      where the car goes, so staying on the road is easy and predictable.
//   2. The car's BODY swings out into a drift angle that grows with how hard the
//      path is turning (even gentle bends get a slide). The swing is a soft,
//      weighted spring, so the car flows from one drift into the next.
//   3. Let go and the path straightens; the body swings back in line on its own.
//
// Conventions (also used by the visuals):
//   world: Y up, ground is the XZ plane.
//   heading = 0 means the car points along +Z.
//   forward = (sin h, cos h), right = (-cos h, sin h).
//   steer / yawRate / steerAngle are positive when turning RIGHT.

import { TUNING } from './tuning.js';
import { cloneStep, CLONE } from './cloneCar.js';
import { createRoadCurve } from './roadPath.js';

const DEG = Math.PI / 180;

// Fixed car geometry (visual placement only; all future skins share this).
export const CAR = {
  cgToFront: 1.25,     // m, centre to front axle
  cgToRear: 1.3,       // m, centre to rear axle
  trackWidth: 1.55,    // m, left-to-right wheel distance
  wheelRadius: 0.32,   // m
  worldRadius: 380,    // m, soft edge of the test area
};

export const PHYSICS_DT = 1 / CLONE.frameRate; // 300 steps per second

export function createVehicle() {
  return {
    x: 0, z: -120, heading: 0,
    vx: 0, vz: 0,
    travel: 0,       // direction the car is moving (same convention as heading)
    pathTurn: 0,     // rad/s the path is bending, + = right
    driftAngle: 0,   // rad, how far the body is swung into the turn (+ = nose right of path)
    driftVel: 0,     // rad/s, swing speed of the body
    yawRate: 0,      // rad/s of the body, + = right
    steer: 0,        // smoothed input, -1..1
    steerAngle: 0,   // front-wheel angle for visuals (rad)
    drift: 0,        // 0..1, how much of the max drift angle is in use (for readouts)
    slipAngle: 0,    // rad, nose vs. travel direction
    speed: 0,
    forwardSpeed: 0,
    latAccel: 0,
    longAccel: 0,
    wheelSpin: 0,
  };
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const approach = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

function stepSmooth(s, steerTarget, dt, T) {
  // 1. Smooth the finger input. Letting go uses centerSpeed.
  const returning = Math.abs(steerTarget) < Math.abs(s.steer) || Math.sign(steerTarget) !== Math.sign(s.steer);
  s.steer = approach(s.steer, steerTarget, returning ? T.centerSpeed : T.steerResponse, dt);

  // Initialise the path direction the first time (or after a respawn).
  if (s.speed < 0.01 && Math.hypot(s.vx, s.vz) < 0.01) s.travel = s.heading;

  let speed = Math.hypot(s.vx, s.vz);
  const moving = smoothstep(0.5, 6, speed);

  // 2. The path bends where you steer, easing in for a floaty, weighty feel.
  const wantTurn = s.steer * T.turnRate * DEG * moving;
  s.pathTurn = approach(s.pathTurn, wantTurn, T.turnWeight, dt);
  s.travel -= s.pathTurn * dt;

  // 3. Body swings into a drift angle that follows how hard the path is turning.
  //    driftEase < 1 gives gentle bends a visible slide too.
  const turnShare = clamp(s.pathTurn / (T.turnRate * DEG), -1, 1);
  const atSpeed = smoothstep(T.driftMinSpeed * 0.5, T.driftMinSpeed, speed);
  const wantAngle = Math.sign(turnShare) * Math.pow(Math.abs(turnShare), T.driftEase) * T.maxDriftAngle * DEG * atSpeed;
  //    soft spring (slightly under-damped feel is avoided: damping 0.9)
  const w = T.driftSwing, zeta = 0.9;
  const acc = w * w * (wantAngle - s.driftAngle) - 2 * zeta * w * s.driftVel;
  s.driftVel += acc * dt;
  s.driftAngle += s.driftVel * dt;
  const prevHeading = s.heading;
  s.heading = s.travel - s.driftAngle;                 // nose points INTO the turn
  s.yawRate = -(s.heading - prevHeading) / dt;

  // 4. Speed: engine pulls toward cruise speed; a deep slide scrubs a little.
  const slide = Math.abs(Math.sin(s.driftAngle));
  const engine = clamp((T.cruiseSpeed - speed) * 1.2, -3, T.acceleration);
  speed = Math.max(0, speed + (engine - T.slideDrag * slide * speed * 0.1) * dt);

  const newVx = Math.sin(s.travel) * speed;
  const newVz = Math.cos(s.travel) * speed;
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const ax = (newVx - s.vx) / dt, az = (newVz - s.vz) / dt;
  s.latAccel = ax * -fz + az * fx;
  s.longAccel = ax * fx + az * fz;
  s.vx = newVx; s.vz = newVz;
  s.x += s.vx * dt;
  s.z += s.vz * dt;

  // 5. Soft world edge: slide along it instead of leaving.
  const r = Math.hypot(s.x, s.z);
  if (r > CAR.worldRadius) {
    const nx = s.x / r, nz = s.z / r;
    s.x = nx * CAR.worldRadius; s.z = nz * CAR.worldRadius;
    const out = s.vx * nx + s.vz * nz;
    if (out > 0) {
      s.vx -= out * nx * 1.3; s.vz -= out * nz * 1.3;
      s.travel = Math.atan2(s.vx, s.vz);
    }
  }

  // 6. State for visuals / camera / debug.
  s.speed = Math.hypot(s.vx, s.vz);
  s.forwardSpeed = s.vx * fx + s.vz * fz;
  s.slipAngle = -s.driftAngle;
  s.drift = Math.min(1, Math.abs(s.driftAngle) / (T.maxDriftAngle * DEG));
  // Front wheels point roughly along the path: the natural countersteer look of a drift.
  s.steerAngle = clamp(-s.driftAngle * 0.85 + s.steer * 10 * DEG, -40 * DEG, 40 * DEG);
  s.wheelSpin += (s.forwardSpeed / CAR.wheelRadius) * dt;
}

// ─────────────────────────────────────────────────────────────
// HYPER DRIFT STYLE MODEL  (TUNING.handling = 'hyperdrift')
// Adapted from the open-source "HyperDrift" mechanic clone by satas20
// (github.com/satas20/HyperDrift, MIT licence), which recreates the mobile game:
//   • the steering wheel turns the car's NOSE, faster the faster you go
//   • the movement direction is gently pulled toward the nose by "traction"
//     (low traction = long, floaty slides; the car keeps its speed)
//   • the speed stays up on its own
// We add: smoothing on the input, a fixed physics step, and a safety limit on angle.
// ─────────────────────────────────────────────────────────────
function stepHyperDrift(s, steerTarget, dt, T) {
  const returning = Math.abs(steerTarget) < Math.abs(s.steer) || Math.sign(steerTarget) !== Math.sign(s.steer);
  s.steer = approach(s.steer, steerTarget, returning ? T.centerSpeed : T.steerResponse, dt);

  let speed = Math.hypot(s.vx, s.vz);
  if (speed < 0.01) s.travel = s.heading;

  // Nose turns with steering, scaled by speed (like the clone: rotate * speed).
  const speedShare = clamp(speed / T.cruiseSpeed, 0, 1.3);
  const targetYaw = s.steer * T.turnRate * DEG * speedShare;
  s.yawRate = approach(s.yawRate, targetYaw, T.turnWeight * 4, dt);
  s.heading -= s.yawRate * dt;

  // Movement direction is pulled toward the nose by traction (Vector3.Lerp(dir, forward, traction*dt)).
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  let dx = Math.sin(s.travel), dz = Math.cos(s.travel);
  const k = Math.min(1, T.traction * dt);
  dx += (fx - dx) * k; dz += (fz - dz) * k;
  s.travel = Math.atan2(dx, dz);
  // Safety: never more than maxDriftAngle sideways (prevents a full spin-out).
  let diff = Math.atan2(Math.sin(s.heading - s.travel), Math.cos(s.heading - s.travel));
  const maxA = T.maxDriftAngle * DEG;
  if (Math.abs(diff) > maxA) { diff = Math.sign(diff) * maxA; s.travel = s.heading - diff; }

  // Speed holds near cruise; deep slides scrub a little.
  const slide = Math.abs(Math.sin(diff));
  const engine = clamp((T.cruiseSpeed - speed) * 1.2, -3, T.acceleration);
  speed = Math.max(0, speed + (engine - T.slideDrag * slide * speed * 0.1) * dt);

  const newVx = Math.sin(s.travel) * speed, newVz = Math.cos(s.travel) * speed;
  const ax = (newVx - s.vx) / dt, az = (newVz - s.vz) / dt;
  s.latAccel = ax * -fz + az * fx;
  s.longAccel = ax * fx + az * fz;
  s.vx = newVx; s.vz = newVz;
  s.x += s.vx * dt; s.z += s.vz * dt;

  const r = Math.hypot(s.x, s.z);
  if (r > CAR.worldRadius) {
    const nx = s.x / r, nz = s.z / r;
    s.x = nx * CAR.worldRadius; s.z = nz * CAR.worldRadius;
    const out = s.vx * nx + s.vz * nz;
    if (out > 0) { s.vx -= out * nx * 1.3; s.vz -= out * nz * 1.3; s.travel = Math.atan2(s.vx, s.vz); }
  }

  s.speed = Math.hypot(s.vx, s.vz);
  s.forwardSpeed = s.vx * fx + s.vz * fz;
  s.driftAngle = -diff;
  s.slipAngle = diff;
  s.drift = Math.min(1, Math.abs(diff) / maxA);
  s.steerAngle = clamp(diff * 0.85 + s.steer * 10 * DEG, -40 * DEG, 40 * DEG);
  s.wheelSpin += (s.forwardSpeed / CAR.wheelRadius) * dt;
}

// Picks the handling model from TUNING.handling.
export function stepVehicle(s, steerTarget, dt, T = TUNING) {
  if (T.handling === 'rails') stepRails(s, steerTarget, dt, T);
  else if (T.handling === 'smooth') stepSmooth(s, steerTarget, dt, T);
  else if (T.handling === 'hyperdrift') stepHyperDrift(s, steerTarget, dt, T);
  else stepClone(s, steerTarget, dt);
}

// The 1:1 port of the HyperDrift clone (see cloneCar.js). Raw wheel input, no smoothing,
// exactly like the original. The rest just fills in values the visuals/camera read.
function stepClone(s, steerInput, dt) {
  s.mvx = s.vx; s.mvz = s.vz;
  const prevHeading = s.heading;
  const oldVx = s.vx, oldVz = s.vz;
  cloneStep(s, steerInput, dt);
  s.vx = s.mvx; s.vz = s.mvz;
  s.steer = steerInput;
  s.yawRate = -(s.heading - prevHeading) / dt;
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const ax = (s.vx - oldVx) / dt, az = (s.vz - oldVz) / dt;
  s.latAccel = ax * -fz + az * fx;
  s.longAccel = ax * fx + az * fz;
  s.speed = Math.hypot(s.vx, s.vz);
  s.forwardSpeed = s.vx * fx + s.vz * fz;
  const velAngle = s.speed > 0.1 ? Math.atan2(s.vx, s.vz) : s.heading;
  s.slipAngle = Math.atan2(Math.sin(s.heading - velAngle), Math.cos(s.heading - velAngle));
  s.drift = Math.min(1, Math.abs(s.slipAngle) / (Math.PI / 2));
  s.steerAngle = steerInput * CLONE.steerAngle * DEG; // the original turns the wheels up to steerAngle degrees
  s.wheelSpin += (s.forwardSpeed / CAR.wheelRadius) * dt;
  // keep inside the test area (the original uses walls)
  const r = Math.hypot(s.x, s.z);
  if (r > CAR.worldRadius) {
    const nx = s.x / r, nz = s.z / r;
    s.x = nx * CAR.worldRadius; s.z = nz * CAR.worldRadius;
    const out = s.vx * nx + s.vz * nz;
    if (out > 0) { s.vx -= out * nx; s.vz -= out * nz; }
  }
}

// ─────────────────────────────────────────────────────────────
// RELAXED ARCADE DRIFT ("rails") — the physics is faked on purpose.
//   Step 1: the ROAD moves the car: constant speed along the road's line.
//   Step 2: the wheel slides the car SIDEWAYS across the road. Let go and it
//           eases back to the middle. It can never leave the road.
//   Step 3: the car BODY swings into a drift angle based on that sideways motion,
//           on a soft spring, so flicking left-right swings the tail through.
//           Front wheels point where the car is going = countersteer look.
// ─────────────────────────────────────────────────────────────
// Pre-computed driving line: evenly spaced points along the road's centre line, lightly
// smoothed so the turning changes gradually (the raw curve has small kinks at its control points).
const RAIL = (() => {
  const N = 6000;
  let pts = createRoadCurve().getSpacedPoints(N).slice(0, N).map(p => [p.x, p.z]);
  for (let pass = 0; pass < 4; pass++) {          // moving average, ±12 samples (~3 m)
    const out = [];
    for (let i = 0; i < N; i++) {
      let x = 0, z = 0;
      for (let k = -12; k <= 12; k++) { const q = pts[(i + k + N) % N]; x += q[0]; z += q[1]; }
      out.push([x / 25, z / 25]);
    }
    pts = out;
  }
  const cum = [0];
  for (let i = 1; i <= N; i++) {
    const p = pts[i - 1], q = pts[i % N];
    cum.push(cum[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  return { N, pts, cum, length: cum[N] };
})();

// Position and direction on the driving line, d metres from the start.
function railAt(d, out) {
  const { N, pts, cum, length } = RAIL;
  d = ((d % length) + length) % length;
  let lo = 0, hi = N;                               // binary search the segment
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
  const f = (d - cum[lo]) / (cum[lo + 1] - cum[lo]);
  const p = pts[lo], q = pts[(lo + 1) % N];
  out.x = p[0] + (q[0] - p[0]) * f;
  out.z = p[1] + (q[1] - p[1]) * f;
  // direction: blend of the neighbouring segment directions, so it turns smoothly
  const a = pts[(lo - 1 + N) % N], b2 = pts[(lo + 2) % N];
  const t0x = q[0] - a[0], t0z = q[1] - a[1], t1x = b2[0] - p[0], t1z = b2[1] - p[1];
  const tx = t0x + (t1x - t0x) * f, tz = t0z + (t1z - t0z) * f;
  const l = Math.hypot(tx, tz) || 1;
  out.tx = tx / l; out.tz = tz / l;
  return out;
}
const _r = {};

function stepRails(s, steerInput, dt, T) {
  if (s.roadDist === undefined) {
    s.roadDist = 0; s.offset = 0; s.latVel = 0; s.bodyYaw = 0; s.bodyYawVel = 0; s.roadHeading = s.heading;
  }
  const speed = T.railSpeed;
  const DEGR = Math.PI / 180;

  // ── Step 1: advance along the road ──
  s.roadDist = (s.roadDist + speed * dt) % RAIL.length;
  const r = railAt(s.roadDist, _r);
  const roadTarget = Math.atan2(r.tx, r.tz);
  const prevRoad = s.roadHeading;
  s.roadHeading += Math.atan2(Math.sin(roadTarget - s.roadHeading), Math.cos(roadTarget - s.roadHeading));
  const roadTurn = -(s.roadHeading - prevRoad) / dt;        // rad/s, + = bend to the right

  // ── Step 2: sideways slide from the wheel ──
  s.steer = steerInput;
  const limit = T.sideLimit;
  // steering sets a sideways speed; with no steering the car drifts back to the middle
  let wantLat = steerInput * T.sideSpeed - s.offset * T.centerPull * (1 - Math.min(1, Math.abs(steerInput) * 2));
  // soft edge: sliding toward the edge slows down smoothly, so it never hits a wall
  const room = 1 - Math.min(1, Math.abs(s.offset) / limit);
  if (Math.sign(wantLat) === Math.sign(s.offset)) wantLat *= Math.min(1, room * 3);
  const prevLat = s.latVel;
  s.latVel += (wantLat - s.latVel) * (1 - Math.exp(-T.sideResponse * dt));
  s.offset = Math.max(-limit, Math.min(limit, s.offset + s.latVel * dt));
  if (Math.abs(s.offset) >= limit && Math.sign(s.latVel) === Math.sign(s.offset)) s.latVel = 0;

  // ── Step 3: drift angle of the body ──
  // the direction the car is travelling, relative to the road (+ = to the right)
  const travelYaw = Math.atan2(s.latVel, speed);
  // body points further INTO the slide than it travels (tail out), plus a little in bends
  const maxA = T.maxBodyAngle * DEGR;
  // mostly from what you're asking for (so holding the wheel = holding the drift,
  // even at the road edge), a bit from the actual sideways motion, a bit from bends
  s.steerSmooth = (s.steerSmooth ?? 0) + (steerInput - (s.steerSmooth ?? 0)) * (1 - Math.exp(-T.sideResponse * dt));
  let wantBody = s.steerSmooth * T.driftAngle * DEGR + travelYaw * 0.6 + roadTurn * T.bendDrift;
  wantBody = maxA * Math.tanh(wantBody / maxA);           // soft cap, never a hard stop
  // spring: a touch springy (zeta < 1) so quick left-right flicks swing through nicely
  const w = T.swingSpeed, zeta = T.swingSettle;
  s.bodyYawVel += (w * w * (wantBody - s.bodyYaw) - 2 * zeta * w * s.bodyYawVel) * dt;
  s.bodyYaw += s.bodyYawVel * dt;

  // ── Put it together for the rest of the game ──
  const rx = -r.tz, rz = r.tx;                             // road's "right" direction
  const prevHeading = s.heading;
  s.heading = s.roadHeading - s.bodyYaw;                   // heading: turning right = smaller
  const oldVx = s.vx, oldVz = s.vz;
  s.vx = r.tx * speed + rx * s.latVel;
  s.vz = r.tz * speed + rz * s.latVel;
  s.x = r.x + rx * s.offset;
  s.z = r.z + rz * s.offset;

  s.yawRate = -(s.heading - prevHeading) / dt;
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const ax = (s.vx - oldVx) / dt, az = (s.vz - oldVz) / dt;
  const settled = s.roadDist > speed * dt * 1.5;
  // body lean: from the bend plus the sideways push
  s.latAccel = settled ? ax * -fz + az * fx : 0;
  s.longAccel = 0;
  s.speed = Math.hypot(s.vx, s.vz);
  s.forwardSpeed = s.vx * fx + s.vz * fz;
  s.slipAngle = -(s.bodyYaw - travelYaw);                  // body vs travel (for the readout)
  s.drift = Math.min(1, Math.abs(s.bodyYaw - travelYaw) / maxA);
  // front wheels: follow the road's bend, and point along the travel direction (countersteer)
  const bendWheel = Math.atan(2.55 * roadTurn / speed);
  s.steerAngle = Math.max(-0.7, Math.min(0.7, bendWheel + (travelYaw - s.bodyYaw) * 0.9));
  s.wheelSpin += (speed / CAR.wheelRadius) * dt;
}
