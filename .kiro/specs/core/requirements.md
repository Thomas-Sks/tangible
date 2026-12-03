# Core: Requirements

Scope: the generic perception core (`packages/core`) and the contracts it exposes. Apps, kit bricks and their UIs are out of scope for this spec.
Style: EARS. Every requirement is testable by replay under Node, without a browser or a camera.

## Glossary
- **Marker**: ArUco identifier (dictionary `DICT_4X4_50` by default) + physical side length.
- **Object**: one or more markers with a known relative pose (cube faces, box faces, front/back of a flat item, a band around a bottle). Carries an app-defined `data` field.
- **Reference**: one or more fixed markers defining a stable frame, on any surface at any orientation. May define surfaces and 3D zones.
- **Frames**: camera (always), reference (when visible), gravity (when a `MotionInput` exists).
- **Camera configuration**: mobility (`fixed` | `mobile`) x reference (`none` | `marker` | `gravity`). Presets (`overhead`, `front`, `egocentric`, `handheld`) are configuration shortcuts only.
- **Pose candidates**: the two pose solutions of a planar square marker (planar ambiguity).

## Open questions (resolved by design.md)
- Lens distortion: does the adapter undistort corners, or does the core? (R3)
- Pose output format: rotation as quaternion vs matrix. (design.md)

## Requirements

### R1 Sources
THE SYSTEM SHALL receive detections through a `DetectionInput` port.
- R1.1 Each detection frame SHALL carry a timestamp, the camera intrinsics (focal lengths, principal point, distortion coefficients, image size), and for each detected marker its identifier and four corners in pixels, in a fixed corner order.
- R1.2 Detection frames SHALL NOT carry poses. Pose computation belongs to the core (R3).
- R1.3 Shipped adapters (outside the core): browser camera in a Web Worker, and JSON replay. Adding another adapter (for example smart glasses) SHALL NOT require changing the core.
- R1.4 WHEN two adapters implement `DetectionInput`, THE SYSTEM SHALL pass the same contract test suite for both.

### R2 Detection
THE SYSTEM SHALL obtain marker detections from OpenCV.js `ArucoDetector` in the browser adapter, using `DICT_4X4_50` by default and a configurable dictionary.
- R2.1 The adapter SHALL enable subpixel corner refinement through the detector parameters.
- R2.2 The core SHALL NOT import OpenCV or any browser API.
- R2.3 Dictionary configuration SHALL live in the registry or camera configuration, not in core code.

### R3 Marker pose (rewritten for decision B)
WHEN a detection frame contains a marker, THE SYSTEM SHALL compute in the core, from its corners, the marker side length and the camera intrinsics, both pose candidates of a planar square marker, each with its reprojection error.
- R3.1 The computation SHALL be pure TypeScript, deterministic, with no external dependency.
- R3.2 WHEN the tracker holds a previous pose for the marker, THE SYSTEM SHALL choose the candidate consistent over time (lowest reprojection error combined with continuity); otherwise the one with the lowest error.
- R3.3 WHEN the two candidates are too close in error to decide, THE SYSTEM SHALL lower the confidence of the affected events rather than pick silently.
- R3.4 THE SYSTEM SHALL correct lens distortion of the corners before pose computation, from the intrinsics carried by the detection frame.
- R3.5 For a synthetic scene, the chosen pose SHALL recover the ground-truth pose within configurable tolerances (property test).

### R4 Object pose
WHEN at least one marker of an object is visible, THE SYSTEM SHALL compute the object pose from the known relative pose of that marker.
- R4.1 WHEN several markers of the same object are visible, THE SYSTEM SHALL fuse them into one pose.
- R4.2 (bonus) Fusion MAY weight each marker by its confidence.
- R4.3 Pose SHALL be computable from any visible face, whatever the object orientation.

### R5 Frames
WHEN a reference is visible, THE SYSTEM SHALL express poses in the reference frame; otherwise in the camera frame.
- R5.1 WHEN a `MotionInput` is available, THE SYSTEM SHALL use it to provide the up direction.
- R5.2 THE SYSTEM SHALL NOT assume that up is a fixed world axis, nor that markers are flat.
- R5.3 WHEN the reference becomes visible or hidden, THE SYSTEM SHALL change frame without emitting spurious motion events.

### R6 Mobile camera
WHEN the camera is mobile AND no reference is visible, THE SYSTEM SHALL disable absolute events (`moved`, `liftedFrom`, `placedOn`) instead of emitting false ones, and SHALL keep relative events (`near`, `apart`, `focus`, `unfocus`, `rotated`, `faceChanged`).
- R6.1 THE SYSTEM SHALL expose which event families are currently enabled.

