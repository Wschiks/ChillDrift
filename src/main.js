import * as THREE from 'three';
import { createVehicle, stepVehicle, PHYSICS_DT } from './vehicle.js';
import { createInput } from './input.js';
import { TUNING } from './tuning.js';
import { createCarVisual } from './carVisual.js';
import { createFollowCamera } from './followCamera.js';
import { createWorld } from './world.js';
import { createDevtools } from './devtools.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { THEMES, THEME_ORDER } from './themes.js';
import { CARS, CAR_ORDER } from './cars.js';

const params = new URLSearchParams(location.search);
const pick = (v, list, fallback) => (list.includes(v) ? v : fallback);
let themeName = pick(params.get('place') || localStorage.getItem('chilldrift.place'), THEME_ORDER, 'touge');
// Mode 1 'easy' = assisted drifting, the car drives itself; Mode 2 'drive' = gas, brake, handbrake.
let mode = pick(params.get('mode') || localStorage.getItem('chilldrift.mode'), ['easy', 'drive'], 'easy');
let carId = pick(params.get('car') || localStorage.getItem('chilldrift.car'), CAR_ORDER, 'ae86');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
// Sharp but not wasteful on phones with very dense screens.
const MAX_PR = Math.min(window.devicePixelRatio, 1.75);
let pixelRatio = MAX_PR;
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// Everything in the world lives in "stage". The game works in real world coordinates,
// but when drawing, the stage is shifted so the car stays near (0,0,0). That keeps the
// graphics card's numbers precise however far you drive (no shimmer after hours).
const stage = new THREE.Group();
scene.add(stage);
const origin = new THREE.Vector3();
const follow = createFollowCamera(window.innerWidth / window.innerHeight);
const input = createInput(renderer.domElement);
input.setMode(mode);
const pedalsNow = () => (mode === 'drive' ? input.pedals : null);
const audio = createAudio();
const car = createCarVisual(stage);
car.setSkin(carId);
stage.add(car.root);

let world = null;
const state = createVehicle();
const prev = { x: 0, y: 0, z: 0, heading: 0 };
const interp = { x: 0, y: 0, z: 0, heading: 0 };
const groundAt = (x, z) => world.ground(x, z).h;

function loadPlace(name) {
  if (world) world.dispose();
  themeName = name;
  localStorage.setItem('chilldrift.place', name);
  world = createWorld(scene, name, stage);
  renderer.toneMappingExposure = world.theme.exposure;
  audio.birds = world.theme.birds;
  car.setSmokeColor(world.theme.smoke);
  respawn();
}

function respawn() {
  Object.assign(state, createVehicle(), { roadDist: 40 }); // a bit in, so there's road behind the camera
  stepVehicle(state, 0, 0.0001, world.stream, TUNING, pedalsNow()); // place the car on the road
  state.speed = 0;
  Object.assign(prev, { x: state.x, y: state.y, z: state.z, heading: state.heading });
  Object.assign(interp, prev);
  follow.reset();
  car.clearSkids();
  follow.update(state, interp, 1 / 60, groundAt);
  world.prime(state.roadDist, follow.camera);
  world.followCar(state.x, state.y, state.z);
}

loadPlace(themeName);

const ui = createUI({
  muted: audio.muted,
  onPlace: () => {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(themeName) + 1) % THEME_ORDER.length];
    ui.fade(() => { loadPlace(next); ui.label(THEMES[next].label); });
  },
  onCar: () => {
    carId = CAR_ORDER[(CAR_ORDER.indexOf(carId) + 1) % CAR_ORDER.length];
    localStorage.setItem('chilldrift.car', carId);
    car.setSkin(carId);
    ui.label(CARS[carId].label);
  },
  onSound: () => { audio.start(); audio.setMuted(!audio.muted); return audio.muted; },
  mode,
  onMode: () => {
    mode = mode === 'easy' ? 'drive' : 'easy';
    localStorage.setItem('chilldrift.mode', mode);
    ui.fade(() => { input.setMode(mode); respawn(); ui.label(MODE_LABEL[mode]); ui.setMode(mode); });
  },
});
ui.label(THEMES[themeName].label);
const MODE_LABEL = { easy: 'Mode 1 — easy drift', drive: 'Mode 2 — gas, brake, handbrake' };

