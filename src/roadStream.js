// Endless road generator.
//
// The road is built 1 metre at a time from "pieces": straights, long sweepers,
// medium bends, S-bends and (on the mountain) hairpins. Curvature always ramps in
// and out gradually (like real road design), so the car never gets a sudden jolt.
// Hills come from slow, gentle waves in height along the road.
//
// The road never crosses itself: every new piece is checked against the road
// that already exists, and turned the other way (or straightened) if it would.
//
// Coordinates: Y up. heading 0 = +Z. Turning right = heading going DOWN.
// sample(d) gives position, direction and slope d metres along the road.

const STEP = 1;               // metres between stored points
const KEEP_BEHIND = 400;      // metres of road kept behind the car
const AHEAD = 1400;           // metres generated ahead of the car
const CELL = 24;              // spatial grid cell size (m) for "is anything near here?"

export const ROAD_HALF_WIDTH = 6; // 12 m: two lanes plus room to drift sideways

// Small seeded random generator so a theme always starts with the same first bends.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ROAD_STYLES = {
  // Japanese mountain pass, built for drifting: hardly any straights, hairpin ladders
  // (switchbacks stacked up the hill like the reference photo), quick left-rights,
  // S-bends, esses and the odd long carousel.
  touge: {
    hills: [[7, 700], [1.6, 190], [0.35, 60]],     // [height m, wavelength m] — max ~12% grade
    pieces: [
      // [weight, kind]
      [7, 'straight'], [10, 'sweeper'], [8, 'long'], [22, 'bend'], [16, 'sbend'],
      [14, 'chicane'], [10, 'esses'], [12, 'hairpin'], [9, 'ladder'],
    ],
  },
  // Deep forest: flowing but still always turning, few hairpins, rolling hills.
  forest: {
    hills: [[4, 600], [1, 170], [0.25, 55]],
    pieces: [[9, 'straight'], [22, 'sweeper'], [10, 'long'], [26, 'bend'], [18, 'sbend'], [12, 'chicane'], [8, 'esses'], [3, 'hairpin']],
  },
  // Open golden hills at sunset: long sweepers and carousels over big rolling hills.
  hills: {
    hills: [[10, 900], [2.2, 260], [0.3, 70]],
    pieces: [[12, 'straight'], [32, 'sweeper'], [18, 'long'], [18, 'bend'], [14, 'sbend'], [6, 'chicane']],
  },
};

