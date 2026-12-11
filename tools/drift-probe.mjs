// Feel probe on an open plane (no road edges): what does the car do for a given wheel input?
// Prints a timeline: speed, drift angle, turn radius, for hold / release / left-right flicks.
import { createVehicle, stepVehicle, PHYSICS_DT } from '../src/vehicle.js';
const D = 180 / Math.PI;
// a "road" that always runs the way the car is going, centred on it: no edges, no road help
let car = null;
const road = { halfWidth: 1e6, sample(d, o) { const h = car.travel; o.tx = Math.sin(h); o.tz = Math.cos(h); o.x = car.x + (d - car.roadDist) * o.tx; o.z = car.z + (d - car.roadDist) * o.tz; o.y = 0; o.heading = h; o.k = 0; o.grade = 0; return o; } };
function probe(name, wheelAt, secs, every = 0.25) {
  const s = Object.assign(createVehicle(), { roadDist: 0 }); car = s;
  // start at speed
  for (let t = 0; t < 4; t += PHYSICS_DT) stepVehicle(s, 0, PHYSICS_DT, road);
  console.log(`\n${name}`);
  let next = 0, prevTravel = s.travel;
  for (let t = 0; t <= secs; t += PHYSICS_DT) {
    const w = wheelAt(t);
    stepVehicle(s, w, PHYSICS_DT, road);
    if (t >= next) {
      const rate = s.travelRate || 0;
      const R = Math.abs(rate) > 0.01 ? s.speed / Math.abs(rate) : Infinity;
      console.log(`t ${t.toFixed(2).padStart(5)}  wheel ${w.toFixed(2).padStart(5)}  ${(s.speed * 3.6).toFixed(0).padStart(3)} km/h  angle ${(s.slipAngle * D).toFixed(0).padStart(4)}°  radius ${R === Infinity ? '  -  ' : R.toFixed(0).padStart(4) + ' m'}  ${s.drifting ? 'DRIFT' : 'grip '}  front wheels ${(s.steerAngle * D).toFixed(0)}°`);
      next += every;
    }
  }
}
const ramp = (t, t0, a, b, dur = 0.3) => t < t0 ? a : t > t0 + dur ? b : a + (b - a) * (t - t0) / dur;
const mode = process.argv[2] || 'all';
if (mode === 'all' || mode === 'hold') probe('hold full left 3 s, then let go', (t) => t < 3 ? ramp(t, 0, 0, -1) : ramp(t, 3, -1, 0), 5.5);
if (mode === 'all' || mode === 'half') probe('hold half left', (t) => ramp(t, 0, 0, -0.5), 3);
if (mode === 'all' || mode === 'flick') probe('left 2 s, flick right 2 s, let go', (t) => t < 2 ? ramp(t, 0, 0, -1) : t < 4 ? ramp(t, 2, -1, 1, 0.4) : ramp(t, 4, 1, 0), 6, 0.15);
if (mode === 'all' || mode === 'small') probe('small correction (wheel 0.12)', (t) => ramp(t, 0, 0, -0.12), 2, 0.5);
if (mode === 'all' || mode === 'esses') probe('esses rhythm: full left/right every 1.2 s', (t) => { const p = Math.floor(t / 1.2) % 2 ? 1 : -1; const tt = t % 1.2; return tt < 0.2 && t > 1 ? -p + 2 * p * tt / 0.2 : p; }, 6, 0.1);
