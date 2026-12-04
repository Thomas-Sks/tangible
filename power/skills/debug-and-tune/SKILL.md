---
name: debug-and-tune
description: Find out why a Tangible event did not fire or fired wrongly, tune the thresholds that matter, and keep the real session as a regression test.
---

# Debug and tune an event

Use this when an event is missing, late, doubled or wrong in a real session. Work from a recording, not from guesses: the same fixture always gives the same events.

## Step 1: Record the real session
- In any app that mounts the debug HUD: press `T` for the panel (per object: seen or held, face, confidence), press `R` to start recording and `R` again to download a JSONL fixture.
- Or use the devtools page (`pnpm --filter @tangible/devtools dev`): camera, overlay and recorder.
- Reproduce the problem on purpose, with a few seconds of calm before and after.
- Keep the registry and camera config the app used. The fixture header carries the intrinsics and camera.

## Step 2: Replay it
- `pnpm replay <fixture.jsonl> <registry.json>` prints the events (`--json` for machine output).
- The devtools page replays a recording in real time (same events as a fast run).
- Compare with what you expected. If the events differ from the live app, check the thresholds and camera config you pass.

## Step 3: Ask why
Call MCP `explain_events { fixturePath, registryPath, object?, event?, thresholds?, camera? }`. It gives visibility windows, events with confidence, confidence over time, and for a missing `event` a pass/fail checklist (size, centre, distance, stable time, confidence, absolute events, reference visibility, zone containment). `not-derivable` means the public data is not enough. Read the failing line first.

## Step 4: Match the symptom to a knob
Pass changes as `thresholds` (deep partial), also to `explain_events` to try them. Change one knob at a time.

| Symptom | Check or knob |
|---|---|
| `focus` never fires, object looks big | `focus.zone` (central half by default), `focus.minSize` (0.008 of the image), `focus.maxDistance` |
| `focus` flickers or ends while held | `focus.stableMs`, `focus.unfocusMs`; hands hide the object (`disappearMs` 500) |
| `near` fires too early or never, `apart` never re-arms | `near.near` / `near.apart` (metres between origins; `apart` must exceed `near`) |
| `rotated` late or never while the hand keeps moving | `rotated.mode: "step"` and `rotated.angleDeg` as notch size |
| `rotated` fires on small wobbles | raise `rotated.angleDeg`; `stable.radius` / `stable.rotDeg` define still |
| `moved` missing | `moved.distance` (2 cm); `moved` needs a world frame (fixed camera, or a visible reference) |
| `placedOn`, `liftedFrom`, `enterZone`, `leaveZone` missing | they need a visible reference (a fixed camera holds a hidden one for 2 s, a mobile one does not); a fixed camera that never sees the reference is not enough |
| `uncertain` with reason `unobservable` | not a threshold problem: the set-up cannot tell head turn from object turn (mobile camera, no reference, no gravity or object lying flat, no other visible object), or the top face with unknown up. Add a reference marker, gravity samples or a second visible object |
| `upFaceChanged` or `tilted` never fires | needs an up: a visible or held reference, or gravity samples; `ObjectState.upFace` is `null` while up is unknown or the object rests on an edge |
| `uncertain` instead of the event (including `appear`) | `confidence.min` (0.4), `confidence.ramps` for small stickers or grazing views; first improve the print size, light, distance |
| `ambiguous` on `rotated` / `tilted` | planar pose ambiguity above `confidence.ambiguityLimit` (0.6); see the pose, not only the thresholds |
| zone or surface events stop or never start | reference visibility (fixed camera holds it 2 s, mobile does not); the first evaluation emits nothing |
| `faceChanged` or a hidden turn missing | `continuity.reappearMs` (2000), `faceChanged.stableMs`. `faceChanged` follows the best-seen face, not the top one |
| a `thresholds` key has no effect | unknown keys throw (`thresholds.apear: unknown key`); a handler error is in the console and in `t.errors()` |
| `unfocus` or `disappear` later than configured | they wait at least 1.5 times the median frame interval of a slow source |

## Step 5: Mind the estimated-intrinsics cap
A live `browserCamera` reports `source: "estimated"` unless given intrinsics whose width and height equal the video size exactly. Estimated confidence is capped at `confidence.estimatedIntrinsicsCap` (0.7). Synthetic scenes are labelled "calibrated", so a replay test can pass with confidence the live camera never reaches. Never assert confidence above 0.7 for live use. Reproduce live values by giving the scene full intrinsics with `source: "estimated"`, then calibrate the camera or raise the cap knowingly. A recorded session already carries the real intrinsics source.

## Step 6: Lock it in as a regression test
1. Put the recording under `fixtures/data/` (or the app's own `src/`), with the registry it was recorded with.
2. Write a replay test with `createTangible` and `replaySource` (see `steering/app-building.md`), or use `runFixture` and `checkAll` from `@tangible/core/testing`, asserting the events you now expect and the ones that must not appear.
3. Add the tuned `thresholds` to the app config, in the same place the test reads them.
4. For a zone that is wrong, edit the zone with `add_zone` (MCP) or the registry JSON, then replay again.
5. Run `pnpm check`. If a ghost test breaks, the change belongs in the app thresholds, not in `packages/core`.

## Rules
- Never change `packages/core` to make one session pass; the app tunes thresholds.
- Never loosen a test to match a wrong event. Fix the cause, or record what really happens.
- Images never leave the device: a recording holds only marker corners and timing.
