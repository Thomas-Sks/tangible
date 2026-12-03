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
| `focus` / `unfocus` | large apparent size AND in the central image zone AND stable | 300 ms |
| `moved` | displacement in stable frame, then stable | > 2 cm |
| `rotated` | `settled` (default): rotation > angleDeg, then still. `step`: one event per notch of twist about the object's own z axis, while turning (notch reached at 75 %). Payload has signed `twistDeg` | > 15 deg |
| `tilted` | inclination vs reference or gravity | configurable |
| `faceChanged(from,to)` | visible face of a multi-marker object changes | - |
| `liftedFrom(surface)` / `placedOn(surface)` | object leaves / joins a reference surface (any orientation) | stable 300 ms |
| `near` / `apart` | 3D distance with hysteresis. A near pair whose member disappears ends with `apart` (distance `Infinity`) | configurable pair of thresholds |
| `enterZone` / `leaveZone` | 3D volume defined relative to a reference | - |
| `uncertain` | confidence too low | - |
| `ambiguous` | several valid interpretations (e.g. several objects in `focus`) | - |

Confidence decreases with grazing angle, small apparent size, blur, instability. The planar pose ambiguity (two possible tilts) lowers only the confidence of rotation events (`rotated`, `tilted`); position events and the snapshot confidence ignore it.
Never emit an event you are not sure of: emit `uncertain` or `ambiguous`.
Absolute events (`moved`, `liftedFrom`, `placedOn`) are disabled when the camera is mobile and no reference is visible. Relative events stay on.
Surfaces and zones belong to a reference, so `placedOn`, `liftedFrom`, `enterZone`, `leaveZone` are only evaluated while that reference is visible.
Stability = the object stayed within `stable.radius` (12 mm) and `stable.rotDeg` (6°) of its current pose for `stable.ms` (300 ms).
Continuity (`continuity.reappearMs`, 2 s): an object that reappears soon after `disappear` keeps its history. A different face emits `faceChanged`, and a turn made while it was hidden emits `rotated`. Real hands hide objects while turning or flipping them.
Rotation step mode (`thresholds: { rotated: { mode: "step", angleDeg: <notch size> } }`):
- `angleDeg` is the notch spacing (30 for a volume knob, 90 for quarter turns). The core default of 15 applies to settled mode.
- One event per notch, emitted while the object is still turning. A notch is reached at `rotated.notchAt` × spacing (default 0.75), and the hysteresis means jitter smaller than about a quarter of the spacing never steps.
- `twistDeg` is signed about the object's own z axis (the marker normal, toward the camera): positive = counter-clockwise as seen by the camera.
Machine-readable catalogue: `EVENT_CATALOG` in `packages/core/src/domain/events/catalog.ts` (also served by the MCP tool `list_events`).