// Over a long drive the road moves through "sections" with their own character, so it
// doesn't feel the same after an hour: calm flowing stretches, twisty technical bits and
// (on the mountain) hairpin ladders. Numbers multiply each piece's normal chance.
const SECTIONS = {
  flowing:   { len: [700, 1400], mult: { straight: 1.3, sweeper: 2.2, long: 2, bend: 0.7, sbend: 0.9, chicane: 0.5, esses: 0.5, hairpin: 0.15, ladder: 0.1 } },
  twisty:    { len: [600, 1200], mult: { straight: 0.4, sweeper: 0.5, long: 0.5, bend: 1.5, sbend: 1.6, chicane: 2, esses: 2, hairpin: 0.8, ladder: 0.6 } },
  hairpins:  { len: [500, 900],  mult: { straight: 0.6, sweeper: 0.4, long: 0.5, bend: 0.7, sbend: 0.6, chicane: 0.8, esses: 0.6, hairpin: 3, ladder: 3 } },
  mixed:     { len: [700, 1400], mult: {} },
};
const STYLE_SECTIONS = {
  touge: [[3, 'mixed'], [1, 'flowing'], [3, 'twisty'], [4, 'hairpins']],
  forest: [[3, 'mixed'], [2, 'flowing'], [3, 'twisty']],
  hills: [[3, 'mixed'], [4, 'flowing'], [1, 'twisty']],
};
export function createRoadStream(styleName = 'touge', seed = 7) {
  const style = ROAD_STYLES[styleName] || ROAD_STYLES.touge;
  const rand = rng(seed);
  const phases = style.hills.map(() => rand() * Math.PI * 2);

  // Stored points. Point i is at distance (base + i) * STEP from the start.
  let base = 0;
  const px = [], pz = [], ph = [], pk = [], py = [];
  // Spatial grid: cell key -> list of absolute point indices (every 4th point).
  const grid = new Map();

  // generator state
  let gx = 0, gz = 0, gh = 0, gk = 0;
  let plan = [];             // queue of { k: target curvature, len }
  let segLeft = 0, segTarget = 0, rampRate = 0;
  let total = 0;             // absolute index of next point to generate

  const key = (cx, cz) => cx * 73856093 ^ cz * 19349663;
  function gridAdd(i, x, z) {
    const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
    let list = grid.get(k);
    if (!list) grid.set(k, (list = []));
    list.push(i);
  }
  function gridRemoveBefore(minIndex) {
    for (const [k, list] of grid) {
      let n = 0;
      while (n < list.length && list[n] < minIndex) n++;
      if (n === list.length) grid.delete(k);
      else if (n) list.splice(0, n);
    }
  }

  // Is there existing road within `dist` of (x,z), ignoring the newest `ignoreRecent` metres?
  function nearExisting(x, z, dist, ignoreRecent) {
    const limit = total - ignoreRecent / STEP;
    const c = Math.ceil(dist / CELL);
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    const d2 = dist * dist;
    for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) {
      const list = grid.get(key(cx + i, cz + j));
      if (!list) continue;
      for (const idx of list) {
        if (idx >= limit) continue;
        const li = idx - base;
        if (li < 0) continue;
        const dx = px[li] - x, dz = pz[li] - z;
        if (dx * dx + dz * dz < d2) return true;
      }
    }
    return false;
  }

  // Simulate a planned run of curvature segments from the current state; returns
  // false if it would come too close to existing road.
  function pathIsClear(segs) {
    let x = gx, z = gz, h = gh, k = gk;
    let walked = 0;
    for (const s of segs) {
      const rate = s.ramp > 0 ? (s.k - k) / s.ramp : 0;
      for (let m = 0; m < s.len; m += 4) {
        const steps = 4;
        for (let q = 0; q < steps; q++) {
          if (Math.abs(s.k - k) > 1e-6 && s.ramp > 0) k += rate * STEP; else k = s.k;
          if ((rate > 0 && k > s.k) || (rate < 0 && k < s.k)) k = s.k;
          h -= k * STEP;
          x += Math.sin(h) * STEP; z += Math.cos(h) * STEP;
        }
        walked += steps;
        if (walked > 12 && nearExisting(x, z, 30, 70)) return false;
      }
    }
    return true;
  }

  const pickWeighted = (list) => {
    let sum = 0; for (const [w] of list) sum += w;
    let r = rand() * sum;
    for (const [w, v] of list) { if ((r -= w) <= 0) return v; }
    return list[list.length - 1][1];
  };
  const between = (a, b) => a + (b - a) * rand();

  // Build a list of curvature segments for one "piece" turning in direction dir (+1 = right).
  // Built for drifting: straights are short links, every corner flows into the next.
  function makePiece(kind, dir) {
    const ramp = 20;
    const deg = Math.PI / 180;
    const link = () => ({ k: 0, len: between(8, 25), ramp });
    switch (kind) {
      case 'straight': return [{ k: 0, len: between(25, 60), ramp }];
      // medium-fast corner
      case 'sweeper': { const R = between(55, 110); const ang = between(35, 80) * deg; return [{ k: dir / R, len: ang * R, ramp: 28 }, link()]; }
      // long carousel: a big wide arc you can hold one drift through
      case 'long': { const R = between(45, 80); const ang = between(100, 170) * deg; return [{ k: dir / R, len: ang * R, ramp: 30 }, link()]; }
      // the bread and butter drift corner
      case 'bend': { const R = between(25, 50); const ang = between(55, 120) * deg; return [{ k: dir / R, len: ang * R, ramp }, link()]; }
      // S-bend: one way then flowing straight into the other
      case 'sbend': { const R1 = between(30, 55), R2 = between(30, 55); const a1 = between(50, 90) * deg, a2 = between(50, 90) * deg;
        return [{ k: dir / R1, len: a1 * R1, ramp }, { k: -dir / R2, len: a2 * R2, ramp: 26 }, link()]; }
      // chicane: a quick left-right flick
      case 'chicane': { const R = between(24, 38); const a = between(35, 60) * deg;
        return [{ k: 0, len: 12, ramp }, { k: dir / R, len: a * R, ramp: 14 }, { k: -dir / R, len: a * 2 * R, ramp: 18 }, { k: dir / R, len: a * R, ramp: 18 }, link()]; }
      // esses: three or four alternating bends in a row (drift transitions!)
      case 'esses': { const n = 3 + (rand() < 0.4 ? 1 : 0); const out = []; let d = dir;
        for (let i = 0; i < n; i++) { const R = between(28, 50); out.push({ k: d / R, len: between(45, 85) * deg * R, ramp: 22 }); d = -d; }
        out.push(link()); return out; }
      // hairpin: a tight U-turn
      case 'hairpin': { const R = between(17, 24); const ang = between(150, 178) * deg;
        return [{ k: 0, len: 18, ramp }, { k: dir / R, len: ang * R - 10, ramp: 16 }, { k: 0, len: between(20, 40), ramp: 16 }]; }
      // hairpin ladder: switchbacks stacked one above the other, like on a real pass
      case 'ladder': { const n = 2 + (rand() < 0.5 ? 1 : 0); const out = [{ k: 0, len: 15, ramp }]; let d = dir;
        for (let i = 0; i < n; i++) { const R = between(18, 23); out.push({ k: d / R, len: between(165, 180) * deg * R - 10, ramp: 16 }, { k: 0, len: between(35, 70), ramp: 16 }); d = -d; }
        return out; }
    }
    return [{ k: 0, len: 50, ramp }];
  }

  let section = 'mixed', sectionEnd = 600; // calm, normal start
  let weights = style.pieces;
  function planNext() {
    if (total * STEP > sectionEnd) {
      const list = STYLE_SECTIONS[styleName] || STYLE_SECTIONS.touge;
      let next = pickWeighted(list);
      if (next === section) next = pickWeighted(list); // prefer a change
      section = next;
      const S = SECTIONS[section];
      sectionEnd = total * STEP + between(S.len[0], S.len[1]);
      weights = style.pieces.map(([w, k]) => [w * (S.mult[k] ?? 1), k]);
    }
    for (let attempt = 0; attempt < 12; attempt++) {
      const kind = attempt < 8 ? pickWeighted(weights) : 'straight';
      // prefer turning back toward the road's general direction (+Z) so it doesn't spiral
      const drift = gh; // heading relative to the start direction
      let dir = rand() < 0.5 ? 1 : -1;
      if (Math.abs(drift) > 1.4 && rand() < 0.8) dir = drift > 0 ? 1 : -1; // turning right lowers heading
      for (const d of [dir, -dir]) {
        const segs = makePiece(kind, d);
        // also require an open run-out after the piece, so the road never boxes itself in
        if (pathIsClear([...segs, { k: 0, len: 150, ramp: 22 }])) { plan.push(...segs); return; }
      }
    }
    // Nothing fits: find any gentle curve with open space ahead.
    for (let R = 300; R >= 40; R -= 20) for (const d of [1, -1]) {
      const segs = [{ k: d / R, len: 70, ramp: 25 }];
      if (pathIsClear([...segs, { k: 0, len: 150, ramp: 22 }])) { plan.push(...segs); return; }
    }
    plan.push({ k: (gh > 0 ? 1 : -1) / 60, len: 60, ramp: 25 });
  }

  function heightAt(d) {
    let y = 0;
    style.hills.forEach(([a, wl], i) => { y += a * Math.sin(d * 2 * Math.PI / wl + phases[i]); });
    return y;
  }

  function generate(upTo) {
    while (total < upTo) {
      if (segLeft <= 0) {
        if (!plan.length) planNext();
        const s = plan.shift();
        segLeft = s.len; segTarget = s.k;
        rampRate = s.ramp > 0 ? Math.abs(s.k - gk) / s.ramp : 1e9;
      }
      // ease curvature toward the target (gradual: no jolts)
      const dk = segTarget - gk;
      gk += Math.sign(dk) * Math.min(Math.abs(dk), rampRate * STEP);
      gh -= gk * STEP;
      gx += Math.sin(gh) * STEP;
      gz += Math.cos(gh) * STEP;
      px.push(gx); pz.push(gz); ph.push(gh); pk.push(gk); py.push(heightAt(total * STEP));
      if (total % 4 === 0) gridAdd(total, gx, gz);
      total++;
      segLeft -= STEP;
    }
  }

  // point 0 at the origin, heading +Z
  px.push(0); pz.push(0); ph.push(0); pk.push(0); py.push(heightAt(0)); gridAdd(0, 0, 0); total = 1;
  plan.push({ k: 0, len: 70, ramp: 1 }); // short calm straight start
  generate(AHEAD);

  const out = { x: 0, y: 0, z: 0, tx: 0, tz: 1, heading: 0, k: 0, grade: 0 };

  return {
    halfWidth: ROAD_HALF_WIDTH,
    style: styleName,
    get start() { return base * STEP; },
    get section() { return section; },
    get end() { return (total - 1) * STEP; },

    // Keep road generated ahead of distance d, and forget road far behind it.
    update(d) {
      generate(Math.floor(d / STEP) + AHEAD);
      const dropTo = Math.floor((d - KEEP_BEHIND) / STEP);
      if (dropTo - base > 200) {
        const n = dropTo - base;
        px.splice(0, n); pz.splice(0, n); ph.splice(0, n); pk.splice(0, n); py.splice(0, n);
        base += n;
        gridRemoveBefore(base);
      }
    },

    // Everything about the road d metres from the start.
    sample(d, o = out) {
      let fi = d / STEP - base;
      fi = Math.max(0, Math.min(px.length - 1.001, fi));
      const i = Math.floor(fi), f = fi - i;
      o.x = px[i] + (px[i + 1] - px[i]) * f;
      o.z = pz[i] + (pz[i + 1] - pz[i]) * f;
      o.heading = ph[i] + (ph[i + 1] - ph[i]) * f;
      o.k = pk[i] + (pk[i + 1] - pk[i]) * f;
      o.tx = Math.sin(o.heading); o.tz = Math.cos(o.heading);
      o.y = heightAt(d);
      o.grade = (heightAt(d + 1) - heightAt(d - 1)) / 2;
      return o;
    },
    heightAt,

    // Call fn(x, z, heading, y, k, d) for every 4th road point within `radius` of (x,z).
    forNear(x, z, radius, fn) {
      const c = Math.ceil(radius / CELL);
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      const r2 = radius * radius;
      for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) {
        const list = grid.get(key(cx + i, cz + j));
        if (!list) continue;
        for (const idx of list) {
          const li = idx - base; if (li < 0 || li >= px.length) continue;
          const dx = px[li] - x, dz = pz[li] - z;
          if (dx * dx + dz * dz > r2) continue;
          fn(px[li], pz[li], ph[li], py[li], pk[li], idx * STEP);
        }
      }
    },

    // Nearest road point to (x,z) within `radius` m: { d, lat (+ = right of road), y } or null.
    nearest(x, z, radius = 60) {
      const c = Math.ceil(radius / CELL);
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      let best = -1, bd = radius * radius;
      for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) {
        const list = grid.get(key(cx + i, cz + j));
        if (!list) continue;
        for (const idx of list) {
          const li = idx - base; if (li < 0 || li >= px.length) continue;
          const dx = px[li] - x, dz = pz[li] - z, dd = dx * dx + dz * dz;
          if (dd < bd) { bd = dd; best = li; }
        }
      }
      if (best < 0) return null;
      // refine among neighbouring 1 m points
      let li = best, bdd = bd;
      for (let q = Math.max(0, best - 4); q <= Math.min(px.length - 1, best + 4); q++) {
        const dx = px[q] - x, dz = pz[q] - z, dd = dx * dx + dz * dz;
        if (dd < bdd) { bdd = dd; li = q; }
      }
      const h = ph[li];
      const rx = -Math.cos(h), rz = Math.sin(h);
      const lat = (x - px[li]) * rx + (z - pz[li]) * rz;
      const d = (li + base) * STEP;
      return { d, lat, dist: Math.sqrt(bdd), y: heightAt(d), k: pk[li] };
    },
  };
}
