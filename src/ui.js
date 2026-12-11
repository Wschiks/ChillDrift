// Minimal on-screen controls: three small round buttons in the top-right corner
// (place, car, sound), a short name label when something changes, a soft fade
// when switching places, and a one-time hint on how to steer.

const ICONS = {
  place: '<svg viewBox="0 0 24 24"><path d="M2 19 9 8l4 6 3-4 6 9z" fill="currentColor"/><circle cx="17" cy="6" r="2.2" fill="currentColor"/></svg>',
  car: '<svg viewBox="0 0 24 24"><path d="M4 15l1.6-4.6A2 2 0 0 1 7.5 9h9a2 2 0 0 1 1.9 1.4L20 15v3h-2.2a2 2 0 0 1-3.6 0H9.8a2 2 0 0 1-3.6 0H4z" fill="currentColor"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
  mode: '<svg viewBox="0 0 24 24"><rect x="4" y="9" width="6" height="11" rx="1.5" fill="currentColor"/><rect x="13" y="5" width="7" height="15" rx="1.5" fill="currentColor"/></svg>',
  easy: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M4.5 12.5 10 12M19.5 12.5 14 12M12 14v6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
};

export function createUI({ onPlace, onCar, onSound, muted, mode = 'easy', onMode }) {
  const style = document.createElement('style');
  style.textContent = `
    .cd-bar{position:fixed;top:max(10px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));display:flex;gap:8px;z-index:10}
    .cd-btn{width:38px;height:38px;border-radius:50%;border:0;padding:9px;background:rgba(20,20,24,.28);color:rgba(255,255,255,.9);
      backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;opacity:.7;transition:opacity .2s,transform .15s}
    .cd-btn:hover{opacity:1}.cd-btn:active{transform:scale(.92)}
    .cd-btn svg{width:100%;height:100%;display:block}
    .cd-label{position:fixed;top:max(58px,calc(env(safe-area-inset-top) + 48px));right:max(12px,env(safe-area-inset-right));z-index:10;
      font:500 13px/1.2 -apple-system,system-ui,sans-serif;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.45);opacity:0;transition:opacity .4s;pointer-events:none}
    .cd-vignette{position:fixed;inset:0;pointer-events:none;z-index:3;background:radial-gradient(ellipse at 50% 45%,rgba(0,0,0,0) 55%,rgba(20,10,0,.28) 100%)}
    .cd-fade{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .35s;z-index:20}
    .cd-hint{position:fixed;left:50%;bottom:calc(max(96px,24vmin) + 36px);transform:translateX(-50%);z-index:6;pointer-events:none;
      font:500 14px/1.3 -apple-system,system-ui,sans-serif;color:#fff;text-shadow:0 1px 5px rgba(0,0,0,.5);text-align:center;transition:opacity .8s;white-space:nowrap}
  `;
  document.head.appendChild(style);

  const vig = document.createElement('div');
  vig.className = 'cd-vignette';
  document.body.appendChild(vig);

  const bar = document.createElement('div');
  bar.className = 'cd-bar';
  const mk = (title, icon, fn) => {
    const b = document.createElement('button');
    b.className = 'cd-btn'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = icon;
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    bar.appendChild(b);
    return b;
  };
  // shows the mode you'd switch TO: pedals = try Mode 2, wheel = back to Mode 1
  const modeBtn = mk('Driving mode', mode === 'easy' ? ICONS.mode : ICONS.easy, onMode);
  mk('Change place', ICONS.place, onPlace);
  mk('Change car', ICONS.car, onCar);
  const soundBtn = mk('Sound on/off', muted ? ICONS.mute : ICONS.sound, () => {
    const m = onSound();
    soundBtn.innerHTML = m ? ICONS.mute : ICONS.sound;
    label(m ? 'Sound off' : 'Sound on');
  });
  document.body.appendChild(bar);

  const lab = document.createElement('div');
  lab.className = 'cd-label';
  document.body.appendChild(lab);
  let labTimer = 0;
  function label(text) {
    lab.textContent = text;
    lab.style.opacity = '1';
    clearTimeout(labTimer);
    labTimer = setTimeout(() => { lab.style.opacity = '0'; }, 1800);
  }

  const fadeEl = document.createElement('div');
  fadeEl.className = 'cd-fade';
  document.body.appendChild(fadeEl);
  // fade to black, run fn (e.g. build the new place), fade back in
  let fading = false;
  function fade(fn) {
    if (fading) return; // ignore quick double taps
    fading = true;
    fadeEl.style.opacity = '1';
    setTimeout(() => {
      fn();
      requestAnimationFrame(() => requestAnimationFrame(() => { fadeEl.style.opacity = '0'; fading = false; }));
    }, 380);
  }

  const hint = document.createElement('div');
  hint.className = 'cd-hint';
  const HINTS = { easy: 'Hold anywhere and turn the wheel', drive: 'Left thumb: wheel · Right thumb: gas, brake, handbrake' };
  hint.textContent = HINTS[mode];
  if (localStorage.getItem('chilldrift.hinted') === '1') hint.style.display = 'none';
  document.body.appendChild(hint);
  function steered() {
    if (hint.style.display === 'none' || hint.style.opacity === '0') return;
    hint.style.opacity = '0';
    localStorage.setItem('chilldrift.hinted', '1');
  }

  function setMode(m) {
    modeBtn.innerHTML = m === 'easy' ? ICONS.mode : ICONS.easy;
    hint.textContent = HINTS[m];
    hint.style.display = ''; hint.style.opacity = '1';   // show the controls once for the new mode
  }

  return { label, fade, steered, setMode };
}
