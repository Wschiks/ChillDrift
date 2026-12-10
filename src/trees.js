// Low-poly tree shapes, built once and then copied (merged) into each piece of
// terrain, so a whole forest costs only one draw call per terrain tile.
//
// Each template is a list of triangles with a "part" per vertex:
//   0 = trunk, 1 = foliage (gets the theme's colour), 2 = white bark (birch)

import * as THREE from 'three';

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

function collect(parts) {
  // parts: [{ geo, part, x, y, z, sx, sy, sz }]
  const pos = [], nrm = [], prt = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), nm = new THREE.Matrix3();
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    m.compose(new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0), q.setFromEuler(new THREE.Euler(p.rx || 0, p.ry || 0, p.rz || 0)),
      new THREE.Vector3(p.sx || 1, p.sy || 1, p.sz || 1));
    g.applyMatrix4(m);
    g.computeVertexNormals();
    nm.getNormalMatrix(m);
    const a = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < a.length; i += 3) {
      pos.push(a[i], a[i + 1], a[i + 2]);
      nrm.push(n[i], n[i + 1], n[i + 2]);
      prt.push(p.part);
    }
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), part: new Uint8Array(prt), count: prt.length };
}

const ico = () => new THREE.IcosahedronGeometry(1, 0);
const trunk = (r, h) => { const g = new THREE.CylinderGeometry(r * 0.7, r, h, 5, 1, true); g.translate(0, h / 2, 0); return g; };
const cone = (r, h) => { const g = new THREE.ConeGeometry(r, h, 7, 1, true); g.translate(0, h / 2, 0); return g; };

function makeKind(kind, rand) {
  switch (kind) {
    case 'pine': return collect([
      { geo: trunk(0.2, 1.6), part: 0 },
      { geo: cone(1.7, 2.6), part: 1, y: 1.1 },
      { geo: cone(1.3, 2.3), part: 1, y: 2.4, ry: 0.4 },
      { geo: cone(0.85, 2.0), part: 1, y: 3.6, ry: 0.9 },
    ]);
    case 'blossom': {
      const parts = [{ geo: trunk(0.22, 2.4), part: 0 }];
      const n = 3 + Math.floor(rand() * 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand();
        const r = 0.6 + rand() * 0.6;
        const s = 1.1 + rand() * 0.6;
        parts.push({ geo: ico(), part: 1, x: Math.cos(a) * r, y: 2.7 + rand() * 0.9, z: Math.sin(a) * r, sx: s * 1.1, sy: s * 0.8, sz: s, ry: rand() * 3 });
      }
      return collect(parts);
    }
    case 'round': return collect([
      { geo: trunk(0.22, 2.0), part: 0 },
      { geo: ico(), part: 1, y: 2.6, sx: 1.7, sy: 1.5, sz: 1.7, ry: rand() * 3 },
      { geo: ico(), part: 1, x: 0.5, y: 3.6, z: 0.2, sx: 1.1, sy: 1.0, sz: 1.1, ry: rand() * 3 },
    ]);
    case 'autumn': {
      const parts = [{ geo: trunk(0.24, 3.4), part: 0 }];
      parts.push({ geo: ico(), part: 1, y: 3.6, sx: 1.9, sy: 1.6, sz: 1.9, ry: rand() * 3 });
      parts.push({ geo: ico(), part: 1, x: (rand() - 0.5) * 1.4, y: 4.9 + rand() * 0.6, z: (rand() - 0.5) * 1.4, sx: 1.3, sy: 1.2, sz: 1.3, ry: rand() * 3 });
      return collect(parts);
    }
    case 'birch': return collect([
      { geo: trunk(0.14, 4.2), part: 2 },
      { geo: ico(), part: 1, y: 4.2, sx: 1.0, sy: 1.6, sz: 1.0, ry: rand() * 3 },
      { geo: ico(), part: 1, y: 5.4, sx: 0.8, sy: 1.1, sz: 0.8, ry: rand() * 3 },
    ]);
  }
  return makeKind('round', rand);
}

// 3 shape variants of every kind, so neighbouring trees don't look identical.
const CACHE = new Map();
export function treeTemplate(kind, variant) {
  const k = kind + variant;
  if (!CACHE.has(k)) CACHE.set(k, makeKind(kind, rngFrom(variant * 977 + kind.length * 131)));
  return CACHE.get(k);
}

export const TRUNK_COLOR = new THREE.Color(0x4a3426);
export const BIRCH_COLOR = new THREE.Color(0xe8e4da);
