---
inclusion: fileMatch
fileMatchPattern: ["packages/core/**", "fixtures/**", ".kiro/specs/**"]
---
# Events: definitions and default thresholds
All thresholds are configurable. Every event carries `confidence` in [0,1] and a `t` from `Clock`.

| Event | Definition | Default |
|---|---|---|
| `appear` | seen in >= 3 of last 5 frames | 3/5 |
| `disappear` | absent longer than | 500 ms |
| `focus` / `unfocus` | marker area >= `minSize` (0.008 of the image) AND centre in the central zone (x and y in [0.25, 0.75]) AND (optional) within `maxDistance` AND held for `stableMs` | 300 ms / `unfocusMs` 300 ms |
| `moved` | displacement in stable frame, then stable | > 2 cm |
| `rotated` | `settled` (default): rotation > angleDeg, then still. `step`: one event per notch of twist about the object's own z axis, while turning (notch reached at 75 %). Payload has signed `twistDeg` | > 15 deg |
| `tilted` | inclination vs reference or gravity | configurable |
| `faceChanged(from,to)` | visible face of a multi-marker object changes | - |
| `liftedFrom(surface)` / `placedOn(surface)` | object leaves / joins a reference surface (any orientation) | stable 300 ms |
| `near` / `apart` | 3D distance with hysteresis. A near pair whose member disappears ends with `apart` (distance `Infinity`) | configurable pair of thresholds |
| `enterZone` / `leaveZone` | 3D volume defined relative to a reference | - |
| `uncertain` | confidence below `confidence.min` (0.4) for the event that was about to fire | cooldown 1000 ms |
| `ambiguous` | several valid interpretations: several objects in `focus`, or pose ambiguity above `confidence.ambiguityLimit` (0.6) | - |

Confidence decreases with grazing angle, small apparent size, blur, instability. The planar pose ambiguity (two possible tilts) lowers only the confidence of rotation events (`rotated`, `tilted`); position events and the snapshot confidence ignore it.
Never emit an event you are not sure of: emit `uncertain` or `ambiguous`.
Uncertain behaviour (verified in `engine.ts` `gate()`): every event is gated by `confidence.min` (0.4), `appear` included. A dim object does not appear: the engine emits `uncertain` with `about: "appear"` and retries on later frames. At most one `uncertain` or `ambiguous` per event name and object every `confidence.uncertainCooldownMs` (1000 ms). Pose ambiguity only affects `rotated` and `tilted`: when it is above `ambiguityLimit` they emit `ambiguous` (`reason: "pose-ambiguity"`) instead of `uncertain`. Estimated intrinsics cap confidence at 0.7 (`estimatedIntrinsicsCap`), see `app-building.md`.
Absolute events (`moved`, `liftedFrom`, `placedOn`) are disabled when the camera is mobile and no reference is visible. Relative events stay on.
Mobile camera without a reference, `rotated` is the turn about the object's own z axis only, and, in `settled` mode, its baseline is taken at the first stable frame (never while the head is still moving). `step` mode has no such baseline: it accumulates the twist frame to frame.
- With gravity (`handheld`, or any source sending motion): measured against gravity, so head turns and tilts never count. An object lying flat (within 25 degrees) cannot be told apart from the head turning about the vertical: no `rotated` is emitted.
- Without gravity (`egocentric`): two cases are physically unobservable with one camera and are reported as twists: tilting the head sideways in front of an object facing the camera, and turning the head above an object lying flat. Apps that care add a reference marker, a gravity source, or raise `rotated.angleDeg`.
Timing: frames carry their capture time and arrive later (detection latency). Only when a `clock` is passed to `createTangible`, time-driven checks (`unfocus`, `disappear`) subtract the recent pipeline latency from the clock (the maximum lag `clock.now() - frame.t` over the last 15 frames, capped at 1000 ms), so a slow pipeline does not end focus on a held object. Replay has zero latency: same events.
App handlers are isolated: one that throws does not stop the others, the pose stream or later frames (`onError` option, default rethrows asynchronously).
Surfaces and zones belong to a reference, so `placedOn`, `liftedFrom`, `enterZone`, `leaveZone` are only evaluated while that reference is known. Fixed camera: a hidden reference keeps its last pose for `continuity.reappearMs` (2000 ms), evaluation continues and the snapshot `references[].visible` stays true; after that the frame falls back to the camera. Mobile camera: no hold, evaluation stops at once and absolute events turn off.
Stability = the object stayed within `stable.radius` (12 mm) and `stable.rotDeg` (6°) of its current pose for `stable.ms` (300 ms).
Continuity (`continuity.reappearMs`, 2 s): an object that reappears soon after `disappear` keeps its history. A different face emits `faceChanged`. A turn made while it was hidden emits `rotated` only if the same face is visible again and the frame is not a mobile camera without a reference. Real hands hide objects while turning or flipping them.
Rotation step mode (`thresholds: { rotated: { mode: "step", angleDeg: <notch size> } }`):
- `angleDeg` is the notch spacing (30 for a volume knob, 90 for quarter turns). The core default of 15 applies to settled mode.
- One event per notch, emitted while the object is still turning. A notch is reached at `rotated.notchAt` × spacing (default 0.75), and the hysteresis means jitter smaller than about a quarter of the spacing never steps.
- `twistDeg` is signed about the object's own z axis (the marker normal, toward the camera): positive = counter-clockwise as seen by the camera.
Machine-readable catalogue: `EVENT_CATALOG` in `packages/core/src/domain/events/catalog.ts` (also served by the MCP tool `list_events`).
