// One-finger steering. Touch and mouse use the exact same code path
// (browser "pointer" events), so both feed the vehicle identically.
//
// Interaction model — "drag from where you touch":
//   • Put a finger (or press the mouse) down anywhere. That spot is "straight ahead".
//   • Slide right to steer right, left to steer left. Further = more steering.
//   • Full steering is reached at TUNING.dragRange × screen width (min. 500 px wide).
//   • Lift the finger and the wheels ease back to straight.
//   • If you slide past full lock, the "straight" spot follows your finger, so
//     sliding back the other way responds immediately (no dead travel).
// Small movements are softened by a gentle curve, so tiny wobbles don't jerk the car.

import { TUNING } from './tuning.js';

export function createInput(element) {
  const state = { steer: 0, active: false };
  let pointerId = null;
  let anchorX = 0;

  // Based on screen width, but never too short on a narrow portrait phone.
  const rangePx = () => TUNING.dragRange * Math.max(window.innerWidth, 500);

  function update(x) {
    const range = rangePx();
    let dx = x - anchorX;
    if (dx > range) { anchorX = x - range; dx = range; }
    if (dx < -range) { anchorX = x + range; dx = -range; }
    const raw = dx / range;                       // -1..1
    const dead = 0.03;
    const mag = Math.max(0, (Math.abs(raw) - dead) / (1 - dead));
    state.steer = Math.sign(raw) * Math.pow(mag, 1.15);
  }

  element.addEventListener('pointerdown', (e) => {
    if (pointerId !== null) return;               // only the first finger steers
    pointerId = e.pointerId;
    anchorX = e.clientX;
    state.active = true;
    state.steer = 0;
    try { element.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capturable pointer */ }
    e.preventDefault();
  });

  element.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointerId) return;
    update(e.clientX);
    e.preventDefault();
  });

  const end = (e) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    state.active = false;
    state.steer = 0;
  };
  element.addEventListener('pointerup', end);
  element.addEventListener('pointercancel', end);
  element.addEventListener('lostpointercapture', end);

  // Stop the phone from scrolling / zooming / showing menus while steering.
  element.addEventListener('contextmenu', (e) => e.preventDefault());
  element.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  element.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  return state;
}
