// Shared vehicle controller: pure driving physics, no rendering.
//
// Model: a flat "bicycle" car (front axle + rear axle) with smooth tyre
// saturation. Drifting is not an animation: steering hard at speed lowers
// rear grip progressively, the rear slides out because of the real forces,
// and an assist points the front wheels into the slide so it can be held.
//
// Conventions (also used by the visuals):
//   world: Y up, ground is the XZ plane.
//   heading = 0 means the car points along +Z.
//   forward = (sin h, cos h), right = (-cos h, sin h).
//   steer / yawRate / steerAngle are positive when turning RIGHT.

import { TUNING } from './tuning.js';

const G = 9.81;
const DEG = Math.PI / 180;

// Fixed car geometry (not tuning: all future skins share this).
export const CAR = {
  mass: 1200,          // kg
  cgToFront: 1.25,     // m, centre of mass to front axle
  cgToRear: 1.3,       // m, centre of mass to rear axle
  trackWidth: 1.55,    // m, left-to-right wheel distance
  wheelRadius: 0.32,   // m
  tyreStiffness: 9,    // how sharply grip builds with slip (per radian, relative to peak)
  maxWheelLock: 40,    // degrees, absolute front-wheel limit including assist
  worldRadius: 380,    // m, soft edge of the test area
};
CAR.wheelbase = CAR.cgToFront + CAR.cgToRear;
CAR.inertia = CAR.mass * CAR.cgToFront * CAR.cgToRear * 1.0;

export const PHYSICS_DT = 1 / 120;
const SLIDE_DAMPING = 3; // internal: how strongly a drift angle resists sudden changes

