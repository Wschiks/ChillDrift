// Smooth third-person follow camera.
// It swings behind the car using a blend of where the car POINTS and where it is GOING,
// so during a drift you keep looking down the road instead of sideways.

import * as THREE from 'three';
import { TUNING } from './tuning.js';

export function createFollowCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 1200);
  let yaw = 0;            // smoothed camera direction (same convention as car heading)
  let initialized = false;
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();

  function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }

  // Port of CamFollow.cs from satas20/HyperDrift (MIT): the camera keeps a FIXED
  // offset (0, 15, -20) from the car in world space and never rotates; it just
  // glides after the car with Lerp(position, target + offset, deltaTime * 3).
  // Camera angle and lens from the clone's scene: tilted 30° down, 60° field of view.
  function updateClone(interp, dt) {
    const tx = interp.x, ty = 15, tz = interp.z - 20;
    if (!initialized) { pos.set(tx, ty, tz); initialized = true; }
    const k = Math.min(1, dt * 3);
    pos.x += (tx - pos.x) * k; pos.y += (ty - pos.y) * k; pos.z += (tz - pos.z) * k;
    camera.position.copy(pos);
    // look along +Z, pitched 30° down (same as the clone's camera rotation)
    look.set(pos.x, pos.y - Math.tan(30 * Math.PI / 180), pos.z + 1);
    camera.lookAt(look);
    const portrait = camera.aspect < 1 ? Math.min(1.45, 1 / Math.sqrt(camera.aspect)) : 1;
    const fov = 60 * portrait;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  function update(state, interp, dt) {
    const T = TUNING;
    if (T.camera === 'clone') return updateClone(interp, dt);
    // Direction the car is travelling (falls back to its nose at low speed).
    const travel = state.speed > 2 ? Math.atan2(state.vx, state.vz) : interp.heading;
    const blend = T.cameraTravelBlend * THREE.MathUtils.smoothstep(state.speed, 2, 8);
    const targetYaw = interp.heading + angleDiff(travel, interp.heading) * blend;

    if (!initialized) { yaw = targetYaw; }
    yaw += angleDiff(targetYaw, yaw) * (1 - Math.exp(-T.cameraFollow * dt));

    const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
    const speedT = THREE.MathUtils.clamp(state.speed / 30, 0, 1);
    const dist = T.cameraDistance * (1 + 0.08 * speedT);

    const tx = interp.x - dirX * dist;
    const tz = interp.z - dirZ * dist;
    const ty = T.cameraHeight;
    if (!initialized) { pos.set(tx, ty, tz); initialized = true; }
    // Position follows a little softly; most smoothing already comes from the yaw.
    const kp = 1 - Math.exp(-12 * dt);
    pos.x += (tx - pos.x) * kp;
    pos.y += (ty - pos.y) * kp;
    pos.z += (tz - pos.z) * kp;
    camera.position.copy(pos);

    look.set(interp.x + dirX * T.cameraLookAhead, 0.9, interp.z + dirZ * T.cameraLookAhead);
    camera.lookAt(look);

    // Very subtle widening at speed for a sense of pace.
    // On a tall (portrait) phone screen, widen the view so the road ahead stays visible.
    const portrait = camera.aspect < 1 ? Math.min(1.45, 1 / Math.sqrt(camera.aspect)) : 1;
    const fov = (52 + 4 * speedT) * portrait;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  return { camera, update };
}
