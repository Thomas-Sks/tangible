---
inclusion: fileMatch
fileMatchPattern: ["apps/**", "fixtures/**"]
---
# Building an app: registry, scenes, replay tests, audio
An app is a composition root: registry + camera config + handlers. Never change `packages/core` for it. API signatures: `api.md`. Worked examples: skill `recipes` (executed in `fixtures/recipes.test.ts`).

## Registry (JSON, validated by `createRegistry` / `loadRegistry`, strict: unknown keys are errors)
```json
{ "version": 1, "dictionary": "DICT_4X4_50",
  "objects": [{ "id": "card", "restHeight": 0, "data": {}, "markers": [
      { "id": 1, "size": 0.05, "face": "front" },
      { "id": 2, "size": 0.05, "face": "back", "pose": { "position": [0, 0, 0], "rotation": [1, 0, 0, 0] } } ] }],
  "references": [{ "id": "ref", "markers": [{ "id": 0, "size": 0.08 }],
      "surfaces": [{ "id": "shelf", "size": [0.4, 0.3], "contactDistance": 0.015, "pose": { "position": [0, 0, 0], "rotation": [0, 0, 0, 1] } }],
      "zones": [{ "id": "bell", "shape": "box", "center": [0.15, 0.1, 0.03], "halfExtents": [0.05, 0.05, 0.05] },
                { "id": "near-ref", "shape": "sphere", "center": [0, 0, 0.1], "radius": 0.08 }] }] }
```
- Units are metres. `size` is the printed side of the black square. Rotations are quaternions `[x, y, z, w]`. Marker ids are unique across the whole registry and below the dictionary size (50 for `DICT_4X4_50`).
- `data` is free for the app; pass `registryOptions: { dataSchema }` (a zod schema) to validate it.
- One marker per object is the default. Several markers on one object are a "face" each (cube: six faces named `+x -x +y -y +z -z`; `register_object` writes them). A bottle gets a band of small markers, all as ONE object (same `face` or none).
- `markers[].pose` is the marker frame expressed in the owner (object or reference) frame. Default identity: the owner origin is the marker centre.
- `restHeight`: height of the object origin above a surface when resting on it (metres, default 0, so a marker on a flat sheet means 0).
- Object and reference ids share one namespace. Surfaces and zones only exist on references.

## Frame of surfaces and zones (verified in `engine.ts` `detectMemberships`, `observe.ts`, `ippe.ts markerCorners`)
- The test point is the object's own origin, expressed in the **reference frame**: `pose(object in camera) relative to pose(reference in camera)`.
- The reference frame is the reference owner frame. With the default marker pose it is the marker itself: origin at the marker centre, **x along the printed top edge to the right (TL to TR), y up the marker (toward its top edge), z out of the printed face (toward whoever reads it)**. This is a right-handed frame and NOT the OpenCV camera convention (x right, y down, z forward).
- Zones are tested in this frame whatever the camera sees (the reference may be on a wall or tilted). `box`: `|p - center| <= halfExtents` per axis. `sphere`: `|p - center| <= radius`. Once inside, `zone.margin` (1 cm) of hysteresis applies, and a change needs `zone.stableMs` (150 ms).
- A surface is the plane z=0 of `surface.pose` (default: the reference plane), `size` = `[width, height]` centred on the surface origin. An omitted `size` means an unbounded plane (only the height test applies). Contact: `|z - restHeight| <= contactDistance` (default 2 cm) and inside `size`.
- Only evaluated while a reference is known (`requires: "reference"`). Fixed camera: a hidden reference keeps its last pose for `continuity.reappearMs` (2000 ms), zones and surfaces keep being evaluated and the snapshot `references[].visible` stays true during that hold; after it, the frame falls back to the camera. Mobile camera: no hold, zones and surfaces stop at once. A fixed camera that never sees the reference does not evaluate them either. The first evaluation records the initial state without an event: an object that starts inside a zone or on a surface emits no `enterZone` / `placedOn`. Start test scenes outside.
- If the reference marker has its own `pose`, the frame is the owner frame, not the marker.

