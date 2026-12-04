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
| `moved` | displacement in stable frame, then stable. Needs `worldFrame` | > 2 cm |
| `rotated` | `settled` (default): rotation > angleDeg, then still. `step`: one event per notch of twist about the object's own z axis, while turning (notch reached at 75 %). Payload has signed `twistDeg` | > 15 deg |
| `tilted` | inclination vs reference or gravity. Needs `up` | configurable |
| `faceChanged(from,to)` | the dominant VISIBLE face of a multi-marker object (`ObjectState.face`: the best seen, not necessarily the one on top) changes | `faceChanged.stableMs` 200 ms |
| `upFaceChanged(from,to)` | the face pointing UP (`ObjectState.upFace`: reference z axis, else gravity) changes and holds. Needs `up`. Never emitted while up is unknown | `faceChanged.stableMs` 200 ms |
| `liftedFrom(surface)` / `placedOn(surface)` | object leaves / joins a reference surface (any orientation). Needs `reference` | stable 300 ms |
| `near` / `apart` | 3D distance with hysteresis. A near pair whose member disappears ends with `apart` (distance `Infinity`) | configurable pair of thresholds |
| `enterZone` / `leaveZone` | 3D volume defined relative to a reference. Needs `reference` | `zone.stableMs` 150 ms |
| `uncertain` | `reason: "low-confidence"`: confidence below `confidence.min` (0.4) for the event that was about to fire. `reason: "unobservable"`: the camera set-up cannot tell what happened (see below) | cooldown 1000 ms |
| `ambiguous` | several valid interpretations: several objects in `focus` (`several-objects`), or pose ambiguity too high to decide (`pose-ambiguity`) | - |

