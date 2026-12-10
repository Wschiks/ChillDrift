// ─────────────────────────────────────────────────────────────
//  TUNING VALUES — the one place to change how driving feels.
//  Open the game with  ?tune  at the end of the address to get
//  sliders for all of these, live, while you drive.
// ─────────────────────────────────────────────────────────────

export const TUNING = {
  // Which handling to use:
  //   'hyperdrift' = like Hyper Drift: the wheel turns the car's nose and the car slides after it
  //   'smooth'     = the previous version: the wheel bends the path, the body swings out
  handling: 'hyperdrift',

  // Speed  (your own values from 10 Dec)
  cruiseSpeed: 28,          // m/s the car settles at (28 m/s ≈ 100 km/h)
  acceleration: 8,          // how hard it speeds up
  slideDrag: 0.4,           // how much speed a drift costs (0 = none)

  // Steering
  turnRate: 85,             // degrees per second the car turns at full steering (higher = tighter turns)
  turnWeight: 2.5,          // how quickly a turn builds up (lower = floatier, heavier car)
  steerResponse: 14,        // how fast steering follows the wheel
  centerSpeed: 3,           // how fast steering returns to straight when you let go
  wheelLock: 270,           // degrees you spin the on-screen wheel for full steering (higher = finer control)
  wheelReturn: 350,         // degrees per second the wheel rolls back when you let go

  // Drift — 'hyperdrift' handling
  traction: 1.3,            // how fast the car's movement catches up with its nose (lower = longer, floatier slides)

  // Drift — both
  maxDriftAngle: 75,        // degrees: the car never gets more sideways than this

  // Drift — 'smooth' handling only
  driftEase: 0.85,          // below 1 = even gentle bends get a slide
  driftSwing: 5.5,          // how fast the body swings into / out of a drift
  driftMinSpeed: 5,         // m/s below which the car won't slide

  // Camera — high up, like Hyper Drift
  cameraDistance: 14,       // metres behind the car
  cameraHeight: 9,          // metres above the ground
  cameraLookAhead: 4,       // metres ahead of the car the camera aims at
  cameraFollow: 0.8,        // how fast the camera swings round behind the car (0 = never turns)
  cameraTravelBlend: 1,     // 0 = camera looks where the car points, 1 = where the car is going
};

// Copy of the starting values, so the tuning panel can reset.
export const DEFAULT_TUNING = { ...TUNING };
