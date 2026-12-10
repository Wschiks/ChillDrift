// Scripted "calm driver" laps of the test road.
// The driver looks ahead along the road and moves the steering smoothly and slowly
// (like a relaxed finger: no jerks, limited speed of hand movement).
// It reports whether the car drifts through the bends AND stays on the road.
// Run with:  npm run roadtest      (optional JSON of tuning overrides as an argument)
import { createVehicle, stepVehicle, PHYSICS_DT } from '../src/vehicle.js';
import { TUNING } from '../src/tuning.js';
import { createRoadCurve, ROAD_HALF_WIDTH } from '../src/roadPath.js';

Object.assign(TUNING, JSON.parse(process.argv[2] || '{}'));
const DEG = 180 / Math.PI;
const curve = createRoadCurve();
const N = 2000;
const pts = curve.getSpacedPoints(N).slice(0, N);
const length = curve.getLength();
const step = length / N;

function nearest(x, z, hint) {
  let best = hint, bd = Infinity;
  for (let k = -60; k <= 60; k++) {
    const i = (hint + k + N) % N;
    const d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return { i: best, d: Math.sqrt(bd) };
}

export function lap({ lookAhead = 24, gain = 1.0, handSpeed = 1.6, laps = 1 } = {}) {
  const s = createVehicle();
  const t0 = curve.getTangentAt(0);
  s.x = pts[0].x; s.z = pts[0].z; s.heading = Math.atan2(t0.x, t0.z); s.travel = s.heading;
  s.vx = Math.sin(s.heading) * TUNING.cruiseSpeed; s.vz = Math.cos(s.heading) * TUNING.cruiseSpeed;
  let idx = 0, travelled = 0, finger = 0, t = 0;
  let maxOff = 0, offTime = 0, slipSum = 0, slipN = 0, maxSlip = 0, wobble = 0, prevFinger = 0;
  const carHalf = 1.0;
  while (travelled < length * laps && t < 300) {
    const n = nearest(s.x, s.z, idx);
    let adv = n.i - idx; if (adv < -N / 2) adv += N; if (adv > N / 2) adv -= N;
    travelled += adv * step; idx = n.i;
    // where the road goes, lookAhead metres on
    const target = pts[(idx + Math.round(lookAhead / step)) % N];
    const want = Math.atan2(target.x - s.x, target.z - s.z);
    const travel = Math.atan2(s.vx, s.vz);
    let err = travel - want; err = Math.atan2(Math.sin(err), Math.cos(err)); // + = need to turn right
    // pure pursuit: the turn rate that would arc the car's path onto the target point
    const speed = Math.hypot(s.vx, s.vz);
    const wantYaw = 2 * speed * Math.sin(err) / lookAhead;              // rad/s, + = right
    const desired = Math.max(-1, Math.min(1, wantYaw / (TUNING.turnRate / DEG) * gain));
    // relaxed hand: finger moves at most handSpeed (full range per second)
    finger += Math.max(-handSpeed * PHYSICS_DT, Math.min(handSpeed * PHYSICS_DT, desired - finger));
    wobble += Math.abs(Math.sign(finger - prevFinger) - Math.sign(prevFinger - (s._pp ?? 0))) > 1 ? 1 : 0;
    s._pp = prevFinger; prevFinger = finger;
    stepVehicle(s, finger, PHYSICS_DT);
    t += PHYSICS_DT;
    const off = n.d;
    maxOff = Math.max(maxOff, off);
    if (off + carHalf > ROAD_HALF_WIDTH) offTime += PHYSICS_DT;
    const slip = Math.abs(s.slipAngle) * DEG;
    maxSlip = Math.max(maxSlip, slip);
    if (slip > 5) { slipSum += slip; slipN++; }
  }
  return {
    lapTime: t.toFixed(1), maxOffCentre: maxOff.toFixed(1) + 'm', offRoadTime: offTime.toFixed(1) + 's',
    driftingShare: ((slipN * PHYSICS_DT) / t * 100).toFixed(0) + '%',
    avgDriftAngle: (slipN ? slipSum / slipN : 0).toFixed(0) + '°', maxDriftAngle: maxSlip.toFixed(0) + '°',
  };
}

const drivers = {
  'calm driver': {},
  'lazy driver (slow hand, looks far ahead)': { handSpeed: 0.7, lookAhead: 35 },
};
let fail = false;
for (const [name, opts] of Object.entries(drivers)) {
  const r = lap(opts);
  console.log(name + ', one lap:', r);
  if (parseFloat(r.offRoadTime) > 0) fail = true;
}
if (fail) { console.log('FAIL: left the road'); process.exitCode = 1; }
else console.log('OK: stayed on the road the whole lap.');
