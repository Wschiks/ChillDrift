import * as THREE from 'three';
import { createVehicle, stepVehicle, PHYSICS_DT } from './vehicle.js';
import { createInput } from './input.js';
import { createCarVisual } from './carVisual.js';
import { createFollowCamera } from './followCamera.js';
import { createWorld } from './world.js';
import { createDevtools } from './devtools.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const world = createWorld(scene, renderer);
const car = createCarVisual();
scene.add(car.root);
const follow = createFollowCamera(window.innerWidth / window.innerHeight);
const input = createInput(renderer.domElement);

const state = createVehicle();
function respawn() {
  Object.assign(state, createVehicle(), { x: world.start.x, z: world.start.z, heading: world.start.heading });
  prev.x = state.x; prev.z = state.z; prev.heading = state.heading;
}
const prev = { x: 0, z: 0, heading: 0 };
respawn();

const dev = createDevtools(respawn);
window.__chilldrift = { state, input }; // handy for debugging in the browser console

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  follow.camera.aspect = window.innerWidth / window.innerHeight;
  follow.camera.updateProjectionMatrix();
});

// Fixed-step physics (120 per second) with interpolated drawing,
// so the car behaves the same at 30, 60 or 120 fps.
let last = performance.now();
let acc = 0;
const interp = { x: 0, z: 0, heading: 0 };

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1); // cap: tab switches don't explode physics
  last = now;
  input.update(dt);
  acc += dt;
  while (acc >= PHYSICS_DT) {
    prev.x = state.x; prev.z = state.z; prev.heading = state.heading;
    stepVehicle(state, input.steer, PHYSICS_DT);
    acc -= PHYSICS_DT;
  }
  const a = acc / PHYSICS_DT;
  interp.x = prev.x + (state.x - prev.x) * a;
  interp.z = prev.z + (state.z - prev.z) * a;
  interp.heading = prev.heading + (state.heading - prev.heading) * a;

  car.update(state, a, interp, dt);
  follow.update(state, interp, dt);
  world.follow(interp.x, interp.z);
  dev?.update(state, input, dt);

  renderer.render(scene, follow.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
