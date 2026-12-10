// Drives 30 km of endless road per style and checks it is safe and smooth.
import { createRoadStream } from '../src/roadStream.js';
for (const style of ['touge', 'forest', 'hills']) {
  const r = createRoadStream(style, 7);
  let minGap = Infinity, maxK = 0, maxDk = 0, maxGrade = 0, prevK = 0, hairpins = 0, inPin = false;
  const s = {};
  const t0 = performance.now();
  for (let d = 0; d < 30000; d += 1) {
    r.update(d);
    r.sample(d, s);
    maxK = Math.max(maxK, Math.abs(s.k));
    maxDk = Math.max(maxDk, Math.abs(s.k - prevK)); prevK = s.k;
    maxGrade = Math.max(maxGrade, Math.abs(s.grade));
    if (Math.abs(s.k) > 1 / 26 && !inPin) { hairpins++; inPin = true; } else if (Math.abs(s.k) < 1 / 60) inPin = false;
    if (d % 25 === 0 && d > 300) {
      // closest OTHER part of the road (more than 200 m away along the road)
      for (let e = r.start; e < r.end; e += 3) {
        if (Math.abs(e - d) < 200) continue;
        const q = r.sample(e, {});
        const g = Math.hypot(q.x - s.x, q.z - s.z);
        if (g < minGap) minGap = g;
      }
    }
  }
  console.log(`${style}: closest other road ${minGap.toFixed(1)} m | tightest radius ${(1 / maxK).toFixed(1)} m | max curvature change per m ${maxDk.toFixed(4)} | steepest ${(maxGrade * 100).toFixed(1)}% | tight bends ${hairpins} in 30 km | ${(performance.now() - t0).toFixed(0)} ms`);
}
