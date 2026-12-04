---
name: add-detection-source
description: Add a new source of marker detections (camera, glasses bridge, video file, other detector) to Tangible as a DetectionInput adapter.
---

# Add a detection source

## Step 1: Implement the port
Create a kit package or a module inside the app. Implement `DetectionInput` from `@tangible/core`:
`subscribe(cb)`, `start()`, `stop()`. Each `DetectionFrame` carries `t` (ms), `intrinsics` (calibrated or estimated)
and markers with `id` and four pixel `corners` in ArucoDetector order (TL, TR, BR, BL), not undistorted. No pose.

## Step 2: Run the contract
In the adapter's test: `describe("my source", () => detectionInputContract(() => mySource(...)))`
(from `@tangible/source-replay/contract`).

## Step 3: Record a session
Wrap the source with `recordSource` and save a fixture; replay it with `pnpm replay <file> <registry.json>`. A fixture has one set of intrinsics: if `intrinsicsChanged()` returns true the source changed resolution mid-session and the recording is not faithful, so record again. Frames should carry finite corners and intrinsics; the core drops others, clamps `blur` to [0, 1] and drops a gravity sample that is not finite or has zero length. A source that can restart should make `start()` safe to call again (as `replaySource` does).

## Step 4: Do not touch the core
`pnpm lint` must stay green. The core never learns about a specific device.