## What each event needs (`EVENT_CATALOG[name].requires`)
One definition, in `packages/core/src/domain/events/catalog.ts`; the engine gates on exactly this (`live()` in `engine.ts`).
| `requires` | Events | Holds when |
|---|---|---|
| `none` | `appear`, `disappear`, `focus`, `unfocus`, `rotated`, `faceChanged`, `near`, `apart`, `uncertain`, `ambiguous` | always |
| `worldFrame` | `moved` | the camera is fixed, or a reference is visible (a mobile camera with no visible reference has no world frame) |
| `reference` | `placedOn`, `liftedFrom`, `enterZone`, `leaveZone` | a reference is visible, or held for up to `continuity.reappearMs` (2000 ms) with a fixed camera. A fixed camera that sees no reference does not satisfy it |
| `up` | `tilted`, `upFaceChanged` | a reference is visible or held (its z axis is up), or a gravity sample arrived |
`ABSOLUTE_EVENTS` = `moved`, `placedOn`, `liftedFrom`, `enterZone`, `leaveZone`. `REFERENCE_EVENTS` = `placedOn`, `liftedFrom`, `enterZone`, `leaveZone` (the absolute events defined by a reference's surfaces and zones). Both are exported by `@tangible/core`. `PoseSnapshot.absoluteEvents` and `enabledEventFamilies().absolute` report the `worldFrame` condition; whether a reference is usable is `PoseSnapshot.references[].visible` (true for a held reference too).

Confidence decreases with grazing angle, small apparent size, blur, instability. The planar pose ambiguity (two possible tilts) lowers only the confidence of rotation events (`rotated`, `tilted`); position events and the snapshot confidence ignore it.
Never emit an event you are not sure of: emit `uncertain` or `ambiguous`.
Uncertain behaviour (verified in `engine.ts` `gate()`): every event is gated by `confidence.min` (0.4), `appear` included. A dim object does not appear: the engine emits `uncertain` with `about: "appear"` (reason `low-confidence`) and retries on later frames. At most one `uncertain` or `ambiguous` per event name and object every `confidence.uncertainCooldownMs` (1000 ms). When a gated event fails with pose ambiguity above `ambiguityLimit`, the engine emits `ambiguous` (`reason: "pose-ambiguity"`) instead of `uncertain`. Estimated intrinsics cap confidence at 0.7 (`estimatedIntrinsicsCap`), see `app-building.md`.
Pose ambiguity above half of `ambiguityLimit` (0.3): `rotated` measures only the twist about the marker normal, because the planar ambiguity is a tilt ambiguity. When the full rotation would have crossed `rotated.angleDeg` but the twist did not, the engine emits `ambiguous` about `rotated` (`pose-ambiguity`). When the inclination change crosses `tilted.angleDeg`, it emits `ambiguous` about `tilted` instead of `tilted`. Both obey the cooldown above.
Mobile camera, no visible reference (the `reference` field of `CameraConfig` is not read; this depends on the data):
- `moved`, `placedOn`, `liftedFrom`, `enterZone`, `leaveZone` are off. Relative events stay on.
- `rotated` (settled mode) takes its baseline at the first stable frame (never while the head is moving). A twist counts only when it cannot be the head: the twist is measured against gravity when gravity samples exist and the object is not lying flat (horizontal share of gravity in the object frame at least 0.42, so more than about 25 degrees from flat), or another visible object kept its camera-frame orientation (within half of `rotated.angleDeg`) since the baseline. Otherwise the engine emits `uncertain` about `rotated` with `reason: "unobservable"` and retakes the baseline. Step mode applies the same test per step; an unattributable twist is accumulated apart and emits one `uncertain` when it exceeds `rotated.notchAt` times the notch spacing.
- With gravity, an object lying flat that turns: `uncertain` about `rotated` (unobservable), unless another visible object proves the camera did not turn. Apps that care add a reference marker, a gravity source, a second visible object, or raise `rotated.angleDeg`.
- `tilted` and `upFaceChanged` need an up: a reference or a gravity sample.
`ObjectState.face` is the best-seen face, not necessarily the top one. `ObjectState.upFace` is the face whose normal points most upward (reference z axis when a reference is visible or held, else gravity). It is `null` when up is unknown (mobile camera, no reference, no gravity), when the object is not visible, when it has a single face, or when two faces are about equally upward (resting on an edge: the margin is 0.1 of the vertical component). `upFaceChanged { object, from, to }` fires when `upFace` changed and held for `faceChanged.stableMs`, or when the object reappears within `continuity.reappearMs` with another face up. It is never emitted while up is unknown. When the visible face changes on a mobile camera with no known up, the engine emits `faceChanged` and `uncertain` about `upFaceChanged` (`unobservable`).
Planar solution switch: when accumulated evidence makes a marker (or a reference) switch to its other planar solution, the orientation jumps although nothing moved. The engine drops the affected baselines and retakes them at the next stable frame, so a switch never produces `rotated` or `tilted`.
Timing: frames carry their capture time and arrive later (detection latency). Only when a `clock` is passed to `createTangible`, time-driven checks (`unfocus`, `disappear`) subtract the recent pipeline latency from the clock (the maximum lag `clock.now() - frame.t` over the last 15 frames, capped at 1000 ms), so a slow pipeline does not end focus on a held object. Replay has zero latency: same events. The `disappear` and `unfocus` delays are never shorter than 1.5 times the median of the last 9 frame intervals, so a source slower than the configured delay (3 fps against a 300 ms `unfocusMs`) does not lose the object between two frames. Frame time only: replay gives the same events.
Input sanitising: `blur` is clamped to [0, 1] (NaN becomes 0). A gravity sample that is not three finite numbers, or has zero length, is dropped and the previous one stays.
App handlers are isolated: one that throws does not stop the others, the pose stream or later frames. Default: `console.error("[tangible] handler error", error)` and the error is kept; `tangible.errors()` returns the last 50. The `onError` option replaces the console report (the error is still kept); `onError: (e) => { throw e }` makes handler errors fatal in tests.
Surfaces and zones belong to a reference, so `placedOn`, `liftedFrom`, `enterZone`, `leaveZone` are only evaluated while a reference is known. Fixed camera: a hidden reference keeps its last pose for `continuity.reappearMs` (2000 ms), evaluation continues and the snapshot `references[].visible` stays true; after that the frame falls back to the camera. Mobile camera: no hold, evaluation stops at once and those events turn off; the per-reference baselines of an object are kept for `continuity.reappearMs`, so a move made while the reference was hidden is still a move when it returns.
Threshold validation: `createTangible` and `mergeThresholds` throw on unknown keys and impossible values, naming the path (for example `thresholds.apear: unknown key`). Besides per-field bounds (see `config-schema.ts`), cross-checks: `appear.minFrames <= appear.ofLast`; `near.apart > near.near`; each `focus.zone` axis `[lo, hi]` with `lo < hi`; `confidence.ramps.sidePx` and `.cosGrazing` `[a, b]` with `a < b`.
Stability = the object stayed within `stable.radius` (12 mm) and `stable.rotDeg` (6°) of its current pose for `stable.ms` (300 ms).
Continuity (`continuity.reappearMs`, 2 s): an object that reappears soon after `disappear` keeps its history. A different face emits `faceChanged`. A turn made while it was hidden emits `rotated` only if the same face is visible again and the frame is not a mobile camera without a reference. A different top face emits `upFaceChanged` when up is known. Real hands hide objects while turning or flipping them.
Rotation step mode (`thresholds: { rotated: { mode: "step", angleDeg: <notch size> } }`):
- `angleDeg` is the notch spacing (30 for a volume knob, 90 for quarter turns). The core default of 15 applies to settled mode.
- One event per notch, emitted while the object is still turning. A notch is reached at `rotated.notchAt` × spacing (default 0.75), and the hysteresis means jitter smaller than about a quarter of the spacing never steps.
- `twistDeg` is signed about the object's own z axis (the marker normal, toward the camera): positive = counter-clockwise as seen by the camera.
Machine-readable catalogue: `EVENT_CATALOG` in `packages/core/src/domain/events/catalog.ts` (also served by the MCP tool `list_events`).
