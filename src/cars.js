// Car skins. All of them drive exactly the same (one shared controller in vehicle.js)
// and use the same wheel positions; only the body you see changes.
//
// These are simple placeholder bodies made from side-view outlines, so each car
// has its own silhouette. A real 3D model can replace any of them later: see the
// model convention in carVisual.js.
//
// Outline points are [z, y] in metres: z = along the car (front is +), y = up.

import * as THREE from 'three';

export const CARS = {
  r34: {
    label: 'Skyline GT-R R34', paint: 0x2b5fae, width: 1.78,
    lower: [[-2.3, 0.26], [2.28, 0.26], [2.33, 0.55], [2.2, 0.78], [0.95, 0.88], [-2.22, 0.95], [-2.32, 0.62]],
    cabin: [[0.98, 0.86], [0.08, 1.3], [-1.28, 1.3], [-2.0, 0.93]],
    roof: [[0.14, 1.26], [0.08, 1.33], [-1.28, 1.33], [-1.36, 1.26]],
    wing: { z: -2.1, y: 1.16, w: 1.66 },
    lights: { front: [2.28, 0.64], rear: [-2.31, 0.74], style: 'round4' },
  },
  z350: {
    label: '350Z', paint: 0xd6782c, width: 1.8,
    lower: [[-2.15, 0.27], [2.12, 0.27], [2.18, 0.5], [2.05, 0.72], [0.75, 0.86], [-1.9, 0.98], [-2.17, 0.8]],
    cabin: [[0.85, 0.84], [0.25, 1.12], [-0.25, 1.28], [-0.85, 1.28], [-1.75, 0.98]],
    roof: [[-0.15, 1.25], [-0.25, 1.31], [-0.85, 1.31], [-1.0, 1.25]],
    lights: { front: [2.08, 0.66], rear: [-2.15, 0.86], style: 'tall' }, plate: 0xf3e8b0,
  },
  ae86: {
    label: 'AE86', paint: 0xf1efe8, lowerPaint: 0x1c1c1f, width: 1.66,
    lower: [[-2.1, 0.27], [2.12, 0.27], [2.16, 0.62], [2.08, 0.8], [0.9, 0.86], [-2.05, 0.9], [-2.12, 0.66]],
    cabin: [[0.95, 0.84], [0.15, 1.3], [-1.15, 1.3], [-2.02, 0.9]],
    roof: [[0.2, 1.26], [0.15, 1.33], [-1.15, 1.33], [-1.25, 1.26]],
    stripe: 0.55, // black lower half (the "panda" look)
    lights: { front: [2.14, 0.7], rear: [-2.1, 0.76], style: 'band' },
  },
  mx5: {
    label: 'MX-5', paint: 0xc4262c, width: 1.68,
    lower: [[-1.95, 0.25], [1.95, 0.25], [2.0, 0.5], [1.9, 0.68], [0.5, 0.82], [-1.85, 0.86], [-1.97, 0.62]],
    cabin: [[0.55, 0.8], [0.0, 1.16], [-0.85, 1.16], [-1.35, 0.85]],
    roof: [[0.0, 1.13], [-0.03, 1.2], [-0.85, 1.2], [-1.0, 1.1]],
    roofColor: 0x1b1b1d, // soft top
    lights: { front: [1.96, 0.6], rear: [-1.96, 0.7], style: 'popup' },
  },
  bmw: {
    label: 'BMW', paint: 0xeeeeea, width: 1.74,
    lower: [[-2.2, 0.27], [2.22, 0.27], [2.25, 0.62], [2.18, 0.8], [0.95, 0.86], [-1.45, 0.92], [-2.18, 0.92], [-2.24, 0.62]],
    cabin: [[1.0, 0.85], [0.2, 1.33], [-0.95, 1.33], [-1.5, 0.9]],
    roof: [[0.25, 1.29], [0.2, 1.36], [-0.95, 1.36], [-1.05, 1.29]],
    grille: true,
    lights: { front: [2.21, 0.68], rear: [-2.22, 0.78], style: 'quad' },
  },
};

export const CAR_ORDER = ['ae86', 'r34', 'z350', 'mx5', 'bmw'];