## Camera config and thresholds
`preset("overhead" | "front" | "egocentric" | "handheld")` returns `{ mobility, reference }` (see `camera.md`). The engine reads only `mobility`; `reference` is descriptive (what you declare you have), it changes nothing, and presets promise no guarantee. Behaviour follows the data: whether a reference is visible or held, and whether gravity samples arrive (`motion` option or `frame.motion`). What each event needs is `EVENT_CATALOG[name].requires`: `moved` needs a world frame (fixed camera, or a visible reference); `placedOn`, `liftedFrom`, `enterZone`, `leaveZone` need a visible reference, or one held for 2 s with a fixed camera; `tilted` and `upFaceChanged` need an up (reference or gravity). `events.md` has the table.
Thresholds are a deep partial passed as `thresholds`, validated strictly: an unknown key or an impossible value throws with its path (`thresholds.apear: unknown key`), and so do `appear.minFrames > appear.ofLast`, `near.apart <= near.near`, a `focus.zone` axis with lo >= hi, and a confidence ramp with a >= b. Often tuned (defaults in `defaultThresholds`):
- `near: { near: 0.1, apart: 0.15 }` metres between object origins, camera frame. Tune to the objects' size.
- `focus: { minSize: 0.008, maxDistance?: m, zone: { x: [0.25, 0.75], y: [0.25, 0.75] }, stableMs: 300, unfocusMs: 300 }` (the zone is the central half of the image in each axis). `minSize` is the marker area as a fraction of the image; `maxDistance` makes "within reach" independent of sticker size.
- `rotated: { mode: "step", angleDeg: 30 }` for knobs and hand-turned selections; default `settled` at 15 deg.
- `moved.distance` 0.02, `surface.stableMs` 300, `zone.stableMs` 150, `faceChanged.stableMs` 200, `disappearMs` 500, `continuity.reappearMs` 2000, `confidence.min` 0.4, `confidence.ramps` for small stickers (`sidePx` [20, 60], `cosGrazing` [0.15, 0.5]: where confidence goes from 0 to full).

### Live confidence is capped at 0.7 unless intrinsics are calibrated
`browserCamera` reports `source: "estimated"` (`intrinsicsFromFov`, default `hfovDeg` 65) unless you pass `intrinsics` whose `width` and `height` exactly equal the video size. Estimated intrinsics cap every confidence at `confidence.estimatedIntrinsicsCap` (0.7). Synthetic scenes from `sceneFromJson` with `hfovDeg` are labelled `calibrated` and scaffolded app tests use them, so a replay test can reach confidence the live camera never will.
- Never assert `confidence > 0.7` (or a `minConfidence` above it) for live use.
- To see live-like confidence in a test, give the scene full intrinsics with `source: "estimated"`.
- Otherwise calibrate the camera, or raise `estimatedIntrinsicsCap` knowingly.
- `appear` is gated by `confidence.min` too: a dim object emits `uncertain` (`about: "appear"`) instead of appearing. See `events.md`.
When an event does not fire, call MCP `explain_events` (fixture + registry + `event`): it lists which condition failed.

