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
  };
}

const _r = {};
const _a = {};

export function stepVehicle(s, steerInput, dt, road, T = TUNING) {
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
