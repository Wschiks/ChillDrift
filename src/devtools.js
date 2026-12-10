// Developer tools, only shown when the address ends with ?tune
//   • sliders for every value in tuning.js, live while driving
//   • a small readout (speed, drift angle, fps)
//   • "Copy values" so you can paste your favourite settings back to Claude

import GUI from 'lil-gui';
import { TUNING, DEFAULT_TUNING } from './tuning.js';

const RANGES = {
  cruiseSpeed: [8, 40, 0.5], acceleration: [1, 12, 0.1],
  steeringAngle: [10, 45, 0.5], highSpeedSteering: [0.2, 1, 0.01], steerResponse: [1, 20, 0.1],
  centerSpeed: [1, 20, 0.1], dragRange: [0.08, 0.5, 0.01],
  frontGrip: [0.5, 2, 0.01], rearGrip: [0.5, 2, 0.01],
  driftSteerThreshold: [0, 0.95, 0.01], driftMinSpeed: [0, 30, 0.5], driftGrip: [0.2, 1.5, 0.01],
  driftResponse: [0.3, 10, 0.1], driftRecovery: [0.3, 10, 0.1], countersteerAssist: [0, 1.5, 0.01],
  maxDriftAngle: [15, 70, 1],
  cameraDistance: [3, 15, 0.1], cameraHeight: [1, 8, 0.1], cameraLookAhead: [0, 20, 0.5],
  cameraFollow: [0.5, 15, 0.1], cameraTravelBlend: [0, 1, 0.01],
};

const GROUPS = {
  Speed: ['cruiseSpeed', 'acceleration'],
  Steering: ['steeringAngle', 'highSpeedSteering', 'steerResponse', 'centerSpeed', 'dragRange'],
  Grip: ['frontGrip', 'rearGrip'],
  Drift: ['driftSteerThreshold', 'driftMinSpeed', 'driftGrip', 'driftResponse', 'driftRecovery', 'countersteerAssist', 'maxDriftAngle'],
  Camera: ['cameraDistance', 'cameraHeight', 'cameraLookAhead', 'cameraFollow', 'cameraTravelBlend'],
};

export function createDevtools(onReset) {
  if (!new URLSearchParams(location.search).has('tune')) return null;

  const gui = new GUI({ title: 'Tuning' });
  gui.domElement.style.setProperty('--width', '300px');
  for (const [name, keys] of Object.entries(GROUPS)) {
    const f = gui.addFolder(name);
    for (const k of keys) f.add(TUNING, k, ...RANGES[k]);
    if (name !== 'Drift') f.close();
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
