// The endless world around the road: terrain, trees, road surface and markings,
// guardrails, sky, distant mountains, light and things drifting through the air.
//
// Everything is built in pieces just ahead of the car and thrown away behind it:
//   • road chunks: 40 m of road each (surface, lines, fallen leaves, guardrails, signs)
//   • terrain tiles: 48 × 48 m squares of ground with their trees merged in
// Terrain height comes from the road: flat next to it, then rising into the
// mountain on one side and falling away on the other (per theme).

import * as THREE from 'three';
import { createRoadStream } from './roadStream.js';
import { THEMES } from './themes.js';
import { treeTemplate, TRUNK_COLOR, BIRCH_COLOR } from './trees.js';

const TILE = 48;          // m, terrain tile size
const RES = 4;            // m between terrain points
const NV = TILE / RES + 1; // points per tile side
const TILE_REACH = 92;    // tiles whose middle is within this of the road get built
const QUERY_R = 150;      // m, how far road points still shape the ground
const CHUNK = 40;         // m of road per road chunk

// ── small helpers ──
function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed), c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, seed) {
  return vnoise(x / 60, z / 60, seed) * 0.6 + vnoise(x / 23, z / 23, seed + 7) * 0.3 + vnoise(x / 9, z / 9, seed + 13) * 0.1;
}
function rngFrom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Push a flat-coloured triangle list into arrays.
function pushTri(P, N, C, a, b, c, col) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  for (const p of [a, b, c]) { P.push(p[0], p[1], p[2]); N.push(nx, ny, nz); C.push(col.r, col.g, col.b); }
}
function pushQuad(P, N, C, a, b, c, d, col) { pushTri(P, N, C, a, b, c, col); pushTri(P, N, C, a, c, d, col); }
function makeGeo(P, N, C) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}

