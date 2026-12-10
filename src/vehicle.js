// Shared vehicle controller: pure driving physics, no rendering.
//
// ARCADE DRIFT MODEL — the approach used by most arcade / hyper-casual drift games
// (e.g. the TIC-80 "Driving Model", KidsCanCode's kinematic-car traction recipe):
//
//   1. Your finger turns the car's NOSE directly (steer → turn rate).
//   2. The car's movement direction does NOT follow instantly: every step the
//      velocity is swung toward the nose by a "grip" rate.
//   3. Low grip = the movement lags behind the nose = a drift.
//      High grip = movement catches up = the car straightens out.
//
// So the drift angle is roughly  turn rate ÷ grip : steer more → bigger angle,
// ease off → the velocity catches up and the slide straightens smoothly.
// Speed is kept (rotating the velocity doesn't shorten it), with a little scrub.
//
// Conventions (also used by the visuals):
//   world: Y up, ground is the XZ plane.
//   heading = 0 means the car points along +Z.
//   forward = (sin h, cos h), right = (-cos h, sin h).
//   steer / yawRate / steerAngle / slipAngle are positive when turning RIGHT.

import { TUNING } from './tuning.js';

const DEG = Math.PI / 180;

// Fixed car geometry (visual placement only; all future skins share this).
export const CAR = {
  cgToFront: 1.25,     // m, centre to front axle
  cgToRear: 1.3,       // m, centre to rear axle
  trackWidth: 1.55,    // m, left-to-right wheel distance
  wheelRadius: 0.32,   // m
  worldRadius: 380,    // m, soft edge of the test area
};

export const PHYSICS_DT = 1 / 120;

export function createVehicle() {
  return {
    x: 0, z: -120, heading: 0,
    vx: 0, vz: 0,
    yawRate: 0,      // rad/s, + = turning right
    steer: 0,        // smoothed input, -1..1
    steerAngle: 0,   // front-wheel angle for visuals (rad)
    drift: 0,        // 0 = full grip, 1 = loosest
    slipAngle: 0,    // rad, nose vs. travel direction
    speed: 0,
    forwardSpeed: 0,
    latAccel: 0,
    longAccel: 0,
    wheelSpin: 0,
  };
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const approach = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function stepVehicle(s, steerTarget, dt, T = TUNING) {
  // 1. Smooth the finger input. Letting go uses centerSpeed.
  const returning = Math.abs(steerTarget) < Math.abs(s.steer) || Math.sign(steerTarget) !== Math.sign(s.steer);
  s.steer = approach(s.steer, steerTarget, returning ? T.centerSpeed : T.steerResponse, dt);

  const speed0 = Math.hypot(s.vx, s.vz);
  const moving = smoothstep(0.5, 8, speed0); // no spinning on the spot

  // 2. Nose rotation: steer sets a target turn rate; the car eases into it (a bit of weight).
  const targetYaw = s.steer * T.turnRate * DEG * moving;
  s.yawRate = approach(s.yawRate, targetYaw, T.turnWeight, dt);
  s.heading -= s.yawRate * dt;

  // 3. Drift amount: steering at speed loosens the grip, letting go firms it up again.
  const wantDrift = smoothstep(0.05, 0.6, Math.abs(s.steer)) * smoothstep(T.driftMinSpeed * 0.6, T.driftMinSpeed, speed0);
  s.drift = approach(s.drift, wantDrift, wantDrift > s.drift ? T.driftResponse : T.driftRecovery, dt);
  const grip = lerp(T.grip, T.driftGrip, s.drift);

  // 4. Swing the velocity toward the nose by the grip rate (the heart of the drift).
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  let velAngle = speed0 > 0.05 ? Math.atan2(s.vx, s.vz) : s.heading;
  let diff = wrap(s.heading - velAngle);                 // nose relative to travel
  diff *= Math.exp(-grip * dt);                          // catch up a little
  const maxA = T.maxDriftAngle * DEG;                    // never more sideways than this
  diff = clamp(diff, -maxA, maxA);
  velAngle = s.heading - diff;

  // 5. Speed: engine pulls toward cruise speed; sliding sideways scrubs a little.
  const slide = Math.abs(Math.sin(diff));
  let speed = speed0;
  const engine = clamp((T.cruiseSpeed - speed) * 1.5, -3, T.acceleration);
  speed += (engine - T.slideDrag * slide * speed * 0.1) * dt;
  speed = Math.max(0, speed);

  const newVx = Math.sin(velAngle) * speed;
  const newVz = Math.cos(velAngle) * speed;

  // Values for visuals (body roll, squat) from the actual velocity change.
  const ax = (newVx - s.vx) / dt, az = (newVz - s.vz) / dt;
  const rx = -fz, rz = fx;
  s.latAccel = ax * rx + az * rz;
  s.longAccel = ax * fx + az * fz;

  s.vx = newVx; s.vz = newVz;
  s.x += s.vx * dt;
  s.z += s.vz * dt;

  // 6. Soft world edge: slide along it instead of leaving.
  const r = Math.hypot(s.x, s.z);
  if (r > CAR.worldRadius) {
    const nx = s.x / r, nz = s.z / r;
    s.x = nx * CAR.worldRadius; s.z = nz * CAR.worldRadius;
    const out = s.vx * nx + s.vz * nz;
    if (out > 0) { s.vx -= out * nx * 1.3; s.vz -= out * nz * 1.3; }
  }

  // 7. State for visuals / camera / debug.
  s.speed = Math.hypot(s.vx, s.vz);
  s.forwardSpeed = s.vx * fx + s.vz * fz;
  s.slipAngle = diff; // travel direction relative to the nose (+ = moving to the right of it)
  // Front wheels: your steering, plus pointing along the travel direction (natural countersteer look).
  s.steerAngle = clamp(s.steer * 12 * DEG + diff * 0.8, -40 * DEG, 40 * DEG);
  s.wheelSpin += (s.forwardSpeed / CAR.wheelRadius) * dt;
}
