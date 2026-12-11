// Developer tools, only shown when the address ends with ?tune
//   • sliders for every value in tuning.js, live while driving
//   • a small readout (speed, drift angle, fps, world pieces)
//   • "Copy values" so you can paste your favourite settings back to Claude

import GUI from 'lil-gui';
import { TUNING, DEFAULT_TUNING } from './tuning.js';

const RANGES = {
  cruiseSpeed: [5, 45, 0.5], acceleration: [0.1, 5, 0.05], slideDrag: [0, 2, 0.01], turnRate: [30, 250, 1],
  steerResponse: [1, 30, 0.5], yawResponse: [0.5, 20, 0.1], traction: [0.2, 8, 0.05], driftTraction: [0.1, 4, 0.05], driftStart: [2, 30, 0.5], driftEnd: [0, 20, 0.5], driftHold: [0, 80, 1], driftKick: [0, 15, 0.1], driftCarve: [0, 120, 1], selfAlign: [0, 6, 0.05], maxDriftAngle: [10, 90, 1],
  edgeSoft: [0.2, 4, 0.05], edgeGrip: [0, 20, 0.1], roadHelp: [0, 3, 0.01],
  railSpeed: [5, 50, 0.5], bendSlow: [0, 0.6, 0.01], sideSpeed: [1, 25, 0.1], sideResponse: [0.5, 20, 0.1], centerPull: [0, 5, 0.05],
  sideLimit: [0.5, 6, 0.1], driftAngle: [0, 70, 1], bendDrift: [0, 1.5, 0.01], maxBodyAngle: [5, 80, 1],
  swingSpeed: [1, 20, 0.1], swingSettle: [0.2, 1.5, 0.01],
  wheelLock: [45, 720, 5], wheelReturn: [30, 1000, 10],
  cameraDistance: [3, 30, 0.1], cameraHeight: [1, 25, 0.1], cameraLookAhead: [0, 20, 0.5],
  cameraFollow: [0, 15, 0.05], cameraTravelBlend: [0, 1, 0.01],
};

const GROUPS = {
  'Free drift': ['cruiseSpeed', 'acceleration', 'slideDrag', 'turnRate', 'steerResponse', 'yawResponse', 'traction', 'driftTraction', 'driftStart', 'driftEnd', 'driftHold', 'driftKick', 'driftCarve', 'selfAlign', 'maxDriftAngle', 'edgeSoft', 'edgeGrip', 'roadHelp'],
  'Rails (old)': ['railSpeed', 'bendSlow', 'sideSpeed', 'sideResponse', 'centerPull', 'sideLimit', 'driftAngle', 'bendDrift', 'maxBodyAngle', 'swingSpeed', 'swingSettle'],
  'Steering wheel': ['wheelLock', 'wheelReturn'],
  Camera: ['cameraDistance', 'cameraHeight', 'cameraLookAhead', 'cameraFollow', 'cameraTravelBlend'],
};

export function createDevtools(onReset) {
  if (!new URLSearchParams(location.search).has('tune')) return null;

  const gui = new GUI({ title: 'Tuning' });
  gui.domElement.style.setProperty('--width', '300px');
  gui.domElement.style.top = '56px';
  gui.add(TUNING, 'handling', ['free', 'rails']).name('handling');
  for (const [name, keys] of Object.entries(GROUPS)) {
    const f = gui.addFolder(name);
    for (const k of keys) f.add(TUNING, k, ...RANGES[k]);
    if (name !== 'Free drift') f.close();
  }
  gui.add({
    copy: () => {
      const txt = JSON.stringify(TUNING, null, 2);
      navigator.clipboard?.writeText(txt).then(() => alert('Tuning values copied.'), () => prompt('Copy these:', txt));
    },
  }, 'copy').name('Copy values');
  gui.add({ reset: () => { Object.assign(TUNING, DEFAULT_TUNING); gui.controllersRecursive().forEach(c => c.updateDisplay()); } }, 'reset').name('Reset values');
  gui.add({ respawn: onReset }, 'respawn').name('Back to the start');

  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;left:8px;top:8px;font:12px/1.4 ui-monospace,monospace;color:#fff;' +
    'background:rgba(0,0,0,.45);padding:6px 8px;border-radius:6px;pointer-events:none;white-space:pre;z-index:5';
  document.body.appendChild(hud);

  let fps = 60;
  return {
    update(state, input, dt, world) {
      fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
      const p = world?.pieces || {};
      hud.textContent =
        `speed   ${(state.speed * 3.6).toFixed(0)} km/h\n` +
        `angle   ${(Math.abs(state.slipAngle) * 57.3).toFixed(0)}°\n` +
        `drift   ${(state.drift * 100).toFixed(0)}%\n` +
        `input   ${input.steer.toFixed(2)}\n` +
        `road    ${(state.roadDist / 1000).toFixed(2)} km\n` +
        `tiles   ${p.tiles} chunks ${p.chunks} queue ${p.queued}\n` +
        `fps     ${fps.toFixed(0)}`;
    },
  };
}
