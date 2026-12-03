---
inclusion: fileMatch
fileMatchPattern: ["packages/core/**", "packages/source-*/**", "fixtures/**"]
---
# Camera and frames
Camera configuration = mobility (fixed | mobile) x reference (none | marker | gravity).
Presets are only configuration shortcuts, never code branches: `overhead`, `front`, `egocentric`, `handheld`.

Frames of computation: camera (always); reference (when visible); gravity (when a MotionInput exists).
- Reference visible: express poses in the reference frame. Otherwise camera frame.
- A reference is one or more fixed markers on ANY surface at ANY orientation (table, wall, shelf, door). It may define surfaces and 3D zones.
- Never assume "up" is world +Z or that markers lie flat. "Up" comes from the reference or from `MotionInput`.
- Frontal (selfie) camera: handle mirroring explicitly at the adapter/calibration level.
- Calibration: ChArUco board; fallback is a field-of-view estimate (lower confidence).
- Core code must not branch on preset names. Branch on mobility/reference capabilities only.
