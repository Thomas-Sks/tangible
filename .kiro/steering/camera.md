---
inclusion: fileMatch
fileMatchPattern: ["packages/core/**", "packages/source-*/**", "fixtures/**"]
---
# Camera and frames
Camera configuration = `mobility` (fixed | mobile) and `reference` (none | marker | gravity). Only `mobility` is read by the engine. `reference` is descriptive: it documents the set-up and promises nothing. What is observable is derived from the data every frame: whether a reference marker is visible (or held), and whether gravity samples arrive.
Presets are only configuration shortcuts, never code branches: `overhead`, `front` (fixed, marker), `egocentric` (mobile, none), `handheld` (mobile, gravity; behaves like `egocentric` unless motion samples arrive).

Frames of computation: camera (always); reference (when visible); gravity (when gravity samples arrive, from a `MotionInput` or `frame.motion`).
- Reference visible: express poses in the reference frame. Otherwise camera frame. A fixed camera also keeps a hidden reference for `continuity.reappearMs` (2000 ms); a mobile camera does not.
- What each event needs (`EVENT_CATALOG[name].requires`): `none`; `worldFrame` (`moved`: fixed camera, or a reference visible); `reference` (`placedOn`, `liftedFrom`, `enterZone`, `leaveZone`: a reference visible, or held with a fixed camera); `up` (`tilted`, `upFaceChanged`: reference z or gravity). Detail in `events.md`.
- A reference is one or more fixed markers on ANY surface at ANY orientation (table, wall, shelf, door). It may define surfaces and 3D zones.
- Never assume "up" is world +Z or that markers lie flat. "Up" comes from the reference or from `MotionInput`.
- Frontal (selfie) camera: handle mirroring explicitly at the adapter/calibration level. `browserCamera().mirrored` comes from the track settings of the camera actually opened (then its label), and falls back on the requested `facingMode`; detections are never mirrored. A muted video track puts the camera in status `paused` ("Camera muted").
- Calibration: a ChArUco calibration UI is not built. `browserCamera` uses a field-of-view estimate (`source: "estimated"`, confidence capped at 0.7) unless given exact intrinsics.
- Core code must not branch on preset names or read `CameraConfig.reference`. It branches on `mobility` and on what the data shows (reference visible or held, gravity available).