export function createWorld(scene, themeName, parent = scene) {
  const theme = THEMES[themeName] || THEMES.touge;
  const stream = createRoadStream(theme.road, theme.seed);
  const hw = stream.halfWidth;
  const T = theme.terrain;
  const seed = theme.seed * 31 + 3;
  const sidePhase = theme.seed * 1.7;
  const group = new THREE.Group();
  group.name = 'World';
  parent.add(group);
  const viewAhead = Math.min(620, theme.fog.far + 140);

  // ── atmosphere ──
  const fogColor = new THREE.Color(theme.fog.color);
  scene.background = fogColor;
  scene.fog = new THREE.Fog(fogColor, theme.fog.near, theme.fog.far);

  const sunDir = new THREE.Vector3(...theme.sky.sunDir).normalize();
  const hemi = new THREE.HemisphereLight(theme.hemi.sky, theme.hemi.ground, theme.hemi.intensity);
  const sun = new THREE.DirectionalLight(theme.sunLight.color, theme.sunLight.intensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  group.add(hemi, sun, sun.target);

  const sky = buildSky(theme, sunDir, fogColor);
  const ridges = buildRidges(theme, fogColor, seed);
  group.add(sky, ridges);
  const air = buildAir(theme);
  group.add(air.points);

  // ── materials (shared by all pieces of this world) ──
  const mats = {
    terrain: new THREE.MeshLambertMaterial({ vertexColors: true }),
    trees: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    road: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: theme.roadRough, metalness: 0 }),
    marks: new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    props: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  };

  // ── ground height: shaped by the road ──
  // Which side of the road the mountain is on slowly changes along the road.
  const upSide = (d) => Math.max(-1, Math.min(1, 1.6 * Math.sin(d * 2 * Math.PI / T.sideWave + sidePhase)));
  const flat = hw + 6; // flat verge out to here, so the ground never pokes through the road
  function profile(lat, d) {
    const s = Math.abs(lat) - flat;
    if (s <= 0) return -0.12;
    const a = ((lat > 0 ? 1 : -1) * upSide(d) + 1) / 2;   // 1 = uphill side, 0 = drop side
    const up = Math.min(T.upMax, s * T.up + s * s * T.up * 0.006);
    const down = -Math.min(T.downMax, s * T.down);
    const e = smooth(0, 7, s);
    return -0.12 + (down + (up - down) * a) * e;
  }
  let qx = 0, qz = 0, ws = 0, hs = 0, dmin2 = Infinity;
  const gather = (px, pz, h, y, k, d) => {
    const dx = qx - px, dz = qz - pz;
    const d2 = dx * dx + dz * dz;
    const lat = -dx * Math.cos(h) + dz * Math.sin(h);
    const w = 1 / (d2 * d2 + 0.01);
    ws += w; hs += w * (y + profile(lat, d));
    if (d2 < dmin2) dmin2 = d2;
  };
  const G = { h: 0, dist: 0 };
  function ground(x, z) {
    qx = x; qz = z; ws = 0; hs = 0; dmin2 = Infinity;
    stream.forNear(x, z, QUERY_R, gather);
    const dist = Math.sqrt(dmin2);
    let h = ws > 0 ? hs / ws : -6;
    h += (fbm(x, z, seed) - 0.5) * 2 * T.noise * smooth(flat, flat + 25, dist);
    G.h = h; G.dist = dist;
    return G;
  }

  // ── terrain tiles (ground + trees) ──
  const tiles = new Map();
  const cA = new THREE.Color(theme.ground.a), cB = new THREE.Color(theme.ground.b);
  const cVerge = new THREE.Color(theme.ground.verge), cRock = new THREE.Color(theme.ground.rock);
  const cShoulder = new THREE.Color(theme.shoulder);
  const tmpC = new THREE.Color();

  function buildTile(tx, tz) {
    const ox = tx * TILE, oz = tz * TILE;
    const E = NV + 2; // with a border ring for smooth normals across tiles
    const H = new Float32Array(E * E), D = new Float32Array(E * E);
    for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) {
      const g = ground(ox + (i - 1) * RES, oz + (j - 1) * RES);
      H[j * E + i] = g.h; D[j * E + i] = g.dist;
    }
    const pos = new Float32Array(NV * NV * 3), nrm = new Float32Array(NV * NV * 3), col = new Float32Array(NV * NV * 3);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
      const e = (j + 1) * E + (i + 1), v = j * NV + i;
      const h = H[e];
      pos[v * 3] = i * RES; pos[v * 3 + 1] = h; pos[v * 3 + 2] = j * RES;
      const nx = H[e - 1] - H[e + 1], nz = H[e - E] - H[e + E], ny = 2 * RES;
      const l = Math.hypot(nx, ny, nz);
      nrm[v * 3] = nx / l; nrm[v * 3 + 1] = ny / l; nrm[v * 3 + 2] = nz / l;
      // colour: worn verge by the road, grass patches further out, rock on steep slopes
      const x = ox + i * RES, z = oz + j * RES;
      const dist = D[e];
      tmpC.copy(cA).lerp(cB, Math.min(1, vnoise(x / 17, z / 17, seed + 5) * 0.6 + vnoise(x / 380, z / 380, seed + 41) * 0.7));
      tmpC.lerp(cVerge, 1 - smooth(hw + 2, hw + 9, dist));
      tmpC.lerp(cShoulder, 1 - smooth(hw + 0.5, hw + 3, dist));
      tmpC.lerp(cRock, smooth(0.8, 0.62, ny / l));
      const shade = 0.86 + vnoise(x / 5, z / 5, seed + 9) * 0.2 + (vnoise(x / 41, z / 41, seed + 4) - 0.5) * 0.16;
      col[v * 3] = tmpC.r * shade; col[v * 3 + 1] = tmpC.g * shade; col[v * 3 + 2] = tmpC.b * shade;
    }
    const idx = [];
    for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NV - 1; i++) {
      const a = j * NV + i, b = (j + 1) * NV + i, c = j * NV + i + 1, d = (j + 1) * NV + i + 1;
      if ((i + j) & 1) { idx.push(a, b, c, c, b, d); } else { idx.push(a, b, d, a, d, c); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mats.terrain);
    mesh.position.set(ox, 0, oz);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    group.add(mesh);

    const treeMesh = buildTrees(tx, tz, ox, oz);
    if (treeMesh) group.add(treeMesh);
    return { mesh, treeMesh, seen: 0 };
  }

  const kinds = theme.trees.kinds;
  const treeCol = new THREE.Color();
  function buildTrees(tx, tz, ox, oz) {
    const rand = rngFrom(Math.imul(tx, 73856093) ^ Math.imul(tz, 19349663) ^ seed);
    const picks = [];
    let verts = 0;
    // The landscape slowly changes over a few hundred metres: denser or sparser woods,
    // and which tree kind is most common.
    const cx = ox + TILE / 2, cz = oz + TILE / 2;
    const density = 0.45 + vnoise(cx / 420, cz / 420, seed + 31) * 1.0;
    const favour = Math.min(kinds.length - 1, Math.floor(vnoise(cx / 520, cz / 520, seed + 37) * kinds.length * 1.2));
    const kw = kinds.map(([k, w], i) => [k, w * (i === favour ? 2.5 : 1)]);
    const kwSum = kw.reduce((s, k) => s + k[1], 0);
    const count = Math.round(theme.trees.perTile * density);
    for (let n = 0; n < count; n++) {
      const x = ox + rand() * TILE, z = oz + rand() * TILE;
      const r1 = rand(), r2 = rand(), r3 = rand(), r4 = rand();
      // groves: trees gather in patches with clearings between
      if (vnoise(x / 34, z / 34, seed + 21) < 0.32) continue;
      const g = ground(x, z);
      if (g.dist < hw + theme.trees.nearRoad + r4 * 6 || g.dist > 125) continue;
      let pick = r1 * kwSum, kind = kw[0][0];
      for (const [k, w] of kw) { if ((pick -= w) <= 0) { kind = k; break; } }
      const t = treeTemplate(kind, Math.floor(r2 * 3));
      picks.push({ t, kind, x: x - ox, y: g.h - 0.3, z: z - oz, s: 1.15 + r3 * 1.0, rot: r4 * Math.PI * 2, c: rand() });
      verts += t.count;
    }
    if (!picks.length) return null;
    const pos = new Float32Array(verts * 3), nrm = new Float32Array(verts * 3), col = new Float32Array(verts * 3);
    let o = 0;
    for (const p of picks) {
      const pal = theme.palette[p.kind] || theme.palette.round || [0x557733];
      treeCol.setHex(pal[Math.floor(p.c * pal.length)]);
      const cs = Math.cos(p.rot), sn = Math.sin(p.rot);
      const { pos: tp, nrm: tn, part, count } = p.t;
      const tint = 0.85 + p.c * 0.25;
      for (let i = 0; i < count; i++) {
        const a = i * 3;
        const lx = tp[a] * p.s, ly = tp[a + 1] * p.s, lz = tp[a + 2] * p.s;
        pos[o] = p.x + lx * cs + lz * sn; pos[o + 1] = p.y + ly; pos[o + 2] = p.z - lx * sn + lz * cs;
        nrm[o] = tn[a] * cs + tn[a + 2] * sn; nrm[o + 1] = tn[a + 1]; nrm[o + 2] = -tn[a] * sn + tn[a + 2] * cs;
        const c = part[i] === 1 ? treeCol : part[i] === 2 ? BIRCH_COLOR : TRUNK_COLOR;
        const t2 = part[i] === 1 ? tint : 1;
        col[o] = c.r * t2; col[o + 1] = c.g * t2; col[o + 2] = c.b * t2;
        o += 3;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mats.trees);
    mesh.position.set(ox, 0, oz);
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    return mesh;
  }

  // ── road chunks ──
  const chunks = new Map();
  const cAsphalt = new THREE.Color(theme.asphalt);
  const cCentre = new THREE.Color(theme.centreColor), cEdge = new THREE.Color(theme.edgeColor);
  const cRail = new THREE.Color(0xe9e9e4), cPost = new THREE.Color(0x9a9a96);
  const cRed = new THREE.Color(0xc8282a), cWhite = new THREE.Color(0xf4f2ec), cWood = new THREE.Color(0x6b4f36);
  const litter = theme.roadLitter.colors.map((h) => new THREE.Color(h));
  const S = {};

  function buildChunk(ci) {
    const d0 = ci * CHUNK;
    stream.sample(d0, S);
    const ox = S.x, oy = S.y, oz = S.z;
    const rows = [];
    for (let d = d0; d <= d0 + CHUNK + 0.001; d += 1) {
      stream.sample(d, S);
      rows.push({ d, x: S.x - ox, y: S.y - oy, z: S.z - oz, rx: -S.tz, rz: S.tx, tx: S.tx, tz: S.tz, k: S.k });
    }
    const at = (r, lat, up) => [r.x + r.rx * lat, r.y + up, r.z + r.rz * lat];
    const group2 = new THREE.Group();
    group2.position.set(ox, oy, oz);

    // road surface + gravel shoulders
    {
      const P = [], N = [], C = [];
      // the asphalt is split into strips with patchy, worn tones, so you can see the road
      // rush past underneath the car (speed!) while it still looks like smooth low-poly tarmac
      const lats = [-hw - 2.2, -hw - 0.6, -hw, -hw * 0.6, -hw * 0.2, hw * 0.2, hw * 0.6, hw, hw + 0.6, hw + 2.2];
      const ups = [-0.2, -0.02, 0, 0, 0, 0, 0, 0, -0.02, -0.2];
      const nL = lats.length - 1;
      for (let i = 0; i < rows.length - 1; i++) {
        const a = rows[i], b = rows[i + 1];
        const patch = 0.9 + vnoise(a.d / 7, 0.5, seed + 2) * 0.18;
        for (let l = 0; l < nL; l++) {
          const tarmac = l >= 2 && l < nL - 2;
          const wear = tarmac ? 0.93 + vnoise(a.d / 2.3, l * 1.9, seed + 5) * 0.14 : 1;
          const col = (tarmac ? tmpC.copy(cAsphalt).multiplyScalar(patch * wear) : tmpC.copy(cShoulder).multiplyScalar(patch * (l === 0 || l === nL - 1 ? 0.9 : 1)));
          const p0 = at(a, lats[l], ups[l]), p1 = at(a, lats[l + 1], ups[l + 1]);
          const p2 = at(b, lats[l + 1], ups[l + 1]), p3 = at(b, lats[l], ups[l]);
          // winding so the face points up
          pushQuad(P, N, C, p0, p1, p2, p3, col);
        }
      }
      const m = new THREE.Mesh(makeGeo(P, N, C), mats.road);
      m.receiveShadow = true;
      group2.add(m);
    }

    // painted lines + fallen leaves / petals
    {
      const P = [], N = [], C = [];
      const strip = (lat, w, col, on) => {
        for (let i = 0; i < rows.length - 1; i++) {
          const a = rows[i], b = rows[i + 1];
          if (on && !on(a.d)) continue;
          pushQuad(P, N, C, at(a, lat - w / 2, 0.01), at(a, lat + w / 2, 0.01), at(b, lat + w / 2, 0.01), at(b, lat - w / 2, 0.01), col);
        }
      };
      strip(-hw + 0.3, 0.16, cEdge);
      strip(hw - 0.3, 0.16, cEdge);
      if (theme.bendStripes) {
        // red-and-white bands painted along both edges through the bends
        for (const side of [-1, 1]) {
          const inner = side * (hw - 1.55), outer = side * (hw - 0.45);
          for (let i = 0; i < rows.length - 1; i++) {
            const a = rows[i], b = rows[i + 1];
            if (Math.abs(a.k) < 1 / 75 || Math.abs(b.k) < 1 / 75) continue;
            const col = Math.floor(a.d / 1.5) % 2 ? cWhite : cRed;
            const lo = Math.min(inner, outer), hi = Math.max(inner, outer);
            pushQuad(P, N, C, at(a, lo, 0.012), at(a, hi, 0.012), at(b, hi, 0.012), at(b, lo, 0.012), col);
          }
        }
      }
      if (theme.centre === 'double') { strip(-0.13, 0.11, cCentre); strip(0.13, 0.11, cCentre); }
      else if (theme.centre === 'single') strip(0, 0.14, cCentre);
      else strip(0, 0.13, cCentre, (d) => (d % 10) < 4);
      const rand = rngFrom(ci * 9301 + seed);
      const L = theme.roadLitter;
      for (let n = 0; n < L.perChunk; n++) {
        const i = Math.floor(rand() * (rows.length - 1));
        const r = rows[i];
        let side = rand() * 2 - 1;
        const lat = Math.sign(side) * Math.pow(Math.abs(side), 0.45) * (hw + 0.45);
        const ang = rand() * Math.PI, s = L.size * (0.6 + rand() * 0.8);
        const cx = r.x + r.rx * lat + r.tx * rand(), cz = r.z + r.rz * lat + r.tz * rand();
        const ca = Math.cos(ang) * s, sa = Math.sin(ang) * s;
        const y = r.y + 0.015 - (Math.abs(lat) > hw ? 0.02 : 0);
        const col = tmpC.copy(litter[Math.floor(rand() * litter.length)]).multiplyScalar(0.8 + rand() * 0.3);
        pushQuad(P, N, C, [cx - ca, y, cz - sa * 0.6], [cx - sa * 0.6, y, cz + ca], [cx + ca, y, cz + sa * 0.6], [cx + sa * 0.6, y, cz - ca], col);
      }
      group2.add(new THREE.Mesh(makeGeo(P, N, C), mats.marks));
    }

    // guardrails on the drop side, chevron signs on the outside of tight bends
    {
      const P = [], N = [], C = [];
      for (const side of [-1, 1]) {
        const railOn = rows.map((r) => {
          const drop = theme.guardrails && side * upSide(r.d) < -0.25;
          const outer = Math.sign(r.k) === -side && Math.abs(r.k) > 1 / 38; // right bend (k>0) → outside is left
          return drop || outer;
        });
        const lat = side * (hw + 1.0);
        for (let i = 0; i < rows.length - 1; i++) {
          if (!railOn[i] || !railOn[i + 1]) continue;
          const a = rows[i], b = rows[i + 1];
          pushQuad(P, N, C, at(a, lat, 0.42), at(b, lat, 0.42), at(b, lat, 0.74), at(a, lat, 0.74), cRail);
          if (Math.round(a.d) % 4 === 0) {
            const p = at(a, lat + side * 0.08, 0);
            const w = 0.06;
            pushQuad(P, N, C, [p[0] - w, p[1] - 0.3, p[2] - w], [p[0] + w, p[1] - 0.3, p[2] - w], [p[0] + w, p[1] + 0.8, p[2] - w], [p[0] - w, p[1] + 0.8, p[2] - w], cPost);
            pushQuad(P, N, C, [p[0] - w, p[1] - 0.3, p[2] + w], [p[0] + w, p[1] - 0.3, p[2] + w], [p[0] + w, p[1] + 0.8, p[2] + w], [p[0] - w, p[1] + 0.8, p[2] + w], cPost);
            pushQuad(P, N, C, [p[0] - w, p[1] - 0.3, p[2] - w], [p[0] - w, p[1] - 0.3, p[2] + w], [p[0] - w, p[1] + 0.8, p[2] + w], [p[0] - w, p[1] + 0.8, p[2] - w], cPost);
            pushQuad(P, N, C, [p[0] + w, p[1] - 0.3, p[2] - w], [p[0] + w, p[1] - 0.3, p[2] + w], [p[0] + w, p[1] + 0.8, p[2] + w], [p[0] + w, p[1] + 0.8, p[2] - w], cPost);
          }
        }
        // wooden ranch fence (open hills)
        if (theme.fence) {
          const flat = hw + 3.4;
          for (let i = 0; i < rows.length - 1; i++) {
            const a = rows[i], b = rows[i + 1];
            if (railOn[i] || railOn[i + 1]) continue;
            const L = side * flat;
            pushQuad(P, N, C, at(a, L, 0.78), at(b, L, 0.78), at(b, L, 0.86), at(a, L, 0.86), cWood);
            pushQuad(P, N, C, at(a, L, 0.42), at(b, L, 0.42), at(b, L, 0.48), at(a, L, 0.48), cWood);
            if (Math.round(a.d) % 5 === 0) {
              const p = at(a, L, 0), w = 0.06;
              pushQuad(P, N, C, [p[0] - w, p[1] - 0.3, p[2]], [p[0] + w, p[1] - 0.3, p[2]], [p[0] + w, p[1] + 0.95, p[2]], [p[0] - w, p[1] + 0.95, p[2]], cWood);
              pushQuad(P, N, C, [p[0], p[1] - 0.3, p[2] - w], [p[0], p[1] - 0.3, p[2] + w], [p[0], p[1] + 0.95, p[2] + w], [p[0], p[1] + 0.95, p[2] - w], cWood);
            }
          }
        }
        // chevrons: red boards with a white arrow pointing round the bend
        for (let i = 0; i < rows.length; i += 7) {
          const r = rows[i];
          if (!(Math.sign(r.k) === -side && Math.abs(r.k) > 1 / 30)) continue;
          const c = at(r, side * (hw + 2.0), 0);
          const ux = r.tx, uz = r.tz; // board spans along the road
          const P0 = (u, v, push = 0) => [c[0] + ux * u - r.rx * side * push, c[1] + v, c[2] + uz * u - r.rz * side * push];
          // post
          pushQuad(P, N, C, P0(-0.04, -0.4), P0(0.04, -0.4), P0(0.04, 1.0), P0(-0.04, 1.0), cPost);
          // board
          pushQuad(P, N, C, P0(-0.45, 1.0), P0(0.45, 1.0), P0(0.45, 1.6), P0(-0.45, 1.6), cRed);
          // arrow ">" (points along the road = round the bend), slightly in front of the board
          const f = 0.02;
          pushQuad(P, N, C, P0(-0.2, 1.47, f), P0(-0.08, 1.47, f), P0(0.16, 1.3, f), P0(0.04, 1.3, f), cWhite);
          pushQuad(P, N, C, P0(0.04, 1.3, f), P0(0.16, 1.3, f), P0(-0.08, 1.13, f), P0(-0.2, 1.13, f), cWhite);
        }
      }
      if (P.length) {
        const m = new THREE.Mesh(makeGeo(P, N, C), mats.props);
        m.castShadow = true;
        group2.add(m);
      }
    }

    group2.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
    group.add(group2);
    return group2;
  }

  function disposeObj(o) {
    o.traverse((m) => { if (m.geometry) m.geometry.dispose(); });
    group.remove(o);
  }

  // ── keeping the right pieces around the car ──
  let lastScan = -1e9;
  const needed = new Map();
  const queue = [];
  function scanTiles(carDist) {
    needed.clear();
    const s = {};
    for (let d = Math.max(stream.start, carDist - 140); d <= carDist + viewAhead; d += 12) {
      stream.sample(d, s);
      const pri = Math.abs(d - carDist) + (d < carDist ? 150 : 0);
      const t0x = Math.floor((s.x - TILE_REACH) / TILE), t1x = Math.floor((s.x + TILE_REACH) / TILE);
      const t0z = Math.floor((s.z - TILE_REACH) / TILE), t1z = Math.floor((s.z + TILE_REACH) / TILE);
      for (let tz = t0z; tz <= t1z; tz++) for (let tx = t0x; tx <= t1x; tx++) {
        const cx = (tx + 0.5) * TILE - s.x, cz = (tz + 0.5) * TILE - s.z;
        if (cx * cx + cz * cz > TILE_REACH * TILE_REACH) continue;
        const k = tx + ',' + tz;
        const prev = needed.get(k);
        if (prev === undefined || pri < prev) needed.set(k, pri);
      }
    }
    for (const [k, t] of tiles) {
      if (!needed.has(k)) { disposeObj(t.mesh); if (t.treeMesh) disposeObj(t.treeMesh); tiles.delete(k); }
    }
    queue.length = 0;
    for (const [k, pri] of needed) if (!tiles.has(k)) queue.push([pri, k]);
    queue.sort((a, b) => a[0] - b[0]);
  }

  function update(carDist, camera, dt, budgetMs = 5) {
    stream.update(carDist);
    const t0 = performance.now();

    // road chunks
    const c0 = Math.max(0, Math.floor((carDist - 160) / CHUNK)), c1 = Math.floor((carDist + viewAhead) / CHUNK);
    for (const [ci, g] of chunks) if (ci < c0 - 1 || ci > c1 + 1) { disposeObj(g); chunks.delete(ci); }
    for (let ci = c0; ci <= c1; ci++) {
      if (chunks.has(ci)) continue;
      chunks.set(ci, buildChunk(ci));
      if (performance.now() - t0 > budgetMs && ci * CHUNK > carDist + 120) break;
    }

    // terrain
    if (Math.abs(carDist - lastScan) > 10) { scanTiles(carDist); lastScan = carDist; }
    while (queue.length) {
      const [pri, k] = queue[0];
      if (performance.now() - t0 > budgetMs && pri > 110) break;
      queue.shift();
      if (tiles.has(k)) continue;
      const [tx, tz] = k.split(',').map(Number);
      tiles.set(k, buildTile(tx, tz));
    }

    // sky and far mountains stay centred on the camera
    sky.position.copy(camera.position);
    ridges.position.set(camera.position.x, camera.position.y - 25, camera.position.z);
    air.update(camera, dt);
  }

  function followCar(x, y, z) {
    sun.target.position.set(x, y, z);
    sun.position.set(x + sunDir.x * 80, y + Math.max(sunDir.y, 0.35) * 80, z + sunDir.z * 80);
    sun.target.updateMatrixWorld();
  }

  // Build everything near the start before the first frame.
  function prime(carDist, camera) {
    stream.update(carDist);
    scanTiles(carDist); lastScan = carDist;
    update(carDist, camera, 0, 1e9);
  }

  function dispose() {
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.uniforms) o.material.dispose(); });
    for (const m of Object.values(mats)) m.dispose();
    air.dispose();
    sun.dispose();
    parent.remove(group);
  }

  return {
    theme, stream, ground, update, prime, followCar, dispose,
    get pieces() { return { tiles: tiles.size, chunks: chunks.size, queued: queue.length }; },
  };
}

