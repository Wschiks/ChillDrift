// Mode 2 (gas, brake, handbrake) on the real endless road, driven by scripted players:
//  • a tidy driver: brakes for corners, steers to the road ahead, gas on the way out
//  • a drifter: handbrake into tight corners, gas through them (drifts a lot)
//  • a button masher: random wheel and pedals (nothing may explode, never leaves the road)
import { createVehicle, stepVehicle, PHYSICS_DT } from '../src/vehicle.js';
import { createRoadStream } from '../src/roadStream.js';
import { TUNING } from '../src/tuning.js';
const D = 180 / Math.PI;
const ad = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

function run(name, style, driver, secs) {
  const road = createRoadStream(style, 7);
  const s = Object.assign(createVehicle(), { roadDist: 40 });
  let t = 0, maxOff = 0, edge = 0, drift = 0, ang = 0, maxA = 0, slow = 0, spins = 0, wheel = 0;
  const q = {}; let spun = false;
  while (t < secs) {
    road.update(s.roadDist);
    const c = driver(s, road, q, t);
    wheel += Math.max(-8 * PHYSICS_DT, Math.min(8 * PHYSICS_DT, c.steer - wheel));
    stepVehicle(s, Math.max(-1, Math.min(1, wheel)), PHYSICS_DT, road, TUNING, c);
    t += PHYSICS_DT;
    if (!Number.isFinite(s.x + s.z + s.heading + s.vx)) { console.log('NaN', name); return false; }
    maxOff = Math.max(maxOff, Math.abs(s.offset));
    if (Math.abs(s.offset) > road.halfWidth - 1) edge += PHYSICS_DT;
    const a = Math.abs(s.slipAngle) * D;
    if (a > 12) drift += PHYSICS_DT;
    ang += a * PHYSICS_DT; maxA = Math.max(maxA, a);
    if (t > 3 && s.speed < 4) slow += PHYSICS_DT;
    if (a > 100 && s.speed > 8 && !spun) { spins++; spun = true; } else if (a < 30) spun = false;
  }
  const avg = (s.roadDist - 40) / secs;
  // random mashing (gas and brake together...) may stall now and then; it just mustn't break
  const ok = maxOff <= road.halfWidth && (name.startsWith('masher') || (avg > 8 && slow < secs * 0.05));
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(16)} [${style.padEnd(6)}] avg ${(avg * 3.6).toFixed(0)} km/h | at the edge ${(100 * edge / secs).toFixed(0)}% | drifting ${(100 * drift / secs).toFixed(0)}%, avg angle ${(ang / secs).toFixed(0)}°, max ${maxA.toFixed(0)}° | spins ${spins} | stopped ${slow.toFixed(1)} s`);
  return ok;
}

// how fast can I take what's coming? (looks 15-60 m ahead for the tightest bend)
function cornerSpeed(s, road, q, grip = 1.0) {
  let kMax = 0;
  for (let d = 10; d <= 15 + s.speed * 2.2; d += 5) { road.sample(s.roadDist + d, q); kMax = Math.max(kMax, Math.abs(q.k)); }
  return Math.min(32, Math.sqrt(grip * 9.81 / Math.max(kMax, 1e-3)));
}
function aimSteer(s, road, q, look, gain) {
  road.sample(s.roadDist + look, q);
  const ang = Math.atan2(q.x - s.x, q.z - s.z);
  return Math.max(-1, Math.min(1, -ad(ang, s.travel) * gain - s.yawRate * 0.08));
}
const tidy = (s, road, q) => {
  const vT = cornerSpeed(s, road, q, 1.0);
  const steer = aimSteer(s, road, q, 10 + s.speed * 0.6, 2.2);
  return { steer, gas: s.speed < vT - 1 ? 1 : 0, brake: s.speed > vT + 2 ? 1 : 0, handbrake: 0 };
};
const drifter = (s, road, q) => {
  const vT = cornerSpeed(s, road, q, 1.35);
  const steer = aimSteer(s, road, q, 10 + s.speed * 0.6, 2.8);
  road.sample(s.roadDist + 12, q);
  const tight = Math.abs(q.k) > 1 / 40;
  const slip = Math.abs(s.slipAngle) * D;
  return { steer, gas: s.speed < vT + 2 ? 1 : 0, brake: s.speed > vT + 6 ? 1 : 0, handbrake: tight && slip < 20 && s.speed > 12 ? 1 : 0 };
};
let rnd = 1;
const random = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
let cur = { steer: 0, gas: 1, brake: 0, handbrake: 0 }, nextT = 0;
const masher = (s, road, q, t) => {
  if (t > nextT) { nextT = t + 0.2 + random() * 0.8; cur = { steer: random() * 2 - 1, gas: random() < 0.7 ? 1 : 0, brake: random() < 0.15 ? 1 : 0, handbrake: random() < 0.15 ? 1 : 0 }; }
  return cur;
};

let all = true;
for (const style of ['touge', 'forest', 'hills']) {
  all &= run('tidy, 5 min', style, tidy, 300);
  all &= run('drifter, 5 min', style, drifter, 300);
  nextT = 0; all &= run('masher, 2 min', style, masher, 120);
}
console.log(all ? 'ALL OK' : 'SOMETHING FAILED');
process.exit(all ? 0 : 1);
