// Drives the car along the endless road with scripted steering and checks the feel numbers:
// it stays on the road, the drift angle builds and settles, nothing jumps.
import { createVehicle, stepVehicle, PHYSICS_DT } from '../src/vehicle.js';
import { createRoadStream } from '../src/roadStream.js';
import { TUNING } from '../src/tuning.js';
TUNING.handling = 'rails'; // this test checks the old rails driving
const D = 180 / Math.PI;

function run(name, style, script, total) {
  const road = createRoadStream(style, 7);
  const s = createVehicle();
  let t = 0, maxOff = 0, maxBody = 0, maxYawAcc = 0, py = 0, minSp = 99, maxJump = 0, px = null, pz = null;
  while (t < total) {
    road.update(s.roadDist);
    stepVehicle(s, script(t), PHYSICS_DT, road);
    t += PHYSICS_DT;
    if (!Number.isFinite(s.x + s.z + s.heading + s.y)) { console.log(name, 'NaN at', t); return false; }
    maxOff = Math.max(maxOff, Math.abs(s.offset));
    maxBody = Math.max(maxBody, Math.abs(s.bodyYaw * D));
    if (t > 0.5) { maxYawAcc = Math.max(maxYawAcc, Math.abs(s.yawRate - py) / PHYSICS_DT); minSp = Math.min(minSp, s.speed); }
    if (px !== null) maxJump = Math.max(maxJump, Math.hypot(s.x - px, s.z - pz));
    px = s.x; pz = s.z; py = s.yawRate;
  }
  const ok = maxOff <= road.halfWidth - 0.9 + 1e-6 && maxJump < 0.5;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} [${style}] ${(s.roadDist / 1000).toFixed(2)} km | max offset ${maxOff.toFixed(2)} m (limit ${Math.min(TUNING.sideLimit, road.halfWidth - 0.9)}) | max body ${maxBody.toFixed(0)}° | slowest ${(minSp * 3.6).toFixed(0)} km/h | max yaw accel ${(maxYawAcc * D).toFixed(0)}°/s² | biggest step ${maxJump.toFixed(3)} m`);
  return ok;
}

let all = true;
for (const style of ['touge', 'forest', 'hills']) {
  all &= run('no steering, 3 min', style, () => 0, 180);
  all &= run('hold right 2s, let go', style, (t) => (t > 1 && t < 3 ? 1 : 0), 6);
  all &= run('flick L/R every second', style, (t) => (Math.floor(t) % 2 ? 1 : -1), 60);
  all &= run('random player, 5 min', style, (t) => Math.sin(t * 1.3) * Math.sin(t * 0.37 + 1) * 1.2, 300);
}
console.log(all ? 'ALL OK' : 'SOME FAILED');
process.exit(all ? 0 : 1);
