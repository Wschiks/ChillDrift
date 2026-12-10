// Plain test area: big flat grid, one looping test road, two cone circles, an edge ring.
// Purely for testing the car. The road is painted on: grip is the same everywhere.

import * as THREE from 'three';
import { CAR } from './vehicle.js';
import { createRoadCurve, ROAD_HALF_WIDTH } from './roadPath.js';

export function createWorld(scene, renderer) {
  const sky = new THREE.Color(0xbcd3e6);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 120, 520);

  scene.add(new THREE.HemisphereLight(0xdfefff, 0x5a6a55, 1.3));
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -20; sc.right = 20; sc.top = 20; sc.bottom = -20; sc.near = 1; sc.far = 120;
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  // Ground with a 10 m grid so speed and direction are easy to read.
  const groundTex = makeGridTexture(renderer);
  groundTex.repeat.set(120, 120);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1200, 1200),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const road = buildRoad(scene);
  buildConeCircle(scene, 90, -110, 30, 28);
  buildConeCircle(scene, -60, 40, 20, 20);
  buildEdgeRing(scene, CAR.worldRadius + 2);

  // Keep the sun's shadow box centred on the car.
  function follow(x, z) {
    sun.position.set(x + 30, 60, z + 20);
    sun.target.position.set(x, 0, z);
  }

  return { start: road.start, follow };
}

function makeGridTexture(renderer) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8f9a86';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#87927e';
  g.fillRect(0, 0, 128, 128);
  g.fillRect(128, 128, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

function buildRoad(scene) {
  const curve = createRoadCurve();
  const N = 1400;
  const samples = curve.getSpacedPoints(N);
  const length = curve.getLength();

  const ribbon = (halfWidth, offset, y, color) => {
    const pos = [];
    const idx = [];
    for (let i = 0; i <= N; i++) {
      const p = samples[i % N];
      const q = samples[(i + 1) % N];
      const tx = q.x - p.x, tz = q.z - p.z;
      const l = Math.hypot(tx, tz) || 1;
      const nx = -tz / l, nz = tx / l;
      pos.push(p.x + nx * (offset - halfWidth), y, p.z + nz * (offset - halfWidth));
      pos.push(p.x + nx * (offset + halfWidth), y, p.z + nz * (offset + halfWidth));
      if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }));
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  ribbon(ROAD_HALF_WIDTH, 0, 0.02, 0x4a4d52);            // asphalt
  ribbon(0.12, ROAD_HALF_WIDTH - 0.5, 0.03, 0xf2f2ee);   // white edge lines
  ribbon(0.12, -(ROAD_HALF_WIDTH - 0.5), 0.03, 0xf2f2ee);

  // Dashed yellow centre line.
  const dashGeo = new THREE.PlaneGeometry(0.2, 3);
  dashGeo.rotateX(-Math.PI / 2);
  const dashCount = Math.floor(length / 7);
  const dashes = new THREE.InstancedMesh(dashGeo, new THREE.MeshStandardMaterial({ color: 0xe8b923, roughness: 0.8 }), dashCount);
  const m = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < dashCount; i++) {
    const u = i / dashCount;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    quat.setFromAxisAngle(up, Math.atan2(t.x, t.z));
    m.compose(new THREE.Vector3(p.x, 0.035, p.z), quat, new THREE.Vector3(1, 1, 1));
    dashes.setMatrixAt(i, m);
  }
  dashes.receiveShadow = true;
  scene.add(dashes);

  // Start on the road, in the right-hand lane, pointing along it.
  const p0 = curve.getPointAt(0.0);
  const t0 = curve.getTangentAt(0.0);
  const rightX = -t0.z, rightZ = t0.x; // matches the car's "right" convention
  const start = {
    x: p0.x + rightX * 0, // on the centre line (the car follows the road from there)
    z: p0.z + rightZ * 0,
    heading: Math.atan2(t0.x, t0.z),
  };
  return { start };
}

function buildConeCircle(scene, cx, cz, radius, count) {
  const geo = new THREE.ConeGeometry(0.22, 0.6, 10);
  geo.translate(0, 0.3, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xf07a2a, roughness: 0.6 }), count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    m.makeTranslation(cx + Math.cos(a) * radius, 0, cz + Math.sin(a) * radius);
    mesh.setMatrixAt(i, m);
  }
  mesh.castShadow = true;
  scene.add(mesh);
}

function buildEdgeRing(scene, radius) {
  const count = Math.floor((Math.PI * 2 * radius) / 6);
  const geo = new THREE.BoxGeometry(0.4, 1.0, 2.5);
  geo.translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.7 }), count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const red = new THREE.Color(0xc8312c), white = new THREE.Color(0xf2f2f2);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    q.setFromAxisAngle(up, -a);
    m.compose(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius), q, new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, i % 2 ? red : white);
  }
  scene.add(mesh);
}