## Scene format for replay tests
JSON scene (`sceneFromJson`, also what MCP `synthesize_fixture` takes; strict, kebab-case `name`):
```ts
{ name: "zone-bell", description?: "...", camera: { mobility: "fixed", reference: "marker" },
  intrinsics?: { width: 1280, height: 720, hfovDeg: 70 },  // default; or full { fx, fy, cx, cy, width, height, dist, source }
  fps?: 30, durationMs: 4000, noisePx?: 0.3, seed?: 1, gravityWorld?: [0, 0, -1],
  cameraPath: [{ t: 0, eye: [0, 0, 0.5], target: [0, 0, 0], up: [0, 1, 0] }],   // lookAt; `up` = world direction that is up in the image
  things: { "<registry id>": { keyframes: [{ t: 0, position: [x, y, z], axis?: [0, 0, 1], angleDeg?: 0 }], present?: [[0, 3000]] } },
  realism?: {}, occlusions?: [{ thing: "ref", fromMs: 0, toMs: 500 }] }                // `marker: <id>` also works
```
- The world frame is free: no axis is "up". A thing's pose is its owner frame in the world, so with an unrotated reference at `p`, an object at `p + zoneCoordinates` is at those zone coordinates. A reference rotated 90 deg about z maps its x axis to world +y.
- Keyframes interpolate (lerp position, slerp rotation) and hold before/after. `present` windows `[from, to)` remove the thing outside them. `occlusions` end exclusive.
- A marker is only detected when it faces the camera (normal toward it), is not too oblique (80 deg) and is at least 12 px wide. A flat marker (identity rotation) is seen by a camera above it on +z. A head camera looking along +z needs the marker turned 180 deg (`axis: [0, 1, 0], angleDeg: 180`).
- A camera sees `hfovDeg` 70 by default: at 0.5 m, about +-35 cm horizontally and +-20 cm vertically (16:9). Check the objects stay in view.
- `realism: {}` turns on hand occlusion while turning fast (`handTurnDegPerSec`, default 120 deg/s: the thing disappears) and motion-blur dropouts (`blurPxPerFrame`, default 18 px of corner movement between frames). Run every important scene with it too.
- `intrinsics` with `hfovDeg` are labelled `calibrated` (see the confidence cap above).
- Frames are generated at `t = round(i * 1000 / fps)` for `i = 0 ..= floor(durationMs / 1000 * fps)`: the last frame is at `t = durationMs` when `durationMs * fps / 1000` is a whole number (4000 ms at 30 fps: frames 0 to 4000, 121 frames), otherwise at the last frame time below it. `present` windows `[from, to)` and `occlusions` end exclusive, so `present: [[0, durationMs]]` hides the thing in that last frame; use `durationMs + 1`. Then the replay flushes 1 s of clock time (`flushMs`).
- TS scenes (ghost cases, `fixtures/scenes/*.ts`): `Scene` object with PoseFn things built from `keyframes`, `lookAt`, `still`, `during`, `poseOf` (`@tangible/core/testing`); `synthesize(scene, registry)` gives a `Fixture`; `toJsonl` / `parseJsonl` save and load it (`fixtures/data/*.jsonl`, regenerate with `pnpm fixtures:update`).

## Writing an app replay test (patterns: `apps/card-game/src/testing.ts`, `apps/talking-objects/src/testing.ts`)
```ts
const registry = loadRegistry(registryJson, { dataSchema })
const fixture = synthesize(sceneFromJson(sceneJson), registry)
const clock = new VirtualClock()
const t = await createTangible({ registry, camera: fixture.header.camera, thresholds, source: replaySource(fixture, clock), clock, autoStart: false })
wireHandlers(t, out)       // register BEFORE start, otherwise frames are missed
await t.start()            // delivers every frame, advances the virtual clock, then flushes 1 s (pass flushMs 0 to skip)
expect(out.calls).toEqual([...])
```
- Same fixture in, same events out: no real timers, no `Date.now()`. Use the same `createTangible` path as the live app.
- A handler that throws does not stop the pipeline. By default the error goes to `console.error` and is kept in `t.errors()` (last 50): assert `expect(t.errors()).toEqual([])`, or pass `onError: (e) => { throw e }` to make it fail the test synchronously.
- Assert on what the app did (calls on the injected output), not on core internals. For raw core events use `runFixture` and `checkAll` (`@tangible/core/testing`).
- Test the unsure case too: `uncertain` / `ambiguous` handlers, and a scene where the object never enters the zone.

## Audio and speech: an injected Output, no kit package (on purpose)
- Each app owns its output: `apps/card-game/src/sfx.ts` (Web Audio synthesis, one caption per sound, `unlock()` from a user gesture) and `apps/talking-objects/src/voice.ts` (speech plus an aria-live mirror). Promote to a kit package only when a second app needs the same code.
- Handlers never touch `AudioContext` or `speechSynthesis`. They call an `Output` interface declared next to them (`interface Output { play(sound: Sound): void }`); `main.ts` passes the real one, tests pass a recorder.
- Browsers require a user gesture before audio: create the `AudioContext` in the Start button handler, before `createTangible`.
- Every sound also gets a text caption or aria-live line (accessibility), and a mute switch.
