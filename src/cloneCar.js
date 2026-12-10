// ─────────────────────────────────────────────────────────────
// Port of CarController.cs from "HyperDrift" by satas20
// https://github.com/satas20/HyperDrift — MIT License
// Copyright (c) 2022 ataayyıldız (satas20). Permission is hereby granted, free of charge,
// to any person obtaining a copy of this software ... (full text in LICENSES/HyperDrift-MIT.txt)
//
// Same formulas, same numbers. The only changes porting forced:
//   • Unity runs this once per drawn frame (Update), so the result depends on frame
//     rate. We run it at a FIXED rate (CLONE.frameRate) so it feels the same on
//     every phone. 300/s gives ~107 km/h top speed with the original numbers.
//   • The original needs W held for gas; the commented-out line in the original
//     drives forward on its own, which is what we use (one-finger game).
//   • Unity is left-handed; here "right" is the same on screen, just written for Three.js.
// ─────────────────────────────────────────────────────────────

export const CLONE = {
  carSpeed: 90,      // [SerializeField] carSpeed   (from the clone's scene)
  maxSpeed: 150,     // [SerializeField] maxSpeed
  dragAmount: 0.99,  // [SerializeField] dragAmount (multiplied every frame)
  steerAngle: 13,    // [SerializeField] steerAngle
  traction: 1,       // [SerializeField] traction
  frameRate: 300,    // fixed update rate standing in for Unity's frame rate
};

// state: { x, z, heading, mvx, mvz } — heading 0 = +Z, turning right lowers heading
export function cloneStep(s, steerInput, dt) {
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);

  // moveVec += transform.forward * carSpeed * Time.deltaTime;   (auto gas)
  s.mvx += fx * CLONE.carSpeed * dt;
  s.mvz += fz * CLONE.carSpeed * dt;
  // transform.position += moveVec * Time.deltaTime;
  s.x += s.mvx * dt;
  s.z += s.mvz * dt;
  // moveVec *= dragAmount;
  s.mvx *= CLONE.dragAmount; s.mvz *= CLONE.dragAmount;
  // moveVec = Vector3.ClampMagnitude(moveVec, maxSpeed);
  let mag = Math.hypot(s.mvx, s.mvz);
  if (mag > CLONE.maxSpeed) { s.mvx *= CLONE.maxSpeed / mag; s.mvz *= CLONE.maxSpeed / mag; mag = CLONE.maxSpeed; }
  // transform.Rotate(Vector3.up * steerInput * steerAngle * Time.deltaTime * moveVec.magnitude);
  const deg = steerInput * CLONE.steerAngle * dt * mag;
  s.heading -= deg * Math.PI / 180;
  // moveVec = Vector3.Lerp(moveVec.normalized, transform.forward, traction * Time.deltaTime) * moveVec.magnitude;
  const nfx = Math.sin(s.heading), nfz = Math.cos(s.heading);
  const t = Math.min(1, CLONE.traction * dt);
  const ux = mag > 0 ? s.mvx / mag : 0, uz = mag > 0 ? s.mvz / mag : 0;
  s.mvx = (ux + (nfx - ux) * t) * mag;
  s.mvz = (uz + (nfz - uz) * t) * mag;
  return deg / dt; // degrees per second turned this frame (for visuals)
}
