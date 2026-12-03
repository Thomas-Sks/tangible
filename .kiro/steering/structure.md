---
inclusion: always
---
# Repository structure

```
packages/
  core/            pure TS. src/{domain, ports/in, ports/out, application}
  source-browser/  camera + Web Worker + OpenCV.js  (DetectionInput adapter)
  source-replay/   player, recorder, format, test assertions
  motion-device/   DeviceOrientation -> MotionInput
  three/           3D anchoring on the pose stream
  speech/  feedback/  store-idb/
  devtools/        marker sheet PDF generator, calibration, debug overlay, recorder UI
  mcp/             MCP server (Node) used by the Kiro Power
apps/              (empty for now: apps come after the skeleton)
fixtures/          replay sessions (camera x marker matrix) + ghost use cases
power/             Kiro Power (plugin.json, skills/, mcp.json)
.kiro/{steering,specs,hooks}
```

Conventions
- Package names `@tangible/<dir>`. One `index.ts` public entry per package; no deep imports across packages.
- File names kebab-case. Types PascalCase. Event names camelCase strings (`faceChanged`).
- Tests next to code as `*.test.ts`; replay fixtures only under `fixtures/`.
- An app is a composition root: registry + camera config + kit bricks + handlers. Nothing else.
