---
inclusion: always
---
# Tech stack

| Concern | Choice |
|---|---|
| Monorepo | pnpm workspaces (`pnpm -r`), no Turborepo/Nx |
| Language | TypeScript, `strict`, ESM |
| Build/dev | Vite |
| Unit tests | Vitest (core runs under plain Node) |
| Property tests | fast-check (tracker, frame changes, pose choice) |
| E2E | Playwright with Chrome fake camera (injected video) |
| Schemas | Zod. Generic schema in core; app-specific `data` schema supplied by the app |
| Detection | OpenCV.js, `ArucoDetector`, dictionary `DICT_4X4_50` by default (configurable, validated decision) |
| 3D (kit only) | Three.js. Beware OpenCV (x right, y down, z forward) vs Three.js (y up, z backward) |
| Architecture guard | dependency-cruiser |

## Core dependency policy
`packages/core` may depend only on `zod` (explicit allow-list in dependency-cruiser). No DOM, no `window`, no Three.js, no OpenCV, no Node-only APIs, no other npm package without a recorded decision.

## OpenCV.js facts (verified)
- Shipped artifact: npm `@techstark/opencv-js@5.0.0-release.1` (OpenCV 5.0.0, Apache-2.0), 13 MB, full build. Loaded only in the Web Worker (main bundle ~140 kB).
- Exposed and used: `aruco_ArucoDetector`, `aruco_DetectorParameters` (`cornerRefinementMethod = CORNER_REFINE_SUBPIX`), `aruco_RefineParameters`, `getPredefinedDictionary`, `Dictionary.generateImageMarker`, `aruco_CharucoBoard/Detector`, `calibrateCameraExtended`.
- NOT exposed: `solvePnPGeneric`, `cornerSubPix`, `undistortPoints`. Hence decision B: the core computes both IPPE pose candidates and undistortion itself (pure TS), checked against OpenCV 5.1 `solvePnPGeneric(SOLVEPNP_IPPE_SQUARE)` golden data (`packages/core/src/domain/pose/golden-ippe.json`).
- `module.exports` of the package is a Promise resolving to the runtime, and the runtime is thenable. Never `await import()` it; use `loadOpenCv()` (worker, static import) or `loadOpenCvNode()` (Node, `require`).
- Corner order TL, TR, BR, BL; pixel centres at integer coordinates (same convention as `project()` in the core).
- Open: a minimal custom build (core, imgproc, calib3d, objdetect) to cut the 13 MB; performance on Safari iOS (needs a real device).

## Commands
| Command | What |
|---|---|
| `pnpm check` | typecheck + lint + all tests (what the task hook runs) |
| `pnpm test`, `pnpm test:core`, `pnpm test:matrix`, `pnpm test:ghost` | Vitest suites |
| `pnpm lint` | dependency-cruiser + vocabulary deny-list + core purity + Power steering sync |
| `pnpm fixtures:update` | regenerate `fixtures/data/*.jsonl` from `fixtures/scenes/*.ts` |
| `pnpm replay <fixture.jsonl> <registry.json>` | print the events of a session |
| `pnpm e2e` | Playwright, Chrome fake camera, full browser chain |
| `pnpm mcp` | start the MCP server (stdio) |
| `pnpm --filter @tangible/devtools dev` | devtools page (camera, overlay, recorder, sheets) |
