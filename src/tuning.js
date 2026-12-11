// ─────────────────────────────────────────────────────────────
//  TUNING VALUES — the one place to change how driving feels.
//  Open the game with  ?tune  at the end of the address to get
//  sliders for all of these, live, while you drive.
// ─────────────────────────────────────────────────────────────

export const TUNING = {
  // Which driving:
  //   'free'  = NEW: you steer the car's nose, it slides behind it (real drifting), soft road edges
  //   'rails' = the earlier version: the road drives the car, the wheel slides it sideways
  handling: 'free',

  // Free drift ('free'): assisted, CarX-style
  cruiseSpeed: 22,          // m/s the auto throttle keeps (22 m/s ≈ 80 km/h)
  acceleration: 1.5,        // how firmly the auto throttle holds that speed
  driftSlow: 0.3,           // how much slower the car settles in a deep drift (0.3 = 30% at 90°)
  momentum: 0.85,           // how much of the slide's speed carries on as the tyres bite (1 = all)
  gripLat: 7,               // sideways grip while gripping (higher = planted)
  driftLat: 1.2,            // sideways grip while drifting (lower = longer, wider slides)
  gripLimit: 12,            // m/s² most sideways force the tyres give while gripping
  driftLimit: 12,           // m/s² same while drifting (lower = wider drift arcs)
  driftStart: 12,           // degrees of slide (or asked-for angle) where the rear breaks loose
  holdAngle: 62,            // degrees of drift angle at full steering
  angleCurve: 0.6,          // 1 = angle grows evenly with the wheel; lower = a small turn already gives a big angle
  swingDamping: 0.55,       // 1 = the tail swings in and stops dead; lower = it carries past a touch and settles (weight)
  angleEase: 4.5,           // how quickly the car swings to a new angle (left↔right transitions)
  releaseEase: 1.6,         // how gently the car comes out of a drift when you let go
  assist: 5,                // automatic countersteer strength: how firmly the angle is held
  gripTurn: 90,             // degrees per second the car turns at full wheel before it starts sliding
  turnRate: 120,            // degrees per second the nose can turn
  yawResponse: 7,           // how quickly the nose follows (lower = heavier, more swing)
  steerResponse: 12,        // how quickly the steering follows the wheel
  maxDriftAngle: 75,        // degrees: past ~85% of this the nose is caught (no spins)
  edgeSoft: 1.8,            // metres from the edge where road help starts looking ahead
  roadHelp: 3,              // how firmly you're nudged back when heading off the road (0 = none)
  edgeGrip: 6,              // the soft cushion at the very edge
  handsOff: 3.5,            // hands off the wheel: how much the car finds its own way along the road (0 = none)

  // Mode 2 — you drive (gas, brake, handbrake)
  mPower: 150,              // engine power per kg (more = easier to spin the rear and drift on the gas)
  mMaxAccel: 8,             // m/s² most the engine pushes at low speed
  mBrake: 9,                // m/s² full brakes
  mHandbrake: 5,            // m/s² the handbrake slows the rear wheels
  mHandbrakeGrip: 0.35,     // rear grip left with the handbrake on (lower = the tail swings out more)
  mGrip: 1.05,              // tyre grip (1 = normal road tyres)
  mTyreB: 15,               // tyre stiffness: how quickly the tyres reach full grip
  mTyreC: 1.35,             // tyre shape: higher = they lose more grip once sliding
  mRearSlide: 1.0,          // rear tyres: >1 = they lose more grip once sliding (looser tail)
  mSpinGrip: 0.45,          // sideways grip a spinning (or locked) rear tyre still has
  mWeightShift: 0.55,       // how much weight moves with gas / brake (centre of gravity height, m)
  mInertia: 1.0,            // how heavy the car is to turn (lower = rotates quicker)
  mMaxSteer: 40,            // degrees of front wheel at full lock
  mSteerFade: 22,           // steering softens at speed (m/s where it's halved)
  mCounterAssist: 0.75,     // automatic countersteer: front wheels turn toward the slide (0 = none, 1 = full)
  mSpinGuard: 70,           // degrees: drift angles near this are gently caught (no spins)
  mSpinCatch: 6,            // how firmly a drift that keeps growing is caught
  mFlick: 5,               // left-right switches: how hard the tail swings across when you flick the wheel
  mYawDamp: 0.8,            // the car's natural steadiness against rotating
  mDrag: 0.004,             // air drag (top speed)
  mStartSpeed: 14,          // m/s the car is already rolling at when you start
  mRoadHelp: 1.2,           // a light nudge back when heading off the road (0 = none)

  // Rails ('rails'): the road drives the car, the wheel slides it sideways into drifts
  railSpeed: 22,            // m/s the car drives along the road (22 m/s ≈ 80 km/h)
  bendSlow: 0.22,           // how much the car eases off in tight hairpins (0 = never, 0.22 = 22% slower)
  sideSpeed: 6,             // m/s the car slides sideways at full steering
  sideResponse: 5,          // how quickly the sideways slide follows the wheel (higher = snappier)
  centerPull: 1.0,          // how strongly the car eases back to the middle when you let go
  sideLimit: 4.6,           // metres from the middle the car may slide (road is 6 each side)
  driftAngle: 32,           // degrees the body turns into the drift at full steering
  bendDrift: 0.25,          // extra drift angle the road's own bends add (0 = only when you steer)
  maxBodyAngle: 50,         // degrees: the body never turns further than this
  swingSpeed: 7,            // how fast the body swings into a drift (higher = quicker flicks)
  swingSettle: 0.7,         // 1 = no wobble; lower = the tail swings past a little on flicks

  // On-screen steering wheel
  wheelLock: 240,           // degrees you spin the on-screen wheel for full steering
  wheelReturn: 350,         // degrees per second the wheel rolls back when you let go

  // Camera — chase camera
  cameraDistance: 6.4,      // metres behind the car
  cameraHeight: 2.3,        // metres above the road
  cameraLookAhead: 7,       // metres ahead of the car the camera aims at
  cameraFollow: 4.0,        // how fast the camera swings round behind the car (0 = never turns)
  cameraTravelBlend: 0.88,  // 0 = camera looks where the car points, 1 = where the car is going (shows the drift)
  cameraSpeedFov: 16,       // degrees the view widens at speed (sense of speed)
  cameraShake: 1,           // gentle rumble while sliding (0 = none)
};

// Copy of the starting values, so the tuning panel can reset.
export const DEFAULT_TUNING = { ...TUNING };