// ── sky: a gradient dome with a soft sun glow ──
function buildSky(theme, sunDir, fogColor) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(theme.sky.top) },
      horizon: { value: new THREE.Color(theme.sky.horizon) },
      fogc: { value: fogColor.clone() },
      sunColor: { value: new THREE.Color(theme.sky.sun) },
      sunDir: { value: sunDir.clone() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 top, horizon, fogc, sunColor, sunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = mix(horizon, top, pow(smoothstep(0.0, 0.45, h), 0.7));
        c = mix(fogc, c, smoothstep(-0.02, 0.14, h));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sunColor * (pow(s, 900.0) * 3.0 + pow(s, 40.0) * 0.35 + pow(s, 6.0) * 0.18);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

// ── distant mountain silhouettes, two layers fading into the haze ──
function buildRidges(theme, fogColor, seed) {
  const P = [], C = [];
  const idx = [];
  const rand = rngFrom(seed + 99);
  const layers = [
    { r: 980, col: new THREE.Color(theme.ridges.far).lerp(fogColor, 0.45), hm: 1.25 },
    { r: 760, col: new THREE.Color(theme.ridges.near).lerp(fogColor, 0.25), hm: 0.85 },
  ];
  const SEG = 180;
  for (const L of layers) {
    const ph = [rand() * 6.3, rand() * 6.3, rand() * 6.3, rand() * 6.3, rand() * 6.3];
    const base = P.length / 3;
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      let h = 0.5 + 0.22 * Math.sin(2 * a + ph[0]) + 0.16 * Math.sin(5 * a + ph[1]) + 0.1 * Math.sin(11 * a + ph[2])
        + 0.06 * Math.sin(23 * a + ph[3]) + 0.03 * Math.sin(47 * a + ph[4]);
      h = Math.max(0.08, h) * theme.ridges.height * L.hm;
      const x = Math.sin(a) * L.r, z = Math.cos(a) * L.r;
      P.push(x, -60, z, x, h, z);
      C.push(fogColor.r, fogColor.g, fogColor.b, L.col.r, L.col.g, L.col.b);
      if (i < SEG) { const v = base + i * 2; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  m.renderOrder = -5;
  m.frustumCulled = false;
  return m;
}

// ── petals / leaves / pollen floating around the camera ──
function buildAir(theme) {
  const A = theme.air;
  const n = A.count;
  const BOX = 36, HALF = BOX / 2;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), seedv = new Float32Array(n);
  const rand = rngFrom(theme.seed * 7 + 1);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rand() - 0.5) * BOX; pos[i * 3 + 1] = rand() * 14 - 2; pos[i * 3 + 2] = (rand() - 0.5) * BOX;
    c.setHex(A.colors[Math.floor(rand() * A.colors.length)]);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    seedv[i] = rand() * 100;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const x = cv.getContext('2d');
  x.fillStyle = '#fff';
  x.beginPath(); x.ellipse(16, 16, 13, 7, 0.6, 0, Math.PI * 2); x.fill();
  const tex = new THREE.CanvasTexture(cv);
  const mat = new THREE.PointsMaterial({ size: A.size, map: tex, vertexColors: true, transparent: true, alphaTest: 0.4, depthWrite: false });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  let time = 0;
  const origin = new THREE.Vector3();
  let started = false;
  function update(camera, dt) {
    time += dt;
    const cp = camera.position;
    if (!started) { origin.copy(cp); started = true; }
    // the cloud is stored relative to a slowly re-centred origin
    const p = g.attributes.position.array;
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      p[k] += Math.sin(time * 0.9 + seedv[i]) * A.sway * dt + 0.8 * dt;
      p[k + 1] -= A.fall * dt * (0.6 + (seedv[i] % 1) * 0.8);
      p[k + 2] += Math.cos(time * 0.7 + seedv[i] * 1.3) * A.sway * dt;
      // wrap around the camera so there are always some nearby
      let wx = origin.x + p[k] - cp.x, wz = origin.z + p[k + 2] - cp.z, wy = origin.y + p[k + 1] - cp.y;
      if (wx > HALF) p[k] -= BOX; else if (wx < -HALF) p[k] += BOX;
      if (wz > HALF) p[k + 2] -= BOX; else if (wz < -HALF) p[k + 2] += BOX;
      if (wy < -4) p[k + 1] += 16; else if (wy > 12) p[k + 1] -= 16;
    }
    g.attributes.position.needsUpdate = true;
    points.position.copy(origin);
  }
  return { points, update, dispose() { g.dispose(); mat.dispose(); tex.dispose(); } };
}
