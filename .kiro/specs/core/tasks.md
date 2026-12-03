# Core: Tasks

Order is by dependency. Each task ends with its tests passing. Ghost use cases are written before the detectors they exercise (test-first).

- [x] 1. Scaffold the monorepo
  - pnpm workspace, root `tsconfig`, Vitest, ESLint, `packages/core` empty with `index.ts`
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
  - [ ] 3.4 Golden test against numbers produced once with OpenCV
  - _Requirements: R3.1, R3.5_

- [ ] 4. Synthetic scene generator (`core/testing`)
  - Describe scene (camera path, objects, references, noise, occlusion windows), project to corners, write fixture
  - Fixture writer and reader types shared with `source-replay`
  - _Requirements: R12.2, R12.3_

- [ ] 5. Registry
  - [ ] 5.1 Zod generic schema, app `data` schema injection
  - [ ] 5.2 Cross-checks and agent-readable errors (`path, expected, received, hint`)
  - [ ] 5.3 Marker to object/reference resolution
  - _Requirements: R10_

- [ ] 6. Disambiguation, fusion, frames
  - [ ] 6.1 Time-consistent candidate choice with ambiguity score
  - [ ] 6.2 Multi-marker object fusion, pose from any visible face
  - [ ] 6.3 Frame graph and change of frame; no spurious motion on switch
  - [ ] 6.4 Property tests: consistency over a trajectory, frame change invertible
  - _Requirements: R3.2, R3.3, R4, R5_

- [ ] 7. Ports, clock, engine skeleton
  - Port interfaces, `VirtualClock`, `createTangible`, `step` and `tick`, event bus with deterministic order, presets as plain config
  - _Requirements: R1, R5.1, R12.1_

- [ ] 8. Write ghost use cases and the fixture matrix first (red tests)
  - [ ] 8.1 Five matrix fixtures (overhead flat, front wall, side grazing, head hand-held rotated, hand cube occluded)
  - [ ] 8.2 Five ghost cases with expectation files: chess, shelf inventory, escape game, museum label, chemistry cubes
  - [ ] 8.3 Determinism test: two runs give identical event JSON
  - _Requirements: AO2, AO3, R12.1_

- [ ] 9. Tracking and events (make the tests of task 8 pass)
  - [ ] 9.1 Presence: `appear`, `disappear`
  - [ ] 9.2 `focus` / `unfocus`
  - [ ] 9.3 `moved`, `rotated`, `tilted`
  - [ ] 9.4 `faceChanged`
  - [ ] 9.5 Surfaces: `liftedFrom` / `placedOn`
  - [ ] 9.6 Relations: `near` / `apart` with hysteresis, `enterZone` / `leaveZone`
  - [ ] 9.7 Mobile camera without reference: disable absolute detectors, expose families (R6)
  - _Requirements: R6, R7, R9_

- [ ] 10. Confidence, `uncertain`, `ambiguous`
  - Evidence model, monotonicity property tests, minimum confidence, ambiguity when several candidates conflict
  - _Requirements: R3.3, R7.8, R7.9, R8_

- [ ] 11. Rules
  - Declarative rule schema and evaluator, handlers via `on`
  - _Requirements: R11_

- [ ] 12. Performance guard
  - Node budget test for 20 markers per frame
  - _Requirements: NFR1_

- [ ] 13. Kit bricks needed to prove it in a browser (minimal, one task each)
  - [ ] 13.1 `source-replay`: JSONL player, recorder, assertions, CLI `pnpm replay`
  - [ ] 13.2 `source-browser`: OpenCV.js minimal build in a Web Worker, `ArucoDetector`, subpixel refinement, camera, mirror handling
  - [ ] 13.3 `devtools`: marker sheet generator (PDF), debug overlay, recording UI, ChArUco calibration
  - [ ] 13.4 `three`: pose anchoring with OpenCV to Three.js conversion test
  - [ ] 13.5 `motion-device`: DeviceOrientation to `MotionInput` (bonus)
  - _Requirements: R1.3, R2, R13_

- [ ] 14. Kiro tooling
  - [ ] 14.1 Enable hooks in `.kiro/hooks` once scripts exist
  - [ ] 14.2 `mcp` package: `generate_marker_sheet`, `register_object`, `validate_registry`, `run_replay`, `list_events`, `scaffold_app`
  - [ ] 14.3 `power/`: `plugin.json`, `skills/` (build an app, write a ghost test, add an adapter), `mcp.json`
  - [ ] 14.4 App spec template validated by scaffolding a throwaway app and replaying a fixture

- [ ] 15. Spikes to run early and record results in steering
  - OpenCV.js released artifact: `ArucoDetector` present, bundle size, ms per frame on a phone and Safari iOS
  - Focus and absolute events reliability with a moving camera
