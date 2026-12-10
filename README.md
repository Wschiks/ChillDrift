# ChillDrift — Step 1: driving feel prototype

A small web prototype (Three.js) to tune how driving and drifting feel. Nothing else yet.

## Run it

In Terminal, inside this folder:

```bash
npm install      # only the first time
npm run dev
```

- **On the Mac:** open http://localhost:5173
- **On your phone:** same Wi-Fi as the Mac, open the "Network" address the command prints
  (looks like `http://192.168.x.x:5173`). Landscape works best.
- **Tuning sliders:** add `?tune` to the address, e.g. http://localhost:5173/?tune

Stop the server with `Ctrl + C`.

## Controls (same on mouse and touch)

- The car drives forward by itself and settles at cruising speed.
- **Press / put your finger down anywhere**, then **slide left or right** to steer.
  Where you first touched is "straight".
- **Small slide** = normal grippy turn. **Big slide** (past roughly half) at speed = the rear lets go and you drift.
- While drifting, ease the finger back toward the middle or slightly the other way to hold or straighten the slide.
- **Let go** = wheels return to straight and grip comes back gradually.

## Where things are

| File | What it does |
|---|---|
| `src/tuning.js` | **All feel values** (speed, steering, grip, drift, camera), with comments |
| `src/vehicle.js` | The shared arcade drift physics (nose turns, travel direction catches up by "grip"; 120 steps per second) |
| `src/input.js` | One-finger drag steering (mouse and touch share it) |
| `src/followCamera.js` | Smooth chase camera |
| `src/carVisual.js` | Placeholder car; the replaceable model slot for future car skins |
| `src/world.js` | Plain test area: grid, looping test road, cone circles |
| `src/devtools.js` | `?tune` sliders and readout |
| `tools/sim-test.mjs` | `npm run simtest`: headless check for spin-outs / no recovery |

### Car model convention (for future skins)
Metres, real size, car faces **+Z**, Y up. Pivot on the ground, halfway between the axles
(front axle z = +1.25, rear axle z = −1.30, track width 1.55 m, wheel radius 0.32 m).
Swap the `CarModel` group in `src/carVisual.js`; physics does not change.

## Later: App Store
The game is a plain static web build (`npm run build` → `dist/`), which can be wrapped with
Capacitor for iOS/Android later. Not set up yet on purpose.
