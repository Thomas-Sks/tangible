# Core: Tasks

Order is by dependency. Each task ends with its tests passing. Ghost use cases are written before the detectors they exercise (test-first).

- [x] 1. Scaffold the monorepo
  - pnpm workspace, root `tsconfig`, Vitest, `packages/core` empty with `index.ts`
  - dependency-cruiser config: core may import only `zod`; no kit, no app, no DOM globals; scripts `lint:arch`, `test`
  - Vocabulary deny-list script `lint:vocab` (AO1)
  - _Requirements: NFR5, AO1_

- [x] 2. Math and camera foundations
  - [x] 2.1 vec3, quat, mat3, rigid transform (compose, invert), seeded PRNG
  - [x] 2.2 One Euro filter
  - [x] 2.3 Intrinsics, projection, undistort (radial + tangential), apparent size
  - [x] 2.4 Property tests: transform inverse, project/undistort round trip
  - _Requirements: R3.4, R12.3, NFR6_

- [x] 3. Marker pose (IPPE square)
  - [x] 3.1 Normalised DLT homography from 4 corners
  - [x] 3.2 Two pose candidates with reprojection errors
  - [x] 3.3 Property test: ground-truth recovery over random poses, noise levels, grazing angles
  - [x] 3.4 Golden test against numbers produced once with OpenCV
  - _Requirements: R3.1, R3.5_

- [x] 4. Synthetic scene generator (`core/testing`)
  - Describe scene (camera path, objects, references, noise, occlusion windows), project to corners, write fixture
  - Fixture writer and reader types shared with `source-replay`
  - _Requirements: R12.2, R12.3_

- [x] 5. Registry
  - [x] 5.1 Zod generic schema, app `data` schema injection
  - [x] 5.2 Cross-checks and agent-readable errors (`path, expected, received, hint`)
  - [x] 5.3 Marker to object/reference resolution
  - _Requirements: R10_

- [x] 6. Disambiguation, fusion, frames
  - [x] 6.1 Time-consistent candidate choice with ambiguity score
  - [x] 6.2 Multi-marker object fusion, pose from any visible face
  - [x] 6.3 Frame graph and change of frame; no spurious motion on switch
  - [x] 6.4 Property tests: consistency over a trajectory, frame change invertible
  - _Requirements: R3.2, R3.3, R4, R5_

- [x] 7. Ports, clock, engine skeleton
  - Port interfaces, `VirtualClock`, `createTangible`, `step` and `tick`, event bus with deterministic order, presets as plain config
  - _Requirements: R1, R5.1, R12.1_

- [x] 8. Write ghost use cases and the fixture matrix first (red tests)
  - [x] 8.1 Five matrix fixtures (overhead flat, front wall, side grazing, head hand-held rotated, hand cube occluded)
  - [x] 8.2 Five ghost cases with expectation files: chess, shelf inventory, escape game, museum label, chemistry cubes
  - [x] 8.3 Determinism test: two runs give identical event JSON
  - _Requirements: AO2, AO3, R12.1_

- [x] 9. Tracking and events (make the tests of task 8 pass)
  - [x] 9.1 Presence: `appear`, `disappear`
  - [x] 9.2 `focus` / `unfocus`
  - [x] 9.3 `moved`, `rotated`, `tilted`
  - [x] 9.4 `faceChanged`
  - [x] 9.5 Surfaces: `liftedFrom` / `placedOn`
  - [x] 9.6 Relations: `near` / `apart` with hysteresis, `enterZone` / `leaveZone`
  - [x] 9.7 Mobile camera without reference: disable absolute detectors, expose families (R6)
  - _Requirements: R6, R7, R9_

- [x] 10. Confidence, `uncertain`, `ambiguous`
  - Evidence model, monotonicity property tests, minimum confidence, ambiguity when several candidates conflict
  - _Requirements: R3.3, R7.8, R7.9, R8_

- [x] 11. Rules
  - Declarative rule schema and evaluator, handlers via `on`
  - _Requirements: R11_

- [x] 12. Performance guard
  - Node budget test for 20 markers per frame
  - _Requirements: NFR1_

- [x] 13. Kit bricks needed to prove it in a browser (minimal, one task each)
  - [x] 13.1 `source-replay`: JSONL player, recorder, assertions, CLI `pnpm replay`
  - [x] 13.2 `source-browser`: OpenCV.js (full npm build, minimal build NOT done) in a Web Worker, `ArucoDetector`, subpixel refinement, camera, mirror handling
  - [ ] 13.3 `devtools`: marker sheet generator (PDF), debug overlay, recording UI done; ChArUco calibration NOT done (bonus; FOV estimate is the fallback)
  - [x] 13.4 `three`: pose anchoring with OpenCV to Three.js conversion test
  - [x] 13.5 `motion-device`: DeviceOrientation to `MotionInput` (bonus)
  - _Requirements: R1.3, R2, R13_

- [x] 14. Kiro tooling
  - [x] 14.1 Enable hooks in `.kiro/hooks` once scripts exist
  - [x] 14.2 `mcp` package: `generate_marker_sheet`, `register_object`, `validate_registry`, `run_replay`, `list_events`, `scaffold_app`
  - [x] 14.3 `power/`: `plugin.json`, `skills/` (build an app, write a ghost test, add an adapter), `mcp.json`
  - [x] 14.4 App spec template validated by scaffolding a throwaway app and replaying a fixture

- [ ] 15. Spikes to run early and record results in steering
  - [x] OpenCV.js released artifact: `ArucoDetector` present, 13 MB bundle (recorded in tech.md)
  - [ ] ms per frame on a mid-range phone and Safari iOS (needs a real device)
  - [x] Focus and absolute events with a moving camera, on synthetic scenes (matrix-head-held, ghost-museum)
  - [ ] Same with real recordings

- [x] 17. Lessons from playtests: realism in synthetic scenes, continuity across short losses (faceChanged, rotated), rotated step mode with twistDeg, apart on disappear, held last pose in snapshots, three holdMs, devtools debug-hud; ghost-dial added; card-game workarounds removed
- [x] 16. Added during implementation
  - JSON scene format (`sceneFromJson`) so agents create fixtures without code (MCP `synthesize_fixture`)
  - `EVENT_CATALOG` (machine-readable event docs, MCP `list_events`)
  - `detectionInputContract` shared adapter contract
  - Playwright E2E with Chrome fake camera: camera -> worker -> OpenCV.js -> core events