function extrude(points, width, mat) {
  const s = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 1 });
  g.rotateY(-Math.PI / 2);
  g.translate(width / 2, 0, 0);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

export function buildCarModel(id) {
  const c = CARS[id] || CARS.ae86;
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: c.paint, roughness: 0.35, metalness: 0.15 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.15, metalness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.6 });
  const headM = new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0x6a6040, roughness: 0.3 });
  const tailM = new THREE.MeshStandardMaterial({ color: 0xc8241f, emissive: 0x5a0a08, roughness: 0.4 });

  g.add(extrude(c.lower, c.width, paint));
  if (c.stripe) {
    // two-tone: dark lower half, slightly wider so it shows
    const low = c.lower.map(([z, y]) => [z * 1.003, Math.min(y, c.stripe)]);
    g.add(extrude(low, c.width + 0.012, new THREE.MeshStandardMaterial({ color: c.lowerPaint, roughness: 0.4 })));
  }
  g.add(extrude(c.cabin, c.width - 0.24, glass));
  g.add(extrude(c.roof, c.width - 0.2, c.roofColor ? new THREE.MeshStandardMaterial({ color: c.roofColor, roughness: 0.8 }) : paint));

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const hx = c.width / 2 - 0.3;
  const [fz, fy] = c.lights.front, [rz, ry] = c.lights.rear;
  const roundLight = (r, mat, x, y, z) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 14), mat);
    t.rotation.x = Math.PI / 2;
    t.position.set(x, y, z);
    g.add(t);
  };
  const plate = new THREE.MeshStandardMaterial({ color: c.plate || 0xf2f0e6, roughness: 0.5 });
  const st = c.lights.style;
  for (const s of [1, -1]) {
    // headlights
    if (st === 'quad') { roundLight(0.08, headM, s * (hx - 0.02), fy, fz + 0.01); roundLight(0.08, headM, s * (hx - 0.22), fy, fz + 0.01); }
    else if (st === 'popup') box(0.34, 0.12, 0.3, paint, s * hx, fy + 0.18, fz - 0.4).material = dark; // pop-ups (closed, dark seam)
    else box(st === 'round4' ? 0.36 : 0.42, 0.12, 0.06, headM, s * hx, fy, fz);
    if (st === 'popup') box(0.36, 0.06, 0.06, headM, s * hx, fy - 0.05, fz); // small indicator strip
    // tail lights, each car its own look (the view you see most)
    if (st === 'round4') { roundLight(0.075, tailM, s * (hx + 0.05), ry, rz - 0.01); roundLight(0.075, tailM, s * (hx - 0.17), ry, rz - 0.01); }
    else if (st === 'band') box(0.62, 0.16, 0.06, tailM, s * (hx - 0.12), ry, rz);
    else if (st === 'tall') box(0.2, 0.26, 0.06, tailM, s * (hx + 0.08), ry, rz);
    else if (st === 'popup') box(0.34, 0.1, 0.06, tailM, s * hx, ry, rz);
    else box(0.5, 0.14, 0.06, tailM, s * (hx - 0.03), ry, rz);
  }
  if (st === 'band') box(0.5, 0.16, 0.06, dark, 0, ry, rz); // AE86: black panel between the lights
  // number plate
  box(0.52, 0.13, 0.03, plate, 0, c.plateY || ry - 0.2, rz - 0.02);
  if (c.grille) {
    for (const s of [1, -1]) box(0.16, 0.13, 0.05, dark, s * 0.11, fy, fz + 0.02);
  }
  if (c.wing) {
    const { z, y, w } = c.wing;
    box(w, 0.04, 0.32, paint, 0, y, z);
    for (const s of [1, -1]) box(0.06, 0.24, 0.2, dark, s * (w / 2 - 0.28), y - 0.13, z + 0.02);
  }
  // dark sills and bumpers so the car sits on its wheels
  box(c.width - 0.04, 0.12, 0.3, dark, 0, 0.3, c.lower[1][0] - 0.05);
  box(c.width - 0.04, 0.12, 0.3, dark, 0, 0.3, c.lower[0][0] + 0.05);
  return g;
}
