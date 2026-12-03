# Talking Objects: Design

The app is a composition root: registry + `egocentric` camera + a source + speech/earcons + handlers. The core is not modified, except the open proposal in requirements.md.

## 1. Glasses facts (verified on Meta developer docs)
Sources: [streaming](https://wearables.developer.meta.com/docs/develop/dat/streaming), [stream processing](https://wearables.developer.meta.com/docs/develop/dat/camera-stream-processing/), [Android SDK](https://github.com/meta/meta-wearables-dat-android). Content was rephrased for compliance with licensing restrictions.

- The Device Access Toolkit is a native SDK for iOS 17.2+ and Android 10+. It is in developer preview: you can test on your own glasses and share with test users, but you cannot publish. The Android packages are on Maven Central (`com.meta.wearable`, 1.1.0). A MockDevice kit and a MockDevice MCP server simulate glasses without hardware.
- Stream sizes are 720 x 1280, 504 x 896 or 360 x 640, in portrait 9:16. Frame rates are 2, 7, 15, 24 or 30 fps. Over Bluetooth Classic the glasses lower the resolution first, then the frame rate, but never below 15 fps.
- Frames are cropped to 9:16, already corrected for lens distortion, stabilized, and HEVC-compressed. Lower requested settings can give a cleaner image.
- The SDK gives no intrinsics. You calibrate on stream frames with a pinhole model (no distortion), holding the glasses still because stabilization moves the image. Calibrate each model, and scale fx, fy, cx and cy by the frame width ratio when the resolution drops.
- Stabilization moves the image relative to head motion. This does not matter here: `focus` uses image size, image position and stability, not head motion.

Consequences:
- Request 504 x 896 at 24 fps. Read the real frame size on every frame.
- Use intrinsics with `dist: []` and `source: "calibrated"` after a one-time calibration per glasses model. Before that, use a field-of-view estimate (confidence is capped).
- Markers: 5 cm, one per face of the pack. That is about 50 px at 40 cm on the medium stream (estimate, to be confirmed by the spike).

## 2. Architecture
```
Meta glasses ──BT──> native bridge (apps/talking-objects/bridge-android)
                       DAT stream (YUV) -> OpenCV Android ArucoDetector (DICT_4X4_50, subpixel)
                       -> JSON { t, width, height, markers:[{id, corners}] } (~200 bytes/frame)
                       -> WebView.postMessage
                     WebView hosts the PWA (same build as the phone version)
                       glassesSource(): DetectionInput   <- the only glasses-specific code in TypeScript
                       createTangible({ registry, camera: preset("egocentric"), source })
                       handlers -> speech + earcons -> phone audio -> glasses speakers (Bluetooth)
Plan B: phone camera -> browserCamera() -> the same PWA, no bridge.
```
Why detection runs natively, not in the WebView: a 504 x 896 RGBA frame is 1.8 MB. At 24 fps that is about 43 MB/s through a JS bridge, which is not realistic. Corners are about 200 bytes per frame. It is still OpenCV's `ArucoDetector`, so detection is not reimplemented. The core still computes the pose from corners, as in decision B.

## 3. Modules (all under `apps/talking-objects/src`)
| Module | Role |
|---|---|
| `registry.ts` | Builds the 25 two-marker slots; merges stored labels as `data` |
| `data.ts` | Zod schema `{ label, note?, barcode?, createdAt }` |
| `store.ts` | IndexedDB persistence, export and import (JSON file) |
| `sources/glasses.ts` | `DetectionInput` from bridge messages; intrinsics from the calibration table scaled by width |
| `announcer.ts` | Pure state machine: events in, utterances out (V1–V6). No DOM, so it is replay-testable |
| `speech.ts` | `speechSynthesis` queue, interruptible, rate and voice settings, `aria-live` mirror |
| `earcons.ts` | Web Audio tones for listening, lost camera and confirmation |
| `labelling.ts` | Labelling flow state machine (L1–L5) |
| `phrases.ts` | All user-facing text in one place (English; other languages can be added) |
| `main.ts` | Composition root and screens |

Handlers reach the outside only through an injected `Output { say(text, priority), earcon(kind) }`, as in the scaffold.

## 4. Announcer state machine
- State per slot: `lastAnnouncedT`, `lastUnfocusT`.
- `focus(slot, c)`: if `c < announceMin`, apply the "not recognised" path with a rate limit. Otherwise, if the slot is unlabelled, say "Unlabelled box". Otherwise announce, unless it was announced less than `repeatMs` ago and has not been out of focus for 1 s.
- `ambiguous(about: focus, objects)`: cancel any pending announcement, then list the labels.
- `uncertain`: "Non reconnu" path with a 3 s rate limit.
- Pending speech is cancelled on `unfocus` of the slot being announced, so the app never finishes a name for something no longer held. The note is dropped, the name is kept.

## 5. Core thresholds used (app configuration)
- `focus.minSize`: lower it for the glasses (a 5 cm marker at 40 cm is about 0.0055 of a 504 x 896 frame). The default 0.008 suits the phone. Exact values come from the spike.
- `focus.zone`: the central 60 % (head pointing is less precise than a phone).
- `confidence.min`: keep the core default. The app adds its own stricter `announceMin`.

## 6. Screens (minimal, screen-reader first)
1. First launch: the disclaimer (S1), then camera choice (glasses or phone strap).
2. Use: one large "Pause / Resume" button, the last announcement as text, and the camera status.
3. Labelling: guided by voice and text, with one text field and Confirm / Retry buttons.
4. Labels list: name, note, edit, delete, export and import.
5. Settings: speech rate, voice, `announceMin`, phone or glasses.

## 7. Tests
- Replay scenes (JSON, `sceneFromJson`) for every item in the "Replay tests" list of requirements.md, run through `announcer` with a fake `Output`.
- Unit tests for `labelling.ts` (confirm, overwrite, cancel).
- A contract test for `glassesSource` with recorded bridge messages.
- Accessibility: axe-core in Playwright on every screen, plus a keyboard-only path test.
- Manual: VoiceOver and TalkBack runs, and a real pack at 30, 40 and 50 cm with the glasses and with the strap.

## 8. Risks
| Risk | Answer |
|---|---|
| HEVC compression blurs small markers | Request 504 x 896 at 24 fps or lower; use 5 cm markers; `uncertain` tells the user to come closer |
| Developer-preview limits | Plan B (phone strap) runs the same PWA; the demo can switch live |
| Speech overlaps the screen reader | Short utterances; pause on user interaction (A4) |
| Unknown glasses field of view | Calibration session (ChArUco or board) once per model; FOV estimate until then |
