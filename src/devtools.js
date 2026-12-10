// Developer tools, only shown when the address ends with ?tune
//   • sliders for every value in tuning.js, live while driving
//   • a small readout (speed, drift angle, fps)
//   • "Copy values" so you can paste your favourite settings back to Claude

import GUI from 'lil-gui';
import { TUNING, DEFAULT_TUNING } from './tuning.js';

const RANGES = {
  railSpeed: [5, 50, 0.5], sideSpeed: [1, 25, 0.1], sideResponse: [0.5, 20, 0.1], centerPull: [0, 5, 0.05],
  sideLimit: [0.5, 6, 0.1], driftAngle: [0, 70, 1], bendDrift: [0, 1.5, 0.01], maxBodyAngle: [5, 80, 1],
  swingSpeed: [1, 20, 0.1], swingSettle: [0.2, 1.5, 0.01], cruiseSpeed: [8, 40, 0.5], acceleration: [1, 15, 0.1], slideDrag: [0, 10, 0.1],
  turnRate: [30, 200, 1], turnWeight: [0.5, 20, 0.1], steerResponse: [1, 25, 0.1],
  centerSpeed: [0.5, 20, 0.1], wheelLock: [45, 720, 5], wheelReturn: [30, 1000, 10],
  traction: [0.2, 8, 0.05], maxDriftAngle: [0, 120, 1], driftEase: [0.2, 1.5, 0.01], driftSwing: [0.5, 10, 0.1], driftMinSpeed: [0, 30, 0.5],
  cameraDistance: [3, 30, 0.1], cameraHeight: [1, 25, 0.1], cameraLookAhead: [0, 20, 0.5],
  cameraFollow: [0, 15, 0.05], cameraTravelBlend: [0, 1, 0.01],
};

const GROUPS = {
  'Arcade drift (rails)': ['railSpeed', 'sideSpeed', 'sideResponse', 'centerPull', 'sideLimit', 'driftAngle', 'bendDrift', 'maxBodyAngle', 'swingSpeed', 'swingSettle'],
  Speed: ['railSpeed', 'cruiseSpeed', 'acceleration', 'slideDrag'],
  Steering: ['turnRate', 'turnWeight', 'steerResponse', 'centerSpeed', 'wheelLock', 'wheelReturn'],
  Drift: ['traction', 'maxDriftAngle', 'driftEase', 'driftSwing', 'driftMinSpeed'],
  Camera: ['cameraDistance', 'cameraHeight', 'cameraLookAhead', 'cameraFollow', 'cameraTravelBlend'],
};

export function createDevtools(onReset) {
  if (!new URLSearchParams(location.search).has('tune')) return null;

  const gui = new GUI({ title: 'Tuning' });
  gui.domElement.style.setProperty('--width', '300px');
  gui.add(TUNING, 'handling', ['rails', 'clone', 'hyperdrift', 'smooth']).name('handling');
  gui.add(TUNING, 'camera', ['clone', 'follow']).name('camera');
  for (const [name, keys] of Object.entries(GROUPS)) {
    const f = gui.addFolder(name);
    for (const k of keys) f.add(TUNING, k, ...RANGES[k]);
    if (!name.startsWith('Arcade')) f.close();
  }
  gui.add({
    copy: () => {
      const txt = JSON.stringify(TUNING, null, 2);
      navigator.clipboard?.writeText(txt).then(() => alert('Tuning values copied.'), () => prompt('Copy these:', txt));
    },
  }, 'copy').name('Copy values');
  gui.add({ reset: () => { Object.assign(TUNING, DEFAULT_TUNING); gui.controllersRecursive().forEach(c => c.updateDisplay()); } }, 'reset').name('Reset values');
  gui.add({ respawn: onReset }, 'respawn').name('Put car back at start');

  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;left:8px;top:8px;font:12px/1.4 ui-monospace,monospace;color:#fff;' +
    'background:rgba(0,0,0,.45);padding:6px 8px;border-radius:6px;pointer-events:none;white-space:pre;z-index:5';
  document.body.appendChild(hud);

  let fps = 60;
  return {
    update(state, input, dt) {
      fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
      hud.textContent =
        `speed   ${(state.speed * 3.6).toFixed(0)} km/h\n` +
        `angle   ${(Math.abs(state.slipAngle) * 57.3).toFixed(0)}°\n` +
        `drift   ${(state.drift * 100).toFixed(0)}%\n` +
        `input   ${input.steer.toFixed(2)}\n` +
        `fps     ${fps.toFixed(0)}`;
    },
  };
}
