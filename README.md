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
- **Jump straight to a place / car:** `?place=touge|autumn|hills` and `?car=ae86|r34|z350|mx5|bmw`

Stop the server with `Ctrl + C`.

## How to play

- The car keeps rolling at a steady speed. **You steer it**: put a finger down **anywhere**
  and turn it around the **steering wheel** at the bottom.
- The wheel turns the car's nose. Turn in hard and the tail breaks loose: from then on
  the car **stays sideways** and slides, and the wheel bends your line round the bend.
  Wheel into the slide = more angle, wheel straight = it keeps sliding, a firm
  countersteer = it straightens up and grips again. Flick the other way to swing into the
  next drift.
- Relaxed on purpose: you can't crash or leave the road. The road edges are soft cushions
  that turn you back along the road.
- Top-right buttons: **mountain** = next place, **car** = next car, **speaker** = sound on/off.
  Your choices are remembered.

## Tuning the feel

Every driving and camera value lives in **`src/tuning.js`**, each with a plain comment.

1. Open the game with `?tune` at the end of the address (for example http://localhost:5173/?tune).
2. Drag the sliders while you drive; changes apply immediately.
3. Happy? Press **Copy values** and paste them into `src/tuning.js` (or send them to Claude).
   **Reset values** goes back to what's in the file, **Back to the start** puts the car back.

The values that matter most (free drift, the default):

| Value | What it does |
|---|---|
| `cruiseSpeed` | how fast the car rolls (m/s, 21 ≈ 75 km/h) |
| `turnRate` | how quickly the nose turns at full steering |
| `driftHold` | **how sideways** the car slides (degrees, with the wheel into the drift) |
| `driftTraction` | while sliding: how much the slide bends your line on its own (lower = straighter, longer slides) |
| `driftCarve` | while sliding: how much the wheel bends your line round the bend |
| `driftStart`, `driftEnd` | at what angle the tyres let go, and when they grip again |
| `traction`, `selfAlign` | before the tyres let go: how planted the car feels, how fast it straightens |
| `maxDriftAngle` | how sideways the car can get |
| `slideDrag` | how much speed a slide costs |
| `edgeSoft`, `edgeGrip` | where the soft road-edge cushion starts and how firmly it turns you back |
| `roadHelp` | a gentle hand that eases slides toward the road's direction (0 = none) |
| `wheelLock`, `wheelReturn` | how far you turn the on-screen wheel, how fast it rolls back |
| `camera…` | distance, height, look-ahead and how the camera swings round |

`handling: 'rails'` brings back the earlier version where the road drives the car.

Places (colours, light, fog, tree density, markings) are in `src/themes.js`; car shapes and colours in `src/cars.js`.

## Places

| Place | What it's like |
|---|---|
| Japan — mountain pass | Stacked hairpins through a green-and-autumn forest, red-and-white painted bands on the bends, white lines, white guardrails, red chevron signs, falling leaves |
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
| `src/vehicle.js` | The shared relaxed-arcade-drift controller: the road moves the car, the wheel slides it, the body swings into the drift |
| `src/roadStream.js` | Endless road generator: straights, sweepers, bends, S-bends, hairpins, hills, in changing sections (flowing, twisty, hairpin ladders); never crosses itself |
| `src/world.js` | Builds the world around the road as you drive (terrain, trees that slowly change in kind and density, road surface and lines, guardrails, signs, sky, distant mountains, petals/leaves) and throws it away behind you |
| `src/themes.js` | The three places: colours, light, fog, trees, markings, how hilly |
| `src/trees.js` | Low-poly tree shapes (pine, cherry blossom, autumn, birch, round) |
| `src/cars.js` | The five car skins |
| `src/carVisual.js` | Places the car skin on the road, steers the wheels, tyre smoke |
| `src/followCamera.js` | Smooth chase camera that rides over hills and stays out of the ground |
| `src/audio.js` | Quiet engine, tyre hiss, wind and the odd bird, made live (no music) |
| `src/ui.js` | The three small buttons, name label, fade, first-time hint |
| `src/input.js` | On-screen steering wheel (mouse and touch share it) |
| `src/devtools.js` | `?tune` sliders and readout |

## Checks

```bash
npm run drifttest   # free drift: a scripted player, hands off and wild flicking, in every place
npm run railstest   # the old rails driving
npm run roadtest    # generates 30 km of road per place: no crossings, smooth curves, sane hills
```
