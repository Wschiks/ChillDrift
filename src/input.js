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
  const state = { steer: 0, active: false, wheelAngle: 0, update, setMode,
    mode: 'easy', pedals: { gas: 0, brake: 0, handbrake: 0 } };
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

  // ── Mode 2 pedals (bottom right): brake, gas, and the handbrake above them ──
  const touch = { gas: 0, brake: 0, handbrake: 0 };
  const pedalBox = document.createElement('div');
  pedalBox.style.cssText = 'position:fixed;right:max(14px,env(safe-area-inset-right));z-index:5;display:none;' +
    'touch-action:none;user-select:none;-webkit-user-select:none';
  const mkPedal = (name, label, css) => {
    const p = document.createElement('div');
    p.setAttribute('aria-label', label);
    p.innerHTML = `<span>${label}</span>`;
    p.style.cssText = 'position:absolute;display:flex;align-items:flex-end;justify-content:center;box-sizing:border-box;' +
      'font:600 11px/1 -apple-system,system-ui,sans-serif;letter-spacing:.06em;color:rgba(255,255,255,.9);padding-bottom:9px;' +
      'background:rgba(20,20,24,.32);border:2px solid rgba(255,255,255,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);' +
      'transition:transform .06s,background .06s;' + css;
    const held = new Set();
    const set = () => {
      touch[name] = held.size ? 1 : 0;
      p.style.background = held.size ? 'rgba(255,255,255,.38)' : 'rgba(20,20,24,.32)';
      p.style.transform = held.size ? 'scale(.94)' : '';
    };
    p.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); held.add(e.pointerId); try { p.setPointerCapture(e.pointerId); } catch { /* */ } set(); });
    const up = (e) => { held.delete(e.pointerId); set(); };
    p.addEventListener('pointerup', up); p.addEventListener('pointercancel', up); p.addEventListener('lostpointercapture', up);
    p.release = () => { held.clear(); set(); };
    pedalBox.appendChild(p);
    return p;
  };
  const gasEl = mkPedal('gas', 'GAS', 'border-radius:14px;');
  const brakeEl = mkPedal('brake', 'BRAKE', 'border-radius:14px;');
  const handEl = mkPedal('handbrake', 'HANDBRAKE', 'border-radius:50%;align-items:center;padding:0;font-size:9px;');
  document.body.appendChild(pedalBox);

  function layout() {
    const size = Math.round(Math.min(150, Math.max(96, Math.min(innerWidth, innerHeight) * 0.24)));
    wheel.style.width = wheel.style.height = size + 'px';
    wheel.style.bottom = Math.round(size * 0.25) + 'px';
    if (state.mode === 'drive') {
      // two thumbs: wheel bottom-left, pedals bottom-right
      wheel.style.left = `max(${Math.round(size * 0.25)}px, env(safe-area-inset-left))`;
      wheel.style.marginLeft = '0px';
      const u = Math.round(size * 0.5);            // pedal unit
      const gap = Math.round(u * 0.14);
      pedalBox.style.display = 'block';
      pedalBox.style.bottom = Math.round(size * 0.2) + 'px';
      pedalBox.style.width = (u * 2 + gap) + 'px';
      pedalBox.style.height = Math.round(u * 1.6 + gap + u * 1.05) + 'px';
      Object.assign(gasEl.style, { right: '0px', bottom: '0px', width: u + 'px', height: Math.round(u * 1.6) + 'px' });
      Object.assign(brakeEl.style, { right: (u + gap) + 'px', bottom: '0px', width: u + 'px', height: Math.round(u * 1.15) + 'px' });
      const hb = Math.round(u * 1.05);
      Object.assign(handEl.style, { right: Math.round(u + gap - hb * 0.15) + 'px', bottom: Math.round(u * 1.15 + gap * 1.5) + 'px', width: hb + 'px', height: hb + 'px' });
    } else {
      wheel.style.left = '50%';
      wheel.style.marginLeft = -size / 2 + 'px';
      pedalBox.style.display = 'none';
    }
  }
  function setMode(mode) {
    state.mode = mode;
    for (const p of [gasEl, brakeEl, handEl]) p.release();
    layout();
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
  const release = () => {
    pointerId = null; state.active = false; wheel.style.opacity = '.75';
    for (const p of [gasEl, brakeEl, handEl]) p.release();
    keys.clear();
  };

  // Keyboard (handy on a computer): arrows / WASD steer, up / G = gas, down / B = brake, space / H = handbrake.
  const keys = new Set();
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', ' ', 'g', 'b', 'h'].includes(k)) { keys.add(k); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });

  // Called every frame: wheel rolls back when released, and is drawn.
  function update(dt) {
    const kl = keys.has('arrowleft') || keys.has('a'), kr = keys.has('arrowright') || keys.has('d');
    const lock = TUNING.wheelLock;
    if (!state.active && (kl || kr)) {
      state.wheelAngle = Math.max(-lock, Math.min(lock, state.wheelAngle + (kr ? 1 : -1) * lock * 3 * dt));
    } else if (!state.active) {
      // roll back at a steady speed (like the Hyper Drift clone's wheel)
      const step = TUNING.wheelReturn * dt;
      state.wheelAngle = Math.abs(state.wheelAngle) <= step ? 0 : state.wheelAngle - Math.sign(state.wheelAngle) * step;
    }
    state.steer = state.wheelAngle / TUNING.wheelLock;
    const pd = state.pedals;
    pd.gas = Math.max(touch.gas, keys.has('arrowup') || keys.has('w') || keys.has('g') ? 1 : 0);
    pd.brake = Math.max(touch.brake, keys.has('arrowdown') || keys.has('s') || keys.has('b') ? 1 : 0);
    pd.handbrake = Math.max(touch.handbrake, keys.has(' ') || keys.has('h') ? 1 : 0);
    wheel.style.transform = `rotate(${state.wheelAngle}deg)`;
  }

  // Stop the phone from scrolling / zooming / showing menus while steering.
  element.addEventListener('contextmenu', (e) => e.preventDefault());
  element.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  element.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  return state;
}