### R7 Events
All thresholds are configurable. Every event carries `t` (from `Clock`), the involved object ids and a `confidence`.
- R7.1 `appear`: object seen in at least 3 of the last 5 frames. `disappear`: absent for more than 500 ms.
- R7.2 `focus` / `unfocus`: object with a large apparent size, in the central image zone, stable for more than 300 ms.
- R7.3 `moved`: displacement above 2 cm in the stable frame, then stable.
- R7.4 `rotated`: rotation above 15 degrees around the object's own axis, whatever its orientation in space. Mode `step`: one event per notch of twist about the object's own z axis while it is turning (hand-turned knobs and selections). The payload carries a signed `twistDeg`.
- R7.11 Continuity: WHEN an object reappears within `continuity.reappearMs` after `disappear`, THE SYSTEM SHALL emit `faceChanged` if its face changed and count a turn made while hidden toward `rotated`.
- R7.5 `tilted`: inclination relative to the reference or to gravity.
- R7.6 `faceChanged(from, to)`: the visible face of a multi-marker object changes.
- R7.7 `liftedFrom(surface)` / `placedOn(surface)`: the object leaves or joins a reference surface of any orientation, stable for 300 ms.
- R7.8 `uncertain`: confidence too low. `ambiguous`: several interpretations possible (for example several objects in `focus`).
- R7.9 IF the evidence is insufficient, THEN THE SYSTEM SHALL emit `uncertain` or `ambiguous` and SHALL NOT emit another event type.
- R7.10 Event names and payloads SHALL contain no application vocabulary.

### R8 Confidence
THE SYSTEM SHALL attach a `confidence` in [0, 1] to every event. It SHALL decrease with grazing angle, small apparent size, blur and instability.
- R8.1 Confidence SHALL be monotonic in each factor, others held equal (property test).

### R9 Relations
THE SYSTEM SHALL emit `near` / `apart` from the 3D distance with hysteresis, and `enterZone` / `leaveZone` for 3D volumes defined relative to a reference.
- R9.1 (bonus) `stacked`.
- R9.2 Hysteresis SHALL prevent repeated `near` / `apart` when the distance jitters around the threshold.
- R9.3 WHEN a member of a `near` pair disappears, THE SYSTEM SHALL emit `apart` (a relation never stays open).

### R10 Registry
THE SYSTEM SHALL load a declarative registry (objects, markers and relative poses, references, surfaces, zones, `data`).
- R10.1 It SHALL validate against a generic Zod schema plus the `data` schema supplied by the app.
- R10.2 Validation errors SHALL be readable by an agent: path, expected, received, and a suggested fix.
- R10.3 The registry SHALL detect duplicated marker ids across objects and references, and ids outside the dictionary range.

### R11 Rules
THE SYSTEM SHALL execute declarative rules ("when X then Y") and code handlers.
- R11.1 Declarative rules SHALL be data, validated like the registry.
- R11.2 Rules and handlers SHALL receive events and poses only; they never see raw images.

### R12 Replay
THE SYSTEM SHALL record a session and replay it without a camera, deterministically, with a virtual clock.
- R12.1 Same fixture and same configuration SHALL give the same event sequence (byte-identical JSON).
- R12.2 Fixture format: header (camera parameters, configuration, device) and one line per frame `{ t, markers: [{ id, corners }], motion? }`.
- R12.3 A synthetic-scene generator SHALL produce fixtures from a described scene (camera path, object poses) so an agent can create tests without a camera.
- R12.4 THE SYSTEM SHALL provide assertions on event sequences (order, timing windows, confidence ranges).
- R12.5 The synthetic generator SHALL offer a `realism` option (hand occlusion during fast turns, motion-blur dropouts); every ghost case SHALL also pass with it.

### R13 Camera
THE SYSTEM SHALL handle camera calibration (ChArUco board; fallback: estimation from the field of view with reduced confidence) and mirroring of the front camera.
- R13.1 Calibration results SHALL be serialisable and loadable as intrinsics.
- R13.2 WHEN intrinsics come from a field-of-view estimate, THE SYSTEM SHALL cap event confidence accordingly.

## Non-functional
- NFR1 Latency from gesture to event under 100 ms (core processing budget under 5 ms per frame on a mid-range phone).
- NFR2 30 fps on a mid-range phone; Safari iOS is a priority target.
- NFR3 Offline (PWA). No image leaves the device.
- NFR4 Interfaces meet WCAG 2.2 AA (applies to devtools and kit UIs).
- NFR5 Core is pure TypeScript, runs under Node, depends only on `zod`.
- NFR6 No `Date.now`, `Math.random` or `performance.now` in the core.

## Anti-overfitting acceptance (cross-cutting)
- AO1 No identifier, type, event or comment in `packages/core` uses application vocabulary (medicine, card, creature, table, voice, and similar). A lint check enforces a deny-list.
- AO2 The ghost use cases pass without modifying the core: physical chess, shelf inventory, escape game, museum label, chemistry cubes.
- AO3 IF a ghost use case requires a core change, THEN the core is corrected and the test is left as written.

## Fixture matrix (minimum)
| Camera | Markers |
|---|---|
| Fixed, overhead | Flat |
| Fixed, front | On a wall or shelf |
| Fixed, side | Tilted, grazing angles |
| Mobile (head) | Hand-held and rotated |
| Mobile (hand) | Faces of a cube, partly occluded |
