---
inclusion: auto
name: tangible-pitfalls
description: Known traps for marker pose, frames, OpenCV.js and Three.js. Use when working on pose computation, frame conversion, detection adapters, rendering or Safari iOS.
---
# Pitfalls
- **OpenCV vs Three.js axes**: OpenCV camera x right, y down, z forward. Three.js y up, z backward. Convert once, in `packages/three`, never in core. Test with a known pose.
- **Planar pose ambiguity (IPPE)**: a square marker yields 2 pose solutions; far or frontal markers flip between them. Keep both candidates, pick the one consistent over time (lowest reprojection error plus continuity). Property-test it.
- **Grazing angles**: corners become imprecise, confidence must drop (R8).
- **Curved surfaces**: do not stick one big marker on a bottle; declare a band of small markers as ONE object.
- **Jitter**: smooth with a One Euro filter before thresholds; use hysteresis on `near/apart`.
- **Time**: never read wall-clock in core; use `Clock`, otherwise replay is non-deterministic.
- **OpenCV.js is thenable**: the npm module exports a Promise and the runtime has `then`. `await import()` of it throws "Promise.prototype.then called on incompatible receiver". Use `loadOpenCv` / `loadOpenCvNode`.
- **Reference noise leaks into every object**: smooth references before expressing objects in their frame; prefer references with two or more markers far apart (rotation error of one small marker turns into centimetres at 30 cm).
- **OpenCV.js memory**: `cv.Mat` and vectors must be `.delete()`d; run in a Web Worker; build a minimal bundle (core, imgproc, calib3d, objdetect). Default build lacks `solvePnPGeneric`.
- **Safari iOS**: needs HTTPS, user gesture for camera, `playsinline`; test WASM perf on a real device; DeviceOrientation needs an explicit permission request.
- **Mobile camera, no visible reference**: no `ABSOLUTE_EVENTS` (`moved`, `placedOn`, `liftedFrom`, `enterZone`, `leaveZone`). `placedOn`, `liftedFrom`, `enterZone`, `leaveZone` also need a visible (or, with a fixed camera, held) reference even on a fixed camera: see `requires` in `EVENT_CATALOG`.

## Lessons from real tables (Monster Mash playtests)
- **Real flips hide the object.** A hand covers a card while turning it, often longer than `disappearMs`. The core keeps continuity for `continuity.reappearMs` (2 s): reappearing on another face emits `faceChanged`, a turn made while hidden emits `rotated`. Do not re-implement this in an app.
- **Gestures that are never still.** Anything gated on stability (`rotated` settled, `moved`) arrives late or never while a hand keeps moving the object. Use `rotated.mode: "step"` for knobs, dials and hand-turned selections.
- **Relations always close.** A `near` pair whose member disappears ends with `apart` (distance `Infinity`). Apps that wait for `apart` (to re-arm an action) no longer get stuck.
- **Short losses.** Snapshots keep `lastCameraPose` and `lastSeenT` while an object is present; `@tangible/three` holds 3D content for 600 ms. Do not blink content on a single missed frame.
- **Synthetic scenes are too clean.** Run important scenes with `realism` (hand occlusion while turning fast, motion-blur dropouts). The ghost harness does it for every ghost case. `realismAllows` may only list events that become physically true (a real `disappear`), never a core error.
- **Distances are app configuration.** `near`/`apart` defaults suit objects a few centimetres apart; tune them in the app's thresholds (the card game uses 12 / 16 cm).
- **AWS relay.** New accounts allow 10 concurrent Lambda executions: trickled ICE (dozens of messages) gets "Internal server error". Send candidates inside one offer and one answer. One Lambda call per message means messages can arrive out of order, and GSI reads are eventually consistent: key tables by the lookup you need and read with `ConsistentRead`.

## Lessons from the external review
- **Moving camera, no reference: absolute orientation is not observable.** Turning the head changes an object's tilt in the camera frame exactly like turning the object. A twist counts as `rotated` only when gravity measures it (object not lying flat) or another visible object kept its orientation; otherwise the core emits `uncertain` about `rotated` with `reason: "unobservable"`. Do not turn that into a rotation in the app.
- **Never compose a smoothed pose with a raw one.** The smoothing lag turns camera motion into fake object motion. Compose raw with raw, then smooth in the target frame.
- **A fixed camera keeps a briefly hidden reference** (`continuity.reappearMs`, 2000 ms; snapshot `references[].visible` stays true, zones and surfaces keep being evaluated); otherwise a hand passing over it resets every baseline and blocks `moved`. A mobile camera has no such hold.
- **Live confidence never exceeds 0.7 with estimated intrinsics** (`browserCamera` unless given exact-resolution calibrated intrinsics), while synthetic scenes labelled `calibrated` do. A test asserting a higher confidence passes in replay and never fires live.
- **`camera.reference` is not read by the engine.** It is descriptive, so a preset promises nothing. Behaviour depends on `mobility`, on whether a reference is visible or held, and on whether gravity samples arrive (`handheld` without a `MotionInput` behaves like `egocentric`).
- **Validate at the port.** Frames with non-finite intrinsics are dropped, and so are detections with non-finite corners. `blur` is clamped to [0, 1] (NaN becomes 0); a gravity sample that is not three finite numbers, or has zero length, is dropped.
- **Planar ambiguity: continuity first, then self-correction.** Keep the solution closest to the previous pose; switch only after at least 8 frames, when the smoothed reprojection error of the other solution is below 0.7 times that of the chosen one. A switch makes the pose jump without any movement, so the engine retakes the rotation and tilt baselines at the next stable frame: no `rotated` or `tilted` comes from a switch. Picking the lowest error alone chooses the mirror about 7 % of the time at 18° of tilt (figure from the original measurement, not re-run after the latest changes).
- **`face` is the visible face, not the top face.** `ObjectState.face` and `faceChanged` follow what the camera sees best. For the face pointing up use `ObjectState.upFace` and `upFaceChanged`, which exist only while an up direction is known (reference or gravity).
- **Slow sources.** `disappear` and `unfocus` wait at least 1.5 times the median of the last 9 frame intervals, so a 3 fps source does not lose a held object between frames.
- **Handler errors are logged, not thrown.** Default `console.error`; read `tangible.errors()` (last 50) in tests, or pass `onError: (e) => { throw e }`.
- **Bad thresholds throw.** Unknown keys and impossible values are rejected with their path (`thresholds.apear: unknown key`), so a typo no longer silently keeps the default.
- **Phone link across networks.** `source-phone` uses a public STUN server by default. Networks that block peer-to-peer (symmetric NAT, strict guest Wi-Fi, some carriers) need a TURN server passed as `iceServers`; without it the link ends in `failed` after `connectTimeoutMs` (20 s).
- **Test the tests.** Each protection above has a test in `robustness.test.ts` that fails when the protection is removed.
