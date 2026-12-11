# ChillDrift

A relaxed one-finger drifting game for the phone (Three.js web game). No scores, no
missions, no menus: you drift down an endless road through calm places.

## Run it

In Terminal, inside this folder:

```bash
npm install      # only the first time
npm run dev
```

- **On the Mac:** open http://localhost:5173
- **On your phone:** same Wi-Fi as the Mac, open the "Network" address the command prints
  (looks like `http://192.168.x.x:5173`). Portrait and landscape both work.
- **Tuning sliders:** add `?tune` to the address, e.g. http://localhost:5173/?tune
- **Jump straight to a place / car / mode:** `?place=touge|autumn|hills`, `?car=ae86|r34|z350|mx5|bmw`, `?mode=easy|drive`

Stop the server with `Ctrl + C`.

## How to play

There are two driving modes; the first button at the top right switches between them
(your choice is remembered).

### Mode 2 — you drive (gas, brake, handbrake)

Two thumbs: the **wheel** sits bottom-left, **GAS**, **BRAKE** and the round **HANDBRAKE**
bottom-right. On a computer: arrow keys / WASD steer, up / G = gas, down / B = brake, space / H = handbrake.

- It's a rear-wheel-drive car with real (simplified) drift physics: tyres grip and then
  slide, weight moves forward when you brake and back when you accelerate.
- **Start a drift:** turn in and floor the gas (the rear tyres spin and the tail steps out),
  or tap the handbrake as you turn in, or brake hard and turn (the light tail swings out).
- **Hold it:** stay on the gas and steer; more gas = more angle, less gas = it straightens.
- **Switch sides:** flick the wheel the other way; the tail swings across.
- Helpers keep it friendly: the front wheels countersteer by themselves, the car is caught
  before it spins round, and the road edges are soft.

### Mode 1 — easy drift

- The car drives itself at a comfortable speed (automatic throttle). **You only steer**: put a
  finger down **anywhere** and turn it around the **steering wheel** at the bottom.
- **The wheel is how much drift you want.** Turn left and the tail swings out into a left
  drift; turn further for more angle (up to about 55°). Hold it and the car holds the drift,
  carving a wide sideways arc. Turn right and the tail swings across into a right drift.
  Let go and the car comes out of the slide, grips, and calmly finds its way along the road.
- The game does the hard part for you: the front wheels countersteer by themselves, the car
  won't spin out, and if you're heading off the road it nudges you back. The road edges are
  soft, so you can't crash.
- Top-right buttons: **mountain** = next place, **car** = next car, **speaker** = sound on/off.
  Your choices are remembered.

## Tuning the feel

Mode 2 has its own sliders (all starting with `m`, in the 'Mode 2' folder), e.g. `mPower`
(more = easier power slides), `mHandbrakeGrip`, `mCounterAssist`, `mFlick`, `mSpinGuard`.


Every driving and camera value lives in **`src/tuning.js`**, each with a plain comment.

