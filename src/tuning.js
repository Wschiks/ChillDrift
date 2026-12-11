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

  // Free drift ('free')
  cruiseSpeed: 21,          // m/s the car settles at (21 m/s ≈ 75 km/h)
  acceleration: 0.9,        // how quickly it gets back up to speed after a slide
  slideDrag: 0.35,          // how much speed a sideways slide costs (0 = none)
  turnRate: 110,            // degrees per second the nose turns at full steering
  steerResponse: 10,        // how quickly steering follows the wheel
  yawResponse: 5,           // how quickly the nose starts / stops turning (lower = heavier car)
  traction: 2.6,            // gripping: how fast the car's movement catches up with its nose
  driftTraction: 0.25,      // DRIFTING: same, but while sliding (lower = more sideways, longer slides)
  driftStart: 9,            // degrees of slide where the tyres let go and the drift starts
  driftEnd: 4,              // degrees: straighten below this and the tyres grip again
  driftHold: 70,            // degrees the car swings out to when you hold the wheel into a drift
  driftKick: 3,             // how quickly it swings out to that angle
  driftCarve: 60,           // degrees per second the wheel bends your line while sliding (to make hairpins sideways)
  selfAlign: 1.6,           // gripping: how quickly the car straightens itself when you let go
  maxDriftAngle: 78,        // degrees: the car never gets more sideways than this
  edgeSoft: 1.6,            // metres inside the road edge where the soft cushion starts
  edgeGrip: 5,              // how firmly the cushion turns you back along the road
  roadHelp: 0.35,           // a gentle hand: the slide eases toward the road's direction (0 = none)

  // Rails ('rails'): the road drives the car, the wheel slides it sideways into drifts
  railSpeed: 22,            // m/s the car drives along the road (22 m/s ≈ 80 km/h)
  bendSlow: 0.22,           // how much the car eases off in tight hairpins (0 = never, 0.22 = 22% slower)
  sideSpeed: 6,             // m/s the car slides sideways at full steering
  sideResponse: 5,          // how quickly the sideways slide follows the wheel (higher = snappier)
  centerPull: 1.0,          // how strongly the car eases back to the middle when you let go
  sideLimit: 4.6,           // metres from the middle the car may slide (road is 5.5 each side)
  driftAngle: 32,           // degrees the body turns into the drift at full steering
  bendDrift: 0.25,          // extra drift angle the road's own bends add (0 = only when you steer)
  maxBodyAngle: 50,         // degrees: the body never turns further than this
  swingSpeed: 7,            // how fast the body swings into a drift (higher = quicker flicks)
  swingSettle: 0.7,         // 1 = no wobble; lower = the tail swings past a little on flicks

  // On-screen steering wheel
  wheelLock: 240,           // degrees you spin the on-screen wheel for full steering
  wheelReturn: 350,         // degrees per second the wheel rolls back when you let go

  // Camera — chase camera
  cameraDistance: 7.5,      // metres behind the car
  cameraHeight: 2.8,        // metres above the road
  cameraLookAhead: 6,       // metres ahead of the car the camera aims at
  cameraFollow: 4.0,        // how fast the camera swings round behind the car (0 = never turns)
  cameraTravelBlend: 0.55,  // 0 = camera looks where the car points, 1 = where the car is going
};

// Copy of the starting values, so the tuning panel can reset.
export const DEFAULT_TUNING = { ...TUNING };
