// Smooth third-person chase camera.
// It swings behind the car using a blend of where the car POINTS and where it is GOING,
// so during a drift you keep looking down the road instead of sideways.
// It rides over the hills with the car and never dips into the ground.

import * as THREE from 'three';
import { TUNING } from './tuning.js';

export function createFollowCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 1300);
  let yaw = 0;
  let camY = 0;
  let shakeT = 0;
  let bend = 0; // 0..1, smoothed: how tight the road is turning right now
  let initialized = false;
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();

  function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }

  function reset() { initialized = false; }

  // groundAt(x, z) → ground height there (optional, keeps the camera out of hills)
  function update(state, interp, dt, groundAt) {
    const T = TUNING;
    const travel = state.speed > 2 ? Math.atan2(state.vx, state.vz) : interp.heading;
    const blend = T.cameraTravelBlend * THREE.MathUtils.smoothstep(state.speed, 2, 8);
    const targetYaw = interp.heading + angleDiff(travel, interp.heading) * blend;

    // Hairpin comfort: in tight bends the camera turns along a bit quicker (so the car
    // doesn't slide out of view) and rises a little for a better overview. Eased in and out.
    const wantBend = Math.min(1, Math.abs(state.roadTurn || 0) / 1.1);
    bend += (wantBend - bend) * (1 - Math.exp(-2.5 * dt));
    if (!initialized) yaw = targetYaw;
    yaw += angleDiff(targetYaw, yaw) * (1 - Math.exp(-T.cameraFollow * (1 + 0.9 * bend) * dt));

    const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
    const speedT = THREE.MathUtils.clamp(state.speed / 24, 0, 1);
    const dist = T.cameraDistance * (1 + 0.08 * bend);

    const tx = interp.x - dirX * dist;
    const tz = interp.z - dirZ * dist;
    // height: follow the car over hills, a little softly, but never below the ground
    let wantY = interp.y + T.cameraHeight + bend * 1.0 + Math.max(0, -Math.tan(state.pitch) * dist) * 0.6;
    if (!initialized) camY = wantY;
    camY += (wantY - camY) * (1 - Math.exp(-6 * dt));
    let ty = camY;
    if (groundAt) {
      ty = Math.max(ty, groundAt(tx, tz) + 1.3);
      // keep a clear view of the car: if a bank or hill is between the camera and the car,
      // rise above it (checked at a few points along the line of sight)
      for (const f of [0.3, 0.55, 0.8]) {
        const gx = tx + (interp.x - tx) * f, gz = tz + (interp.z - tz) * f;
        const need = groundAt(gx, gz) + 0.6;                       // ground must stay below the sight line
        const lineY = ty + (interp.y + 0.8 - ty) * f;
        if (lineY < need) ty += (need - lineY) / (1 - f);
      }
    }
    if (!initialized) { pos.set(tx, ty, tz); initialized = true; }
    const kp = 1 - Math.exp(-12 * dt);
    pos.x += (tx - pos.x) * kp;
    pos.y += (ty - pos.y) * kp;
    pos.z += (tz - pos.z) * kp;
    camera.position.copy(pos);
    // a soft rumble while the tyres slide (felt more than seen)
    const rumble = (T.cameraShake ?? 0) * (state.drift || 0) * speedT;
    if (rumble > 0) {
      shakeT += dt;
      camera.position.y += (Math.sin(shakeT * 37) * 0.6 + Math.sin(shakeT * 23.3) * 0.4) * 0.025 * rumble;
      camera.position.x += Math.sin(shakeT * 29.1) * 0.018 * rumble;
    }

    look.set(interp.x + dirX * T.cameraLookAhead, interp.y + 0.9 + Math.tan(state.pitch) * T.cameraLookAhead * 0.7, interp.z + dirZ * T.cameraLookAhead);
    camera.lookAt(look);

    // A little wider at speed; on a tall (portrait) phone screen, wider so the road ahead stays visible.
    const portrait = camera.aspect < 1 ? Math.min(1.45, 1 / Math.sqrt(camera.aspect)) : 1;
    const fov = (58 + (T.cameraSpeedFov ?? 6) * speedT * speedT) * portrait;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  return { camera, update, reset };
}
