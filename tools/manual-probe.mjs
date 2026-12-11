// Mode 2 feel probe on an open plane: timelines for gas / brake / handbrake / steering.
import { createVehicle, stepVehicle, PHYSICS_DT } from '../src/vehicle.js';
import { TUNING } from '../src/tuning.js';
const D = 180 / Math.PI;
let car = null;
const road = { halfWidth: 1e6, sample(d, o) { const h = car.travel; o.tx = Math.sin(h); o.tz = Math.cos(h); o.x = car.x + (d - car.roadDist) * o.tx; o.z = car.z + (d - car.roadDist) * o.tz; o.y = 0; o.heading = h; o.k = 0; o.grade = 0; return o; } };
function probe(name, ctl, secs, every = 0.25) {
  const s = Object.assign(createVehicle(), { roadDist: 0 }); car = s;
  console.log(`\n${name}`);
  let next = 0;
  for (let t = 0; t <= secs; t += PHYSICS_DT) {
    const c = ctl(t);
    stepVehicle(s, c.steer || 0, PHYSICS_DT, road, TUNING, c);
    if (!Number.isFinite(s.x + s.heading)) { console.log('NaN'); return; }
    if (t >= next) {
      const R = Math.abs(s.travelRate) > 0.01 ? s.speed / Math.abs(s.travelRate) : Infinity;
      console.log(`t ${t.toFixed(2).padStart(5)} st ${(c.steer || 0).toFixed(1).padStart(4)} ${c.gas ? 'G' : '.'}${c.brake ? 'B' : '.'}${c.handbrake ? 'H' : '.'}  ${(s.speed * 3.6).toFixed(0).padStart(3)} km/h  angle ${(s.slipAngle * D).toFixed(0).padStart(4)}°  yaw ${(s.yawRate * D).toFixed(0).padStart(4)}°/s  R ${R === Infinity ? '  - ' : R.toFixed(0).padStart(4)}  wheels ${(s.steerAngle * D).toFixed(0).padStart(3)}°  spin ${s.spin.toFixed(1)}`);
      next += every;
    }
  }
}
const m = process.argv[2] || 'all';
const on = (x) => m === 'all' || m === x;
if (on('gas')) probe('full gas from rolling, then brake', (t) => t < 6 ? { gas: 1 } : { brake: 1 }, 8, 0.5);
if (on('power')) probe('60 km/h, turn in + full gas (power oversteer), then lift', (t) => t < 3 ? { gas: t < 2.5 ? 0.6 : 0 } : t < 7 ? { steer: -0.6, gas: 1 } : { steer: 0, gas: 0.3 }, 9, 0.25);
if (on('hand')) probe('handbrake flick into a drift, hold with gas', (t) => t < 3 ? { gas: 0.7 } : t < 3.4 ? { steer: -0.8, handbrake: 1 } : t < 7 ? { steer: -0.3, gas: 0.8 } : { gas: 0.4 }, 9, 0.2);
if (on('flick')) probe('drift left, flick to right (transition) on the gas', (t) => t < 3 ? { gas: 0.7 } : t < 5 ? { steer: -0.7, gas: 1 } : t < 8 ? { steer: 0.7, gas: 1 } : { gas: 0.4 }, 9, 0.2);
