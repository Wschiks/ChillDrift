// Car visuals only. Nothing here affects how the car drives.
//
//   root        ← placed at the physics position / heading / road slope every frame
//   ├─ body     ← a little roll for a sense of weight (visual only)
//   │   └─ model   ← THE REPLACEABLE PART (the car skin, see cars.js)
//   └─ wheels   ← shared wheel layout for every skin; front ones steer
//
// Model convention for future real car models:
//   • metres, real-world size (~4.2 m long, ~1.75 m wide)
//   • the car faces +Z, Y is up
//   • pivot (0,0,0) = on the ground, halfway between the axles, centred left/right.
//     Front axle at z = +1.25, rear axle at z = -1.30, wheels 1.55 m apart.

import * as THREE from 'three';
import { CAR } from './vehicle.js';
import { buildCarModel } from './cars.js';

export function createCarVisual(scene) {
  const root = new THREE.Group();
  root.name = 'CarRoot';
  root.rotation.order = 'YXZ'; // turn (heading) first, then tilt with the road slope

  const body = new THREE.Group();
  root.add(body);
  let model = null;

  const wheelGeo = new THREE.CylinderGeometry(CAR.wheelRadius, CAR.wheelRadius, 0.24, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcfd0d4, roughness: 0.35, metalness: 0.6 });
  const rimGeo = new THREE.BoxGeometry(0.26, 0.42, 0.08);

  const wheels = [];
  const half = CAR.trackWidth / 2;
  for (const p of [
    { x: +half, z: +CAR.cgToFront, front: true }, { x: -half, z: +CAR.cgToFront, front: true },
    { x: +half, z: -CAR.cgToRear, front: false }, { x: -half, z: -CAR.cgToRear, front: false },
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(p.x, CAR.wheelRadius, p.z);
    const spin = new THREE.Group();
    const tyre = new THREE.Mesh(wheelGeo, tyreMat);
    tyre.castShadow = true;
    spin.add(tyre, new THREE.Mesh(rimGeo, rimMat));
    pivot.add(spin);
    root.add(pivot);
    wheels.push({ pivot, spin, front: p.front });
  }

  function setSkin(id) {
    if (model) {
      body.remove(model);
      model.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    model = buildCarModel(id);
    body.add(model);
  }

  // ── tyre smoke: soft puffs from the rear wheels while drifting ──
  const smokeTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const puffs = [];
  for (let i = 0; i < 48; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0xe9e6e0, transparent: true, depthWrite: false, opacity: 0 }));
    m.visible = false;
    scene.add(m);
    puffs.push({ m, age: 99, life: 1, vx: 0, vy: 0, vz: 0 });
  }
  let nextPuff = 0, puffTimer = 0;
  const tmp = new THREE.Vector3();

  let roll = 0;
  let pitch = 0;

  function update(state, interp, dt) {
    root.position.set(interp.x, interp.y, interp.z);
    root.rotation.y = interp.heading;
    // nose follows the road's slope (smoothed a touch)
    pitch += (-state.pitch - pitch) * (1 - Math.exp(-10 * dt));
    root.rotation.x = pitch;

    // weight: lean out of corners, smoothed so it never snaps
    const targetRoll = THREE.MathUtils.clamp(-state.latAccel * 0.004, -0.035, 0.035);
    roll += (targetRoll - roll) * (1 - Math.exp(-6 * dt));
    body.rotation.set(0, 0, roll);

    for (const w of wheels) {
      w.pivot.rotation.y = w.front ? -state.steerAngle : 0;
      w.spin.rotation.x = state.wheelSpin;
    }

    // smoke
    puffTimer += dt;
    const amount = Math.max(0, (state.drift - 0.35) / 0.65);
    if (amount > 0 && puffTimer > 0.045 / amount) {
      puffTimer = 0;
      root.updateMatrix();
      for (const side of [1, -1]) {
        const p = puffs[nextPuff];
        nextPuff = (nextPuff + 1) % puffs.length;
        tmp.set(side * half, 0.25, -CAR.cgToRear - 0.1);
        tmp.applyMatrix4(root.matrix); // root sits directly in the stage: this gives world coordinates
        p.m.position.copy(tmp);
        p.age = 0; p.life = 1.1 + Math.random() * 0.6;
        p.vx = state.vx * 0.15 + (Math.random() - 0.5); p.vz = state.vz * 0.15 + (Math.random() - 0.5); p.vy = 0.5 + Math.random() * 0.4;
        p.peak = 0.12 + 0.18 * amount;
        p.m.visible = true;
      }
    }
    for (const p of puffs) {
      if (p.age >= p.life) { if (p.m.visible) p.m.visible = false; continue; }
      p.age += dt;
      const t = p.age / p.life;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      p.vx *= 1 - 1.5 * dt; p.vz *= 1 - 1.5 * dt;
      const s = 0.6 + t * 2.6;
      p.m.scale.set(s, s, s);
      p.m.material.opacity = p.peak * Math.sin(Math.min(1, t * 3) * Math.PI / 2) * (1 - t);
    }
  }

  function setSmokeColor(hex) { for (const p of puffs) p.m.material.color.setHex(hex); }

  return { root, update, setSkin, setSmokeColor };
}
