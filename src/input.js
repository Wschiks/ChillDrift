// One-finger steering with an on-screen steering wheel (like Hyper Drift's control).
// Touch and mouse use the exact same code path (browser "pointer" events).
//
// How it works:
//   • A wheel sits at the bottom centre of the screen.
//   • Put a finger down anywhere and move it around the wheel: the wheel turns
//     with your finger (like grabbing a real wheel). A sideways swipe above the
//     wheel also turns it, so you don't have to aim.
//   • The wheel's angle is the steering: TUNING.wheelLock degrees = full steering.
//   • Let go and the wheel rolls back to straight at TUNING.wheelReturn degrees per second.
// Because a big finger movement makes a small steering change, steering is smooth
// and precise instead of twitchy.

import { TUNING } from './tuning.js';

export function createInput(element) {
  const state = { steer: 0, active: false, wheelAngle: 0, update };
  let pointerId = null;
  let lastAngle = 0;

  // ── the visible wheel ──
  const wheel = document.createElement('div');
  wheel.innerHTML = `
    <svg viewBox="-50 -50 100 100" width="100%" height="100%">
      <circle r="44" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="7"/>
      <circle r="9" fill="rgba(255,255,255,.85)"/>
      <path d="M-41 4 L-9 2 M41 4 L9 2 M0 9 L0 41" stroke="rgba(255,255,255,.85)" stroke-width="6" stroke-linecap="round"/>
      <rect x="-3" y="-50" width="6" height="10" rx="2" fill="#e8b923"/>
    </svg>`;
  wheel.style.cssText = 'position:fixed;left:50%;pointer-events:none;z-index:4;' +
    'filter:drop-shadow(0 2px 6px rgba(0,0,0,.35));opacity:.75;transition:opacity .2s';
  document.body.appendChild(wheel);

  function layout() {
    const size = Math.round(Math.min(150, Math.max(96, Math.min(innerWidth, innerHeight) * 0.24)));
    wheel.style.width = wheel.style.height = size + 'px';
    wheel.style.marginLeft = -size / 2 + 'px';
    wheel.style.bottom = Math.round(size * 0.25) + 'px';
  }
  layout();
  addEventListener('resize', layout);

  function centre() {
    const r = wheel.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  // Angle of the finger around the wheel centre, in degrees (clockwise = positive = right).
  function fingerAngle(x, y) {
    const c = centre();
    return Math.atan2(x - c.x, -(y - c.y)) * 180 / Math.PI;
  }
  function farEnough(x, y) {
    const c = centre();
    return Math.hypot(x - c.x, y - c.y) > 8; // the clone uses no dead zone; tiny one avoids jumps at the hub
  }

  element.addEventListener('pointerdown', (e) => {
    if (pointerId !== null) return;               // only the first finger steers
    pointerId = e.pointerId;
    lastAngle = fingerAngle(e.clientX, e.clientY);
    state.active = true;
    wheel.style.opacity = '1';
    try { element.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    e.preventDefault();
  });

  element.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointerId) return;
    if (!farEnough(e.clientX, e.clientY)) return; // too close to the hub: angle is unreliable
    const a = fingerAngle(e.clientX, e.clientY);
    let d = a - lastAngle;
    if (d > 180) d -= 360; else if (d < -180) d += 360;
    lastAngle = a;
    const lock = TUNING.wheelLock;
    state.wheelAngle = Math.max(-lock, Math.min(lock, state.wheelAngle + d));
    e.preventDefault();
  });

  const end = (e) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    state.active = false;
    wheel.style.opacity = '.75';
  };
  element.addEventListener('pointerup', end);
  element.addEventListener('pointercancel', end);
  element.addEventListener('lostpointercapture', end);
  // app switched away mid-steer (call, notification): let go of the wheel
  const release = () => { pointerId = null; state.active = false; wheel.style.opacity = '.75'; };
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });

  // Called every frame: wheel rolls back when released, and is drawn.
  function update(dt) {
    if (!state.active) {
      // roll back at a steady speed (like the Hyper Drift clone's wheel)
      const step = TUNING.wheelReturn * dt;
      state.wheelAngle = Math.abs(state.wheelAngle) <= step ? 0 : state.wheelAngle - Math.sign(state.wheelAngle) * step;
    }
    state.steer = state.wheelAngle / TUNING.wheelLock;
    wheel.style.transform = `rotate(${state.wheelAngle}deg)`;
  }

  // Stop the phone from scrolling / zooming / showing menus while steering.
  element.addEventListener('contextmenu', (e) => e.preventDefault());
  element.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  element.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  return state;
}
