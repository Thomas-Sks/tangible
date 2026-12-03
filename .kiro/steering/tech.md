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

## Verified facts about OpenCV.js (checked against opencv 4.x `platforms/js/opencv_js.config.py`)
- `aruco_ArucoDetector` (detectMarkers, setDictionary, setDetectorParameters), `aruco_DetectorParameters`, `getPredefinedDictionary`, `generateImageMarker`, `aruco_CharucoDetector/CharucoBoard`, `calibrateCameraExtended`, `solvePnP`, `solvePnPRansac`, `solvePnPRefineLM`, `Rodrigues`, `projectPoints`, `undistort` are exposed in the default whitelist.
- **NOT exposed by default:** `solvePnPGeneric` (needed for the 2 IPPE solutions) and `cornerSubPix`. Subpixel corners are available through `DetectorParameters.cornerRefinementMethod`. See the open decision on pose candidates in the core spec.
- Everything is on the 4.x branch config; confirm against the exact released `opencv.js` artifact we ship.

## Commands (once scaffolded)
`pnpm test` (all), `pnpm --filter @tangible/core test`, `pnpm lint:arch` (dependency-cruiser), `pnpm replay <fixture>`.
