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
- A **steering wheel** sits at the bottom of the screen. Put your finger down anywhere and
  move it around the wheel (or just swipe sideways above it): the wheel turns with your finger.
- Where you steer is where the car goes; the car slides into a drift on its own as it turns.
  More steering = tighter turn and bigger drift angle.
- **Let go** = the wheel slowly rolls back to straight and the car straightens out.

## Where things are

| File | What it does |
|---|---|
| `src/tuning.js` | **All feel values** (speed, steering, grip, drift, camera), with comments |
| `src/cloneCar.js` | 1:1 port of the MIT HyperDrift clone's car controller (default handling) |
| `src/vehicle.js` | The shared drift physics: steering bends the path, the body swings into a drift (120 steps per second) |
| `src/input.js` | On-screen steering wheel (mouse and touch share it) |
| `src/followCamera.js` | Smooth chase camera |
| `src/carVisual.js` | Placeholder car; the replaceable model slot for future car skins |
| `src/world.js` | Plain test area: grid, looping test road, cone circles |
| `src/devtools.js` | `?tune` sliders and readout |
| `tools/sim-test.mjs` | `npm run simtest`: headless check for spin-outs / no recovery |
| `tools/road-test.mjs` | `npm run roadtest`: scripted calm drivers lap the test road; checks they drift AND stay on it |

### Car model convention (for future skins)
Metres, real size, car faces **+Z**, Y up. Pivot on the ground, halfway between the axles
(front axle z = +1.25, rear axle z = −1.30, track width 1.55 m, wheel radius 0.32 m).
Swap the `CarModel` group in `src/carVisual.js`; physics does not change.

## Later: App Store
The game is a plain static web build (`npm run build` → `dist/`), which can be wrapped with
Capacitor for iOS/Android later. Not set up yet on purpose.

## Credits
Car controller, steering wheel numbers and camera ported from [satas20/HyperDrift](https://github.com/satas20/HyperDrift), MIT License, see `LICENSES/HyperDrift-MIT.txt`.
