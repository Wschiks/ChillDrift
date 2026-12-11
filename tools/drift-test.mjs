// Free-drift checks on the endless road:
//  • a simple "player" that steers toward the road ahead: stays on it, drifts in bends
//  • hands off: the soft edges still carry the car along (no crash, no stopping)
//  • wild flicking: nothing explodes, never leaves the road
import { createVehicle, stepVehicle, PHYSICS_DT } from '../src/vehicle.js';
import { createRoadStream } from '../src/roadStream.js';
import { TUNING } from '../src/tuning.js';
const D = 180 / Math.PI;
const ad = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

function run(name, style, driver, secs) {
  const road = createRoadStream(style, 7);
  const s = Object.assign(createVehicle(), { roadDist: 40 });
  let t = 0, angSum = 0, maxOff = 0, edgeTime = 0, driftTime = 0, maxSlip = 0, minSp = 99, wheel = 0;
  const q = {};
  while (t < secs) {
    road.update(s.roadDist);
    let want = driver(s, road, q, t);
    // the on-screen wheel can't jump: it moves at most ~2 turns per second
    wheel += Math.max(-4 * PHYSICS_DT * 2, Math.min(4 * PHYSICS_DT * 2, want - wheel));
    stepVehicle(s, Math.max(-1, Math.min(1, wheel)), PHYSICS_DT, road);
    t += PHYSICS_DT;
    if (!Number.isFinite(s.x + s.z + s.heading)) { console.log('NaN', name); return false; }
    maxOff = Math.max(maxOff, Math.abs(s.offset));
    if (Math.abs(s.offset) > road.halfWidth - TUNING.edgeSoft) edgeTime += PHYSICS_DT;
    if (Math.abs(s.slipAngle) > 12 / D) driftTime += PHYSICS_DT;
    maxSlip = Math.max(maxSlip, Math.abs(s.slipAngle) * D);
    angSum += Math.abs(s.slipAngle) * D * PHYSICS_DT;
    if (t > 3) minSp = Math.min(minSp, s.speed);
  }
  const avg = (s.roadDist - 40) / secs;
  const ok = maxOff <= road.halfWidth && minSp > 5;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(22)} [${style.padEnd(6)}] avg ${(avg * 3.6).toFixed(0)} km/h, slowest ${(minSp * 3.6).toFixed(0)} | on the cushion ${(100 * edgeTime / secs).toFixed(0)}% | drifting ${(100 * driftTime / secs).toFixed(0)}%, avg angle ${(angSum / secs).toFixed(0)}°, max ${maxSlip.toFixed(0)}°`);
  return ok;
}

// steer toward a point on the road ~22 m ahead (a decent, relaxed player)
const player = (s, road, q) => {
  road.sample(s.roadDist + 22, q);
  const ang = Math.atan2(q.x - s.x, q.z - s.z);
  const err = ad(s.travel, ang);            // + = travelling left of target → steer right
  return err * 2.2 - s.yawRate * 0.15;
};
// a player who throws the car in hard (wants to drift, not drive)
const drifter = (s, road, q) => {
  road.sample(s.roadDist + 26, q);
  const ang = Math.atan2(q.x - s.x, q.z - s.z);
  return ad(s.travel, ang) * 5 - s.yawRate * 0.1;
};
// a calmer player who looks further ahead and damps more
const calm = (s, road, q) => {
  road.sample(s.roadDist + 30, q);
  const ang = Math.atan2(q.x - s.x, q.z - s.z);
  return ad(s.travel, ang) * 1.6 - s.yawRate * 0.35;
};
let all = true;
for (const style of ['touge', 'forest', 'hills']) {
  all &= run('player, 5 min', style, player, 300);
  all &= run('calm player, 5 min', style, calm, 300);
  all &= run('drifter, 5 min', style, drifter, 300);
  all &= run('hands off, 3 min', style, () => 0, 180);
  all &= run('wild flicks, 2 min', style, (s, r, q, t) => (Math.floor(t * 1.5) % 2 ? 1 : -1), 120);
}
console.log(all ? 'ALL OK' : 'SOME FAILED');
process.exit(all ? 0 : 1);
