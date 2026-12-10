// ─────────────────────────────────────────────────────────────
//  TUNING VALUES — the one place to change how driving feels.
//  Open the game with  ?tune  at the end of the address to get
//  sliders for all of these, live, while you drive.
// ─────────────────────────────────────────────────────────────

export const TUNING = {
  // Speed
  cruiseSpeed: 22,          // m/s the car settles at (22 m/s ≈ 80 km/h)
  acceleration: 6,          // m/s² of push when below cruise speed
  slideDrag: 2.5,           // how much speed a sideways slide costs (0 = none)

  // Steering
  turnRate: 95,             // degrees per second the nose turns at full steering
  turnWeight: 6,            // how quickly the nose reaches that turn rate (lower = heavier car)
  steerResponse: 10,        // how fast steering follows your finger
  centerSpeed: 6,           // how fast steering returns to straight when you let go
  dragRange: 0.2,           // finger/mouse travel for full steering, as a share of screen width

  // Grip & drift  (drift angle ≈ turn rate ÷ grip)
  grip: 5,                  // grip when driving straight: how fast the car's direction catches up with its nose
  driftGrip: 1.6,           // grip while steering: lower = bigger, longer slides
  driftResponse: 5,         // how quickly the grip lets go when you steer
  driftRecovery: 1.5,       // how quickly grip comes back after you let go (lower = longer slides)
  driftMinSpeed: 8,         // m/s below which the car won't slide
  maxDriftAngle: 55,        // degrees; the car can never get more sideways than this

  // Camera
  cameraDistance: 7.5,      // metres behind the car
  cameraHeight: 2.8,        // metres above the ground
  cameraLookAhead: 6,       // metres ahead of the car the camera aims at
  cameraFollow: 4.0,        // how tightly the camera swings round behind the car (higher = tighter)
  cameraTravelBlend: 0.55,  // 0 = camera looks where the car points, 1 = where the car is going
};

// Copy of the starting values, so the tuning panel can reset.
export const DEFAULT_TUNING = { ...TUNING };
