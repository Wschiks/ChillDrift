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
  for (let i = 0; i < 96; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0xe9e6e0, transparent: true, depthWrite: false, opacity: 0 }));
    m.visible = false;
    scene.add(m);
    puffs.push({ m, age: 99, life: 1, vx: 0, vy: 0, vz: 0 });
  }
  let nextPuff = 0, puffTimer = 0;
  const tmp = new THREE.Vector3();

  // ── skid marks: dark rubber lines the rear tyres leave while sliding ──
  const SKID_SEGS = 900;                       // per tyre: older marks are reused
  const skidPos = new Float32Array(SKID_SEGS * 2 * 6 * 3);
  const skidAlpha = new Float32Array(SKID_SEGS * 2 * 6);
  const skidGeo = new THREE.BufferGeometry();
  skidGeo.setAttribute('position', new THREE.BufferAttribute(skidPos, 3).setUsage(THREE.DynamicDrawUsage));
  skidGeo.setAttribute('alpha', new THREE.BufferAttribute(skidAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  const skidMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.07, 0.07, 0.08, vA * 0.42); }',
  });
  const skidMesh = new THREE.Mesh(skidGeo, skidMat);
  skidMesh.frustumCulled = false;
  scene.add(skidMesh);
  const skidLast = [null, null];
  let skidNext = 0, dirtyLo = Infinity, dirtyHi = -1;
  const sp0 = new THREE.Vector3(), sideV = new THREE.Vector3();
  function addSkid(tyre, x, y, z, a) {
    const last = skidLast[tyre];
    if (!last || a <= 0.02) { skidLast[tyre] = a > 0.02 ? { x, y, z, a } : null; return; }
    const dx = x - last.x, dz = z - last.z, len = Math.hypot(dx, dz);
    if (len < 0.35) return;
    if (len > 3) { skidLast[tyre] = { x, y, z, a }; return; } // jumped (respawn): don't join
    const nx = -dz / len * 0.11, nz = dx / len * 0.11;          // half tyre width
    const i = skidNext; skidNext = (skidNext + 1) % (SKID_SEGS * 2);
    const P = [last.x + nx, last.y, last.z + nz, last.x - nx, last.y, last.z - nz, x - nx, y, z - nz,
      last.x + nx, last.y, last.z + nz, x - nx, y, z - nz, x + nx, y, z + nz];
    skidPos.set(P, i * 18);
    skidAlpha.set([last.a, last.a, a, last.a, a, a], i * 6);
    dirtyLo = Math.min(dirtyLo, i); dirtyHi = Math.max(dirtyHi, i);
    skidLast[tyre] = { x, y, z, a };
  }
  function clearSkids() {
    skidPos.fill(0); skidAlpha.fill(0); skidLast[0] = skidLast[1] = null;
    for (const at of [skidGeo.attributes.position, skidGeo.attributes.alpha]) { at.clearUpdateRanges(); at.needsUpdate = true; }
  }

  let roll = 0, rollVel = 0, bodyPitch = 0, pitchVel = 0, lastSpeed = 0;
  let pitch = 0;

  function update(state, interp, dt) {
    root.position.set(interp.x, interp.y, interp.z);
    root.rotation.y = interp.heading;
    // nose follows the road's slope (smoothed a touch)
    pitch += (-state.pitch - pitch) * (1 - Math.exp(-10 * dt));
    root.rotation.x = pitch;

    // weight: the body leans out of the drift on its springs and rocks across when you
    // flick to the other side, then settles; it squats a touch when the car picks up speed
    // and dips its nose when a slide scrubs speed off.
    const h = Math.min(dt, 1 / 30);
    const targetRoll = THREE.MathUtils.clamp(-state.latAccel * 0.0065, -0.075, 0.075);
    rollVel += (110 * (targetRoll - roll) - 2 * 0.42 * 10.5 * rollVel) * h;
    roll += rollVel * h;
    const accel = h > 0 ? (state.speed - lastSpeed) / Math.max(dt, 1e-4) : 0;
    lastSpeed = state.speed;
    const targetPitch = THREE.MathUtils.clamp(accel * 0.006, -0.03, 0.03);
    pitchVel += (90 * (targetPitch - bodyPitch) - 2 * 0.5 * 9.5 * pitchVel) * h;
    bodyPitch += pitchVel * h;
    body.rotation.set(bodyPitch, 0, roll);

    for (const w of wheels) {
      w.pivot.rotation.y = w.front ? -state.steerAngle : 0;
      w.spin.rotation.x = state.wheelSpin;
    }

    // skid marks from both rear tyres
    {
      const a = Math.max(0, Math.min(1, (state.drift - 0.25) / 0.5));
      root.updateMatrix();
      for (const side of [0, 1]) {
        sp0.set((side ? -1 : 1) * half, 0.03, -CAR.cgToRear);
        sp0.applyMatrix4(root.matrix);
        addSkid(side, sp0.x, sp0.y, sp0.z, a);
      }
      if (dirtyHi >= 0) {
        // upload only the new bits of skid mark (cheap on phones)
        const pa = skidGeo.attributes.position, aa = skidGeo.attributes.alpha;
        pa.clearUpdateRanges(); aa.clearUpdateRanges();
        pa.addUpdateRange(dirtyLo * 18, (dirtyHi - dirtyLo + 1) * 18);
        aa.addUpdateRange(dirtyLo * 6, (dirtyHi - dirtyLo + 1) * 6);
        pa.needsUpdate = aa.needsUpdate = true;
        dirtyLo = Infinity; dirtyHi = -1;
      }
    }
    void sideV;

    // smoke
    puffTimer += dt;
    const amount = Math.max(0, (state.drift - 0.3) / 0.7);
    if (amount > 0 && puffTimer > 0.03 / amount) {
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
        p.peak = 0.24 + 0.34 * amount;
        p.m.visible = true;
      }
    }
    for (const p of puffs) {
      if (p.age >= p.life) { if (p.m.visible) p.m.visible = false; continue; }
      p.age += dt;
      const t = p.age / p.life;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      p.vx *= 1 - 1.5 * dt; p.vz *= 1 - 1.5 * dt;
      const s = 0.7 + t * 3.4;
      p.m.scale.set(s, s, s);
      p.m.material.opacity = p.peak * Math.sin(Math.min(1, t * 3) * Math.PI / 2) * (1 - t);
    }
  }

  function setSmokeColor(hex) { for (const p of puffs) p.m.material.color.setHex(hex); }

  return { root, update, setSkin, setSmokeColor, clearSkids };
}
