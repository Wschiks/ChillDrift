// ─────────────────────────────────────────────────────────────
//  TUNING VALUES — the one place to change how driving feels.
//  Open the game with  ?tune  at the end of the address to get
//  sliders for all of these, live, while you drive.
// ─────────────────────────────────────────────────────────────

export const TUNING = {
  // Which handling to use:
  //   'rails'      = NEW relaxed arcade drift: the road drives the car, the wheel slides it sideways into drifts
  //   'clone'      = 1:1 port of the open-source HyperDrift clone (car numbers live in src/cloneCar.js)
  //   'hyperdrift' = my earlier version inspired by it
  //   'smooth'     = the version before that: the wheel bends the path, the body swings out
  handling: 'rails',
  // Which camera: 'clone' = 1:1 port of the clone's camera (high, fixed, never rotates); 'follow' = mine
  camera: 'follow',

  // Relaxed arcade drift ('rails')
  railSpeed: 22,            // m/s the car drives along the road (22 m/s ≈ 80 km/h)
  sideSpeed: 6,             // m/s the car slides sideways at full steering
  sideResponse: 5,          // how quickly the sideways slide follows the wheel (higher = snappier)
  centerPull: 1.0,          // how strongly the car eases back to the middle when you let go
  sideLimit: 4.6,           // metres from the middle the car may slide (road is 6 each side)
  driftAngle: 32,           // degrees the body turns into the drift at full steering
  bendDrift: 0.25,          // extra drift angle the road's own bends add (0 = only when you steer)
  maxBodyAngle: 50,         // degrees: the body never turns further than this
  swingSpeed: 7,            // how fast the body swings into a drift (higher = quicker flicks)
  swingSettle: 0.7,         // 1 = no wobble; lower = the tail swings past a little on flicks

  // Speed — 'hyperdrift'/'smooth' only (your own values from 10 Dec)
  cruiseSpeed: 28,          // m/s the car settles at (28 m/s ≈ 100 km/h)
  acceleration: 8,          // how hard it speeds up
  slideDrag: 0.4,           // how much speed a drift costs (0 = none)

  // Steering ('wheelLock' and 'wheelReturn' are used by every handling; the rest only by 'hyperdrift'/'smooth')
  turnRate: 85,             // degrees per second the car turns at full steering (higher = tighter turns)
  turnWeight: 2.5,          // how quickly a turn builds up (lower = floatier, heavier car)
  steerResponse: 14,        // how fast steering follows the wheel
  centerSpeed: 3,           // how fast steering returns to straight when you let go
  wheelLock: 240,           // degrees you spin the on-screen wheel for full steering (clone: 240)
  wheelReturn: 350,         // degrees per second the wheel rolls back when you let go (clone: 350)

  // Drift — 'hyperdrift' handling
  traction: 1.3,            // how fast the car's movement catches up with its nose (lower = longer, floatier slides)

  // Drift — both
  maxDriftAngle: 75,        // degrees: the car never gets more sideways than this

  // Drift — 'smooth' handling only
  driftEase: 0.85,          // below 1 = even gentle bends get a slide
  driftSwing: 5.5,          // how fast the body swings into / out of a drift
  driftMinSpeed: 5,         // m/s below which the car won't slide

  // Camera — the chase camera from the first version (used when camera is 'follow')
  cameraDistance: 7.5,       // metres behind the car
  cameraHeight: 2.8,          // metres above the ground
  cameraLookAhead: 6,       // metres ahead of the car the camera aims at
  cameraFollow: 4.0,        // how fast the camera swings round behind the car (0 = never turns)
  cameraTravelBlend: 0.55,     // 0 = camera looks where the car points, 1 = where the car is going
};

// Copy of the starting values, so the tuning panel can reset.
export const DEFAULT_TUNING = { ...TUNING };
