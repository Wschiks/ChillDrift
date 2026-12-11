// Developer tools, only shown when the address ends with ?tune
//   • sliders for every value in tuning.js, live while driving
//   • a small readout (speed, drift angle, fps, world pieces)
//   • "Copy values" so you can paste your favourite settings back to Claude

import GUI from 'lil-gui';
import { TUNING, DEFAULT_TUNING } from './tuning.js';

const RANGES = {
  cruiseSpeed: [5, 45, 0.5], acceleration: [0.1, 6, 0.05], driftSlow: [0, 0.8, 0.01], momentum: [0, 1, 0.01], gripLimit: [3, 30, 0.5], driftLimit: [3, 30, 0.5],
  gripLat: [1, 20, 0.1], driftLat: [0.2, 8, 0.05], driftStart: [1, 30, 0.5], holdAngle: [10, 80, 1], angleCurve: [0.3, 1.5, 0.01], swingDamping: [0.2, 1.2, 0.01], angleEase: [0.5, 12, 0.1],
  releaseEase: [0.2, 8, 0.1], assist: [0.5, 15, 0.1], gripTurn: [10, 200, 1], turnRate: [30, 300, 1], yawResponse: [1, 25, 0.1], steerResponse: [1, 30, 0.5],
  maxDriftAngle: [20, 90, 1], edgeSoft: [0.2, 5, 0.05], roadHelp: [0, 12, 0.1], edgeGrip: [0, 20, 0.1], handsOff: [0, 8, 0.1],
  mPower: [40, 400, 5], mMaxAccel: [2, 15, 0.1], mBrake: [2, 15, 0.1], mHandbrake: [0, 12, 0.1], mHandbrakeGrip: [0, 1, 0.01],
  mGrip: [0.5, 2, 0.01], mTyreB: [4, 30, 0.5], mTyreC: [1, 1.9, 0.01], mRearSlide: [0.7, 1.4, 0.01], mSpinGrip: [0.1, 1, 0.01],
  mWeightShift: [0, 1.2, 0.01], mInertia: [0.4, 2, 0.01], mMaxSteer: [15, 60, 1], mSteerFade: [5, 60, 0.5], mCounterAssist: [0, 1.2, 0.01],
  mSpinGuard: [40, 90, 1], mSpinCatch: [0, 20, 0.1], mFlick: [0, 15, 0.1], mYawDamp: [0, 4, 0.05], mDrag: [0.0005, 0.01, 0.0001], mStartSpeed: [0, 30, 0.5], mRoadHelp: [0, 6, 0.1],
  railSpeed: [5, 50, 0.5], bendSlow: [0, 0.6, 0.01], sideSpeed: [1, 25, 0.1], sideResponse: [0.5, 20, 0.1], centerPull: [0, 5, 0.05],
  sideLimit: [0.5, 6, 0.1], driftAngle: [0, 70, 1], bendDrift: [0, 1.5, 0.01], maxBodyAngle: [5, 80, 1],
  swingSpeed: [1, 20, 0.1], swingSettle: [0.2, 1.5, 0.01],
  wheelLock: [45, 720, 5], wheelReturn: [30, 1000, 10],
  cameraDistance: [3, 30, 0.1], cameraHeight: [1, 25, 0.1], cameraLookAhead: [0, 20, 0.5],
  cameraFollow: [0, 15, 0.05], cameraTravelBlend: [0, 1, 0.01], cameraSpeedFov: [0, 30, 0.5], cameraShake: [0, 3, 0.05],
};

const GROUPS = {
  'Free drift': ['cruiseSpeed', 'acceleration', 'driftSlow', 'momentum', 'gripLat', 'driftLat', 'gripLimit', 'driftLimit', 'driftStart', 'holdAngle', 'angleCurve', 'swingDamping', 'angleEase', 'releaseEase', 'assist', 'gripTurn', 'turnRate', 'yawResponse', 'steerResponse', 'maxDriftAngle', 'edgeSoft', 'roadHelp', 'edgeGrip', 'handsOff'],
  'Mode 2 (gas, brake, handbrake)': ['mPower', 'mMaxAccel', 'mBrake', 'mHandbrake', 'mHandbrakeGrip', 'mGrip', 'mTyreB', 'mTyreC', 'mRearSlide', 'mSpinGrip', 'mWeightShift', 'mInertia', 'mMaxSteer', 'mSteerFade', 'mCounterAssist', 'mSpinGuard', 'mSpinCatch', 'mFlick', 'mYawDamp', 'mDrag', 'mStartSpeed', 'mRoadHelp'],
  'Rails (old)': ['railSpeed', 'bendSlow', 'sideSpeed', 'sideResponse', 'centerPull', 'sideLimit', 'driftAngle', 'bendDrift', 'maxBodyAngle', 'swingSpeed', 'swingSettle'],
  'Steering wheel': ['wheelLock', 'wheelReturn'],
  Camera: ['cameraDistance', 'cameraHeight', 'cameraLookAhead', 'cameraFollow', 'cameraTravelBlend', 'cameraSpeedFov', 'cameraShake'],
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
