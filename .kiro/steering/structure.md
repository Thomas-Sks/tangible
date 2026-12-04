---
inclusion: always
---
# Repository structure

```
packages/
  core/            pure TS, depends only on zod
    src/domain/      math, camera, pose (IPPE, observe, fuse), registry, events (types, catalog, confidence), rules, config
    src/ports/       in: detection-input, tangible-api · out: clock, registry-store
    src/application/ engine (pipeline), create-tangible, presets
    src/testing/     synthetic scenes (TS and JSON), fixtures (JSONL), runFixture, assertions, VirtualClock
  source-browser/  DetectionInput: camera + Web Worker + OpenCV.js ArucoDetector; systemClock; `mirrored` and muted-track status from the real track
  source-replay/   DetectionInput from a fixture (restartable `start()`), recorder (`intrinsicsChanged()`), contract test, CLI `pnpm replay`
  motion-device/   DeviceMotion -> MotionInput (gravity in the camera frame)
  three/           Three.js anchoring, OpenCV -> Three.js conversion, intrinsics -> camera
  devtools/        marker sheet PDF/SVG, debug overlay, debug-hud (T panel, R recorder for any app), live page, E2E
  source-phone/    phone rear camera -> WebRTC -> screen (MediaStream for source-browser); `iceServers` (STUN by default), `connectTimeoutMs`, `onStatus(status, detail?)`; local pairing relay
  mcp/             MCP server used by the Kiro Power (writes only under the real workspace root, symlinks resolved)
apps/              one folder per app (composition roots), created with scaffold_app
  talking-objects/ app 1: head camera, audio only; helper desk (products, stickers, pairing) + user app (announcer, voice)
  card-game/       app 2: Monster Mash, fixed camera, 3D, two players, phone-as-camera over WebRTC
fixtures/          scenes/ (matrix-*, ghost-*), data/ (generated JSONL), harness
power/             Kiro Power: plugin.json, mcp.json, skills/, dev.kiro/ (INSTRUCTIONS + synced steering)
infra/             optional AWS demo stack: CloudFront + S3 site, WebSocket pairing relay (card game), Talking Objects API (voice, shared lists)
scripts/           lint-core (vocabulary, purity), hook-run, sync-power, validate-registries
.kiro/             steering, specs, hooks, templates/app-spec
```
Not built yet as kit packages on purpose (YAGNI: promote only when a second app needs the same code): `speech`/audio (each app has its own: `card-game/src/sfx.ts`, `talking-objects/src/voice.ts`), `feedback`, `store-idb`, ChArUco calibration UI.

Conventions
- Layering is enforced by dependency-cruiser: `core` imports only `zod`; the other packages are the kit and never import `apps/`; apps import core and the kit.
- Package names `@tangible/<dir>`; apps `@tangible-app/<name>`. One `index.ts` public entry per package; no deep imports across packages (subpath exports only).
- File names kebab-case. Types PascalCase. Event names camelCase strings (`faceChanged`).
- Tests next to code as `*.test.ts`; replay fixtures only under `fixtures/` (or inside an app's own `src/`).
- An app is a composition root: registry + camera config + kit bricks + handlers. Output is injected (`Output` interface) so handlers are replay-testable.