1. Open the game with `?tune` at the end of the address (for example http://localhost:5173/?tune).
2. Drag the sliders while you drive; changes apply immediately.
3. Happy? Press **Copy values** and paste them into `src/tuning.js` (or send them to Claude).
   **Reset values** goes back to what's in the file, **Back to the start** puts the car back.

The values that matter most (free drift, the default):

| Value | What it does |
|---|---|
| `cruiseSpeed` | the speed the automatic throttle keeps (m/s, 20 ≈ 72 km/h) |
| `holdAngle` | **how sideways** the car drifts at full steering (degrees) |
| `angleCurve` | lower = a small turn of the wheel already gives a big angle |
| `angleEase` | how quickly the car swings into a drift and across from left to right |
| `swingDamping` | 1 = the tail stops dead; lower = it carries past a touch and settles (weight) |
| `releaseEase` | how gently it comes out of a drift when you let go |
| `assist` | automatic countersteer: how firmly the drift angle is held |
| `driftLimit` | grip while drifting: lower = wider, longer drift arcs; higher = tighter |
| `driftLat`, `momentum` | how much the car keeps sliding, how much speed a slide keeps |
| `driftSlow` | how much slower the car settles in a deep drift |
| `gripTurn` | how quickly the car turns with small steering, before it starts sliding |
| `driftStart` | how much steering (in degrees of angle) starts a drift |
| `roadHelp`, `edgeGrip` | how firmly you're nudged back when heading off the road, and the soft edge |
| `handsOff` | how much the car finds its own way along the road when you let go (0 = none) |
| `wheelLock`, `wheelReturn` | how far you turn the on-screen wheel, how fast it rolls back |
| `camera…` | distance, height, look-ahead, how the camera swings round, how much the view widens with speed (`cameraSpeedFov`) and the rumble while sliding (`cameraShake`) |

`handling: 'rails'` brings back the earlier version where the road drives the car.

Places (colours, light, fog, tree density, markings) are in `src/themes.js`; car shapes and colours in `src/cars.js`.

## Places

| Place | What it's like |
|---|---|
| Japan — mountain pass | Built for drifting: hairpin ladders, quick left-rights, S-bends, esses and long carousels with only short straights; stacked hairpins through a green-and-autumn forest, red-and-white painted bands on the bends, white lines, white guardrails, red chevron signs, falling leaves |
| Autumn forest | Dense orange / red / yellow forest right up to the road, damp road covered in leaves, soft hazy light |
| Golden hills | Open rolling hills at sunset: long sweepers, golden grass, a few lone trees |

## Cars

AE86, Skyline GT-R R34, 350Z, MX-5 and a BMW (which BMW is still to be confirmed). All five
are simple placeholder bodies that drive exactly the same and share one wheel layout, so a
real 3D model can be dropped into any of them later (see `src/carVisual.js`).

## Where things are

| File | What it does |
|---|---|
| `src/tuning.js` | **All driving feel values** (speed, sideways slide, drift angle, swing, wheel, camera), with comments |
| `src/vehicle.js` | The driving: assisted drift physics (heading, sliding velocity, tyre grip, momentum, auto countersteer, road help); also the old rails mode |
| `src/roadStream.js` | Endless road generator: straights, sweepers, bends, S-bends, hairpins, hills, in changing sections (flowing, twisty, hairpin ladders); never crosses itself |
| `src/world.js` | Builds the world around the road as you drive (terrain, trees that slowly change in kind and density, road surface and lines, guardrails, signs, sky, distant mountains, petals/leaves) and throws it away behind you |
| `src/themes.js` | The three places: colours, light, fog, trees, markings, how hilly |
| `src/trees.js` | Low-poly tree shapes (pine, cherry blossom, autumn, birch, round) |
| `src/cars.js` | The five car skins |
| `src/carVisual.js` | Places the car skin on the road, springy body roll and pitch, steers the wheels, tyre smoke, skid marks |
| `src/followCamera.js` | Smooth chase camera that rides over hills and stays out of the ground |
| `src/audio.js` | Quiet engine, tyre hiss, wind and the odd bird, made live (no music) |
| `src/ui.js` | The three small buttons, name label, fade, first-time hint |
| `src/input.js` | On-screen steering wheel (mouse and touch share it) |
| `src/devtools.js` | `?tune` sliders and readout |

## Checks

```bash
npm run manualtest  # Mode 2: a tidy driver, a drifter and a button masher, in every place
node tools/manual-probe.mjs # Mode 2: gas, power oversteer, handbrake, left-right flick timelines
npm run drifttest   # Mode 1 (free drift): scripted players, hands off and wild flicking, in every place
node tools/drift-probe.mjs  # what the car does for a held wheel, a release and a left-right flick
npm run railstest   # the old rails driving
npm run roadtest    # generates 30 km of road per place: no crossings, smooth curves, sane hills
```
