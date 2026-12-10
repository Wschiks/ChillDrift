// Headless check of the driving physics (no graphics).
// It cannot judge "feel", but it does catch spins, jitter, snaps and runaway values.
// Run with:  npm run simtest
import { createVehicle, stepVehicle, PHYSICS_DT } from '../src/vehicle.js';
import { TUNING } from '../src/tuning.js';

const DEG = 180 / Math.PI;

function run(name, script, total) {
  const s = createVehicle();
  s.x = 0; s.z = 0;
  let t = 0, maxSlip = 0, maxYaw = 0, prevYaw = 0, maxYawJerk = 0;
  const rows = [];
  let nextPrint = 0;
  while (t < total) {
    const steer = script(t);
    stepVehicle(s, steer, PHYSICS_DT);
    t += PHYSICS_DT;
    maxSlip = Math.max(maxSlip, Math.abs(s.slipAngle));
    maxYaw = Math.max(maxYaw, Math.abs(s.yawRate));
    maxYawJerk = Math.max(maxYawJerk, Math.abs(s.yawRate - prevYaw) / PHYSICS_DT);
    prevYaw = s.yawRate;
    if (t >= nextPrint) {
      rows.push(`  t=${t.toFixed(1).padStart(5)}  in=${steer.toFixed(2).padStart(5)}  steer=${s.steer.toFixed(2).padStart(5)}  ` +
        `kmh=${(s.speed * 3.6).toFixed(0).padStart(3)}  slip=${(s.slipAngle * DEG).toFixed(1).padStart(6)}°  ` +
        `yaw=${(s.yawRate * DEG).toFixed(0).padStart(4)}°/s  drift=${s.drift.toFixed(2)}  wheel=${(s.steerAngle * DEG).toFixed(1).padStart(6)}°`);
      nextPrint += 0.5;
    }
    if (!Number.isFinite(s.x + s.vx + s.yawRate)) { console.log(`${name}: NaN!`); process.exitCode = 1; return; }
  }
  console.log(`\n== ${name} ==`);
  console.log(rows.join('\n'));
  console.log(`  max slip ${(maxSlip * DEG).toFixed(1)}°, max yaw rate ${(maxYaw * DEG).toFixed(0)}°/s, max yaw accel ${(maxYawJerk * DEG).toFixed(0)}°/s²`);
  return { s, maxSlip: maxSlip * DEG };
}

const results = [];
results.push(run('A. light steer (small slide), then let go', t => (t < 5 ? 0 : t < 9 ? 0.35 : 0), 12));
results.push(run('B. hard steer: drift, hold, let go', t => (t < 5 ? 0 : t < 9 ? 1 : 0), 13));
results.push(run('C. drift then countersteer to hold, then let go', t => (t < 5 ? 0 : t < 6.5 ? 1 : t < 9 ? -0.35 : 0), 12));
results.push(run('D. flick: left drift into right drift', t => (t < 5 ? 0 : t < 7 ? -1 : t < 9.5 ? 1 : 0), 13));
results.push(run('E. tiny wiggles at speed (should stay calm)', t => (t < 5 ? 0 : 0.12 * Math.sin(t * 6)), 10));

const spun = results.filter(r => r && r.maxSlip > TUNING.maxDriftAngle + 5);
const final = results.map(r => r && Math.abs(r.s.slipAngle * DEG));
console.log('\nfinal slip angles after letting go:', final.map(v => v.toFixed(1) + '°').join(', '));
if (spun.length) { console.log('FAIL: a scenario spun out'); process.exitCode = 1; }
else if (final.some(v => v > 3)) { console.log('FAIL: car did not recover grip after letting go'); process.exitCode = 1; }
else console.log('OK: no spin-outs, every slide recovered.');
