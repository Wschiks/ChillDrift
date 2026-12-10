// ─────────────────────────────────────────────────────────────
//  TUNING VALUES — the one place to change how driving feels.
//  Open the game with  ?tune  at the end of the address to get
//  sliders for all of these, live, while you drive.
// ─────────────────────────────────────────────────────────────

export const TUNING = {
  // Speed
  cruiseSpeed: 20,          // m/s the car settles at (20 m/s = 72 km/h)
  acceleration: 4.5,        // m/s² of push when below cruise speed

  // Steering
  steeringAngle: 32,        // degrees of front-wheel lock at low speed
  highSpeedSteering: 0.45,  // fraction of that lock left at 30 m/s (calmer at speed)
  steerResponse: 7,         // how fast the wheels follow your finger (higher = quicker)
  centerSpeed: 5,           // how fast the wheels return to straight when you let go
  dragRange: 0.2,           // finger/mouse travel for full steering, as a share of screen width

  // Grip
  frontGrip: 1.15,          // front tyre grip (1 = normal road tyre)
  rearGrip: 0.95,            // rear tyre grip while NOT drifting

  // Drift
  driftSteerThreshold: 0.03, // how far you must steer (0–1) before the rear starts to slide (low = slides almost right away)
  driftMinSpeed: 8,        // m/s below which the car will not drift
  driftGrip: 0.42,          // rear grip left while fully drifting (lower = looser, wider slides)
  driftResponse: 6,       // how quickly the rear lets go when you steer hard
  driftRecovery: 0.8,       // how quickly grip comes back when you ease off (lower = longer slides)
  countersteerAssist: 0.75, // how much the front wheels automatically point into the slide (0 = none)
  maxDriftAngle: 45,        // degrees of drift angle at full steering; less steering = smaller angle

  // Camera
  cameraDistance: 7.5,      // metres behind the car
  cameraHeight: 2.8,        // metres above the ground
  cameraLookAhead: 6,       // metres ahead of the car the camera aims at
  cameraFollow: 4.0,        // how tightly the camera swings round behind the car (higher = tighter)
  cameraTravelBlend: 0.55,  // 0 = camera looks where the car points, 1 = where the car is going
};

// Copy of the starting values, so the tuning panel can reset.
export const DEFAULT_TUNING = { ...TUNING };
