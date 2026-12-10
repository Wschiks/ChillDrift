// Car visuals only. Nothing here affects how the car drives.
//
// Structure (so a real car model can be dropped in later without touching physics):
//   root        ← placed exactly at the physics position/heading every frame
//   ├─ body     ← gets a little roll/pitch for a sense of weight (visual only)
//   │   └─ model   ← THE REPLACEABLE PART. Placeholder boxes for now.
//   └─ wheels   ← positioned from the shared CAR geometry; front ones steer.
//
// Model convention for future car skins:
//   • units: metres, real-world size (~4.2 m long, ~1.75 m wide)
//   • the car faces +Z, Y is up
//   • pivot (0,0,0) = on the ground, halfway between front and rear axle,
//     centred left/right. Front axle at z = +1.25, rear axle at z = -1.30.

import * as THREE from 'three';
import { CAR } from './vehicle.js';

export function createCarVisual() {
  const root = new THREE.Group();
  root.name = 'CarRoot';

  const body = new THREE.Group();
  body.name = 'CarBody';
  root.add(body);

  const model = buildPlaceholderModel();
  model.name = 'CarModel';
  body.add(model);

  const wheelGeo = new THREE.CylinderGeometry(CAR.wheelRadius, CAR.wheelRadius, 0.24, 20);
  wheelGeo.rotateZ(Math.PI / 2); // axle along X
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd9d9dc, roughness: 0.35, metalness: 0.6 });
  const rimGeo = new THREE.BoxGeometry(0.26, 0.42, 0.08); // a "spoke" so wheel spin is visible

  const wheels = [];
  const half = CAR.trackWidth / 2;
  const spots = [
    { x: +half, z: +CAR.cgToFront, front: true },  // front-left (left is +X)
    { x: -half, z: +CAR.cgToFront, front: true },  // front-right
    { x: +half, z: -CAR.cgToRear, front: false },
    { x: -half, z: -CAR.cgToRear, front: false },
  ];
  for (const p of spots) {
    const pivot = new THREE.Group();               // steers (Y rotation)
    pivot.position.set(p.x, CAR.wheelRadius, p.z);
    const spin = new THREE.Group();                // rolls (X rotation)
    const tyre = new THREE.Mesh(wheelGeo, tyreMat);
    tyre.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    spin.add(tyre, rim);
    pivot.add(spin);
    root.add(pivot);
    wheels.push({ pivot, spin, front: p.front });
  }

  let roll = 0, pitch = 0;

  function update(state, alpha, interp, dt) {
    root.position.set(interp.x, 0, interp.z);
    root.rotation.y = interp.heading;

    // Weight feel: lean out of corners, squat on acceleration. Smoothed so it never snaps.
    const targetRoll = THREE.MathUtils.clamp(-state.latAccel * 0.0065, -0.07, 0.07);
    const targetPitch = THREE.MathUtils.clamp(-state.longAccel * 0.006, -0.04, 0.04);
    const k = 1 - Math.exp(-6 * dt);
    roll += (targetRoll - roll) * k;
    pitch += (targetPitch - pitch) * k;
    body.rotation.set(pitch, 0, roll);

    for (const w of wheels) {
      w.pivot.rotation.y = w.front ? -state.steerAngle : 0;
      w.spin.rotation.x = state.wheelSpin;
    }
  }

  return { root, model, update };
}

function buildPlaceholderModel() {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.45, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.3, metalness: 0.2 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc8312c, emissive: 0x400808, roughness: 0.4 });
  const light = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0x554f30, roughness: 0.3 });

  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // lower body, cabin, glass — long axis along Z, nose at +Z
  add(new THREE.BoxGeometry(1.72, 0.5, 4.2), paint, 0, 0.55, -0.02);
  add(new THREE.BoxGeometry(1.46, 0.42, 2.0), paint, 0, 1.0, -0.35);
  add(new THREE.BoxGeometry(1.48, 0.3, 1.9), dark, 0, 0.98, -0.35);
  // lights make front/back obvious
  add(new THREE.BoxGeometry(0.42, 0.12, 0.05), light, 0.55, 0.62, 2.09);
  add(new THREE.BoxGeometry(0.42, 0.12, 0.05), light, -0.55, 0.62, 2.09);
  add(new THREE.BoxGeometry(0.5, 0.12, 0.05), red, 0.52, 0.66, -2.13);
  add(new THREE.BoxGeometry(0.5, 0.12, 0.05), red, -0.52, 0.66, -2.13);
  return g;
}