export function createVehicle() {
  return {
    x: 0, z: -120, heading: 0,
    vx: 0, vz: 0,
    yawRate: 0,
    steer: 0,        // smoothed input, -1..1
    steerAngle: 0,   // actual front-wheel angle (rad), incl. assist
    drift: 0,        // 0 = full grip, 1 = fully loose rear
    slipAngle: 0,    // rad, angle between where the car points and where it goes
    speed: 0,
    forwardSpeed: 0,
    latAccel: 0,
    longAccel: 0,
    wheelSpin: 0,    // rad, for visuals
  };
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const approach = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

// Smoothly saturating tyre: linear for small slip, flattens out at peak grip.
function tyreForce(slip, peak) {
  if (peak <= 0) return 0;
  return -peak * Math.tanh((CAR.tyreStiffness * slip));
}

export function stepVehicle(s, steerTarget, dt, T = TUNING) {
  const m = CAR.mass, a = CAR.cgToFront, b = CAR.cgToRear;

  // 1. Steering input smoothing. Returning toward centre uses centerSpeed.
  const returning = Math.abs(steerTarget) < Math.abs(s.steer) || Math.sign(steerTarget) !== Math.sign(s.steer);
  s.steer = approach(s.steer, steerTarget, returning ? Math.max(T.centerSpeed, 0.01) : T.steerResponse, dt);

  // 2. Velocity in the car's own frame.
  const sh = Math.sin(s.heading), ch = Math.cos(s.heading);
  const fx = sh, fz = ch;          // forward
  const rx = -ch, rz = sh;         // right
  const u = s.vx * fx + s.vz * fz; // forward speed
  const w = s.vx * rx + s.vz * rz; // sideways speed (+ = moving right)
  const speed = Math.hypot(s.vx, s.vz);
  const uEff = Math.max(u, 2.5);
  const moving = smoothstep(0.2, 2.0, speed);

  const slip = speed > 1 ? Math.atan2(w, Math.max(u, 0.5)) : 0;

  // 3. Front-wheel angle: less lock at speed, plus automatic countersteer.
  const lock = T.steeringAngle * DEG * lerp(1, T.highSpeedSteering, clamp(speed / 30, 0, 1));
  const assist = T.countersteerAssist * slip * smoothstep(3, 8, speed);
  const maxLock = CAR.maxWheelLock * DEG;
  const delta = clamp(s.steer * lock + assist, -maxLock, maxLock);
  s.steerAngle = delta;

  // 4. Drift amount: steering hard at speed lets the rear go, easing off brings grip back.
  const wantDrift = smoothstep(T.driftSteerThreshold, T.driftSteerThreshold + 0.4, Math.abs(s.steer)) *
                    smoothstep(T.driftMinSpeed * 0.7, T.driftMinSpeed, speed);
  s.drift = approach(s.drift, wantDrift, wantDrift > s.drift ? T.driftResponse : T.driftRecovery, dt);

  // 5. Tyre forces.
  const loadFront = m * G * b / CAR.wheelbase;
  const loadRear = m * G * a / CAR.wheelbase;
  const peakFront = T.frontGrip * loadFront;
  const peakRear = lerp(T.rearGrip, T.driftGrip, s.drift) * loadRear;

  const slipFront = Math.atan2(w + a * s.yawRate, uEff) - delta;
  const slipRear = Math.atan2(w - b * s.yawRate, uEff);
  const Ff = tyreForce(slipFront, peakFront) * moving; // sideways force, + = right
  const Fr = tyreForce(slipRear, peakRear) * moving;

  // 6. Engine / cruise control: pushes toward cruise speed along the car's nose.
  // While sliding the engine is allowed to push harder, so a drift keeps its momentum.
  const drive = clamp((T.cruiseSpeed - u) * m * 1.2, -m * 3, m * (T.acceleration + 4 * s.drift));
  const drag = 0.35 * u * Math.abs(u) + 12 * u;

  const Fx = drive - Ff * Math.sin(delta) - drag;
  const Fy = Ff * Math.cos(delta) + Fr;

  // 7. Yaw torque, plus a soft limit that stops the car spinning past maxDriftAngle.
  let torque = a * Ff * Math.cos(delta) - b * Fr;
  // Angle guide: how far you steer sets how big the drift angle may get
  // (light touch = small slide, full slide = maxDriftAngle). The guide follows
  // the finger smoothly, so letting go straightens the car progressively.
  const wantAngle = T.maxDriftAngle * DEG * Math.min(1, Math.abs(s.steer) * 1.15);
  s.angleGuide = approach(s.angleGuide ?? 0, wantAngle, wantAngle > (s.angleGuide ?? 0) ? 8 : T.driftRecovery, dt);
  const excess = Math.abs(slip) - Math.max(6 * DEG, s.angleGuide);
  if (excess > 0 && speed > 3) torque += Math.sign(slip) * (excess * 14 + excess * excess * 60) * CAR.inertia;
  // Slide damping: resists the drift angle changing quickly (not the turn itself),
  // so a held drift settles at a steady angle instead of wobbling.
  const velAngle = Math.atan2(s.vx, s.vz);
  let dVel = velAngle - (s.prevVelAngle ?? velAngle);
  if (dVel > Math.PI) dVel -= 2 * Math.PI; else if (dVel < -Math.PI) dVel += 2 * Math.PI;
  s.prevVelAngle = velAngle;
  const pathRate = speed > 3 ? -dVel / dt : s.yawRate; // + = travel direction turning right
  torque += SLIDE_DAMPING * (0.35 + s.drift) * (pathRate - s.yawRate) * CAR.inertia;

  // 8. Integrate (semi-implicit Euler at a fixed step).
  const ax = (Fx * fx + Fy * rx) / m;
  const az = (Fx * fz + Fy * rz) / m;
  s.vx += ax * dt;
  s.vz += az * dt;
  s.yawRate += (torque / CAR.inertia) * dt;
  s.yawRate *= 1 - (1 - moving) * 0.2; // settle when nearly stopped
  s.heading -= s.yawRate * dt;
  s.x += s.vx * dt;
  s.z += s.vz * dt;

  // 9. Soft world edge: slide along it instead of leaving.
  const r = Math.hypot(s.x, s.z);
  if (r > CAR.worldRadius) {
    const nx = s.x / r, nz = s.z / r;
    s.x = nx * CAR.worldRadius; s.z = nz * CAR.worldRadius;
    const out = s.vx * nx + s.vz * nz;
    if (out > 0) { s.vx -= out * nx * 1.3; s.vz -= out * nz * 1.3; }
  }

  // 10. Values the visuals and debug readout use.
  s.speed = Math.hypot(s.vx, s.vz);
  s.forwardSpeed = u;
  s.slipAngle = slip;
  s.latAccel = Fy / m;
  s.longAccel = Fx / m;
  s.wheelSpin += (u / CAR.wheelRadius) * dt;
}
