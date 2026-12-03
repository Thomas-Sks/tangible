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
| `rotated` | rotation around the object's own axis, any spatial orientation | > 15 deg |
| `tilted` | inclination vs reference or gravity | configurable |
| `faceChanged(from,to)` | visible face of a multi-marker object changes | - |
| `liftedFrom(surface)` / `placedOn(surface)` | object leaves / joins a reference surface (any orientation) | stable 300 ms |
| `near` / `apart` | 3D distance with hysteresis | configurable pair of thresholds |
| `enterZone` / `leaveZone` | 3D volume defined relative to a reference | - |
| `uncertain` | confidence too low | - |
| `ambiguous` | several valid interpretations (e.g. several objects in `focus`) | - |

Confidence decreases with grazing angle, small apparent size, blur, instability.
Never emit an event you are not sure of: emit `uncertain` or `ambiguous`.
Absolute events (`moved`, `liftedFrom`, `placedOn`) are disabled when the camera is mobile and no reference is visible. Relative events stay on.
