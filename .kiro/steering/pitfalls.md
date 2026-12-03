---
inclusion: auto
name: tangible-pitfalls
description: Known traps for marker pose, frames, OpenCV.js and Three.js. Use when working on pose computation, frame conversion, detection adapters, rendering or Safari iOS.
---
# Pitfalls
- **OpenCV vs Three.js axes**: OpenCV camera x right, y down, z forward. Three.js y up, z backward. Convert once, in `kit/three`, never in core. Test with a known pose.
- **Planar pose ambiguity (IPPE)**: a square marker yields 2 pose solutions; far or frontal markers flip between them. Keep both candidates, pick the one consistent over time (lowest reprojection error plus continuity). Property-test it.
- **Grazing angles**: corners become imprecise, confidence must drop (R8).
- **Curved surfaces**: do not stick one big marker on a bottle; declare a band of small markers as ONE object.
- **Jitter**: smooth with a One Euro filter before thresholds; use hysteresis on `near/apart`.
- **Time**: never read wall-clock in core; use `Clock`, otherwise replay is non-deterministic.
- **OpenCV.js is thenable**: the npm module exports a Promise and the runtime has `then`. `await import()` of it throws "Promise.prototype.then called on incompatible receiver". Use `loadOpenCv` / `loadOpenCvNode`.
- **Reference noise leaks into every object**: smooth references before expressing objects in their frame; prefer references with two or more markers far apart (rotation error of one small marker turns into centimetres at 30 cm).
- **OpenCV.js memory**: `cv.Mat` and vectors must be `.delete()`d; run in a Web Worker; build a minimal bundle (core, imgproc, calib3d, objdetect). Default build lacks `solvePnPGeneric`.
- **Safari iOS**: needs HTTPS, user gesture for camera, `playsinline`; test WASM perf on a real device; DeviceOrientation needs an explicit permission request.
- **Mobile camera, no reference**: no absolute events (R6).
