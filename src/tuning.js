// ─────────────────────────────────────────────────────────────
//  TUNING VALUES — the one place to change how driving feels.
//  Open the game with  ?tune  at the end of the address to get
//  sliders for all of these, live, while you drive.
// ─────────────────────────────────────────────────────────────

export const TUNING = {
  // Speed
  cruiseSpeed: 20,          // m/s the car settles at (20 m/s = 72 km/h)
  acceleration: 4,          // m/s² of push when below cruise speed
  slideDrag: 1.5,           // how much speed a sideways slide costs (0 = none)

  // Steering — your finger bends the car's path
  turnRate: 55,             // degrees per second the path turns at full steering (higher = tighter turns)
  turnWeight: 2.5,          // how quickly the turn builds up (lower = floatier, heavier car)
  steerResponse: 6,         // how fast steering follows the wheel
  centerSpeed: 3,           // how fast steering returns to straight when you let go
  wheelLock: 150,           // degrees you turn the on-screen wheel for full steering (higher = finer control)
  wheelReturn: 2.5,         // how quickly the wheel rolls back to straight when you let go

  // Drift — the body swings out while the path bends
  maxDriftAngle: 45,        // degrees of drift at full steering
  driftEase: 0.6,           // below 1 = even gentle bends get a nice slide; 1 = angle grows evenly
  driftSwing: 3.2,          // how fast the body swings into / out of a drift (lower = lazier, floatier)
  driftMinSpeed: 8,         // m/s below which the car won't slide

  // Camera
  cameraDistance: 7.5,      // metres behind the car
  cameraHeight: 2.8,        // metres above the ground
  cameraLookAhead: 6,       // metres ahead of the car the camera aims at
  cameraFollow: 2.5,        // how tightly the camera swings round behind the car (higher = tighter)
  cameraTravelBlend: 0.65,  // 0 = camera looks where the car points, 1 = where the car is going
};

// Copy of the starting values, so the tuning panel can reset.
export const DEFAULT_TUNING = { ...TUNING };