// Sound may only start after a touch.
renderer.domElement.addEventListener('pointerdown', () => { audio.start(); ui.steered(); });
// iPhones sometimes only allow sound to start when a touch ends.
renderer.domElement.addEventListener('touchend', () => audio.start());

const dev = createDevtools(() => respawn());
window.__chilldrift = { state, input, audio, origin, stage, get world() { return world; }, renderer, scene, camera: follow.camera };

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  follow.camera.aspect = window.innerWidth / window.innerHeight;
  follow.camera.updateProjectionMatrix();
});

// Pause sound when the app is in the background; physics pauses by itself.
document.addEventListener('visibilitychange', () => {
  audio.pause(document.hidden);
  last = performance.now();
  qTime = 0; qFrames = 0; // don't judge quality on the frames around a tab switch
});

// Automatic quality: if the phone can't keep a smooth frame rate, draw at a slightly
// lower resolution (the game stays sharp enough); raise it again when there's room.
let qTime = 0, qFrames = 0, qGood = 0;
function adaptQuality(dt) {
  qTime += dt; qFrames++;
  if (qTime < 2) return;
  const fps = qFrames / qTime;
  qTime = 0; qFrames = 0;
  if (fps < 45 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); qGood = 0; }
  else if (fps > 57 && pixelRatio < MAX_PR) { if (++qGood >= 5) { pixelRatio = Math.min(MAX_PR, pixelRatio + 0.25); renderer.setPixelRatio(pixelRatio); qGood = 0; } }
  else qGood = 0;
}

// Fixed-step physics with interpolated drawing,
// so the car behaves the same at 30, 60 or 120 fps.
let last = performance.now();
let acc = 0;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1); // cap: tab switches don't explode physics
  last = now;
  input.update(dt);
  acc += dt;
  while (acc >= PHYSICS_DT) {
    prev.x = state.x; prev.y = state.y; prev.z = state.z; prev.heading = state.heading;
    stepVehicle(state, input.steer, PHYSICS_DT, world.stream, TUNING, pedalsNow());
    acc -= PHYSICS_DT;
  }
  // safety net: if the car ever ends up somewhere impossible (off the road, or broken
  // numbers), put it back on the road right where it was, rolling
  if (!Number.isFinite(state.x + state.z + state.heading + state.vx + state.vz) || Math.abs(state.offset) > world.stream.halfWidth + 1) {
    const d = Number.isFinite(state.roadDist) ? state.roadDist : 40;
    Object.assign(state, createVehicle(), { roadDist: d });
    stepVehicle(state, 0, 0.0001, world.stream, TUNING, pedalsNow());
    Object.assign(prev, { x: state.x, y: state.y, z: state.z, heading: state.heading });
    follow.reset();
  }
  const a = acc / PHYSICS_DT;
  interp.x = prev.x + (state.x - prev.x) * a;
  interp.y = prev.y + (state.y - prev.y) * a;
  interp.z = prev.z + (state.z - prev.z) * a;
  interp.heading = prev.heading + (state.heading - prev.heading) * a;

  car.update(state, interp, dt);
  follow.update(state, interp, dt, groundAt);
  world.update(state.roadDist, follow.camera, dt);
  world.followCar(interp.x, interp.y, interp.z);
  audio.update(state, dt);
  dev?.update(state, input, dt, world);

  // move the drawing origin along in 500 m steps (invisible: everything shifts together)
  if (Math.abs(interp.x - origin.x) > 500 || Math.abs(interp.z - origin.z) > 500 || Math.abs(interp.y - origin.y) > 500) {
    origin.set(Math.round(interp.x), Math.round(interp.y), Math.round(interp.z));
    stage.position.copy(origin).negate();
    stage.updateMatrixWorld(true);
  }
  const cam = follow.camera;
  cam.position.sub(origin);
  renderer.render(scene, cam);
  cam.position.add(origin);
  adaptQuality(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
