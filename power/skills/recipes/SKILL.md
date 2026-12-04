---
name: recipes
description: Six worked recipes that turn a Tangible event into app behaviour (zone sound, pick-up label, near, flip, knob notches, placed on a surface), each with registry, handler and replay test.
---

# Recipes: event to handler

Every recipe is executed in `fixtures/recipes.test.ts` (same registries, scenes and handlers). If a snippet here and that file differ, the file is right.
Common setup for all of them (tests and live use the same `createTangible` path):

```ts
const registry = loadRegistry(registryJson)
const fixture = synthesize(sceneFromJson(scene), registry)
const clock = new VirtualClock()
const t = await createTangible({ registry, camera: fixture.header.camera, source: replaySource(fixture, clock), clock, autoStart: false })
wire(t, out)        // handlers first
await t.start()     // then replay
```

**Sound and speech go through an injected `Output`.** Handlers call `out.play("ding")`, never `AudioContext`. The real app passes its own implementation (see `apps/card-game/src/sfx.ts`, `apps/talking-objects/src/voice.ts`); tests pass a recorder (`rung.push`). Create the real `AudioContext` inside the Start button click (browser autoplay rule), and give every sound a caption.

Helper used in the scenes: `const overheadCamera = [{ t: 0, eye: [0, 0, 0.5], target: [0, 0, 0], up: [0, 1, 0] }]` and a reference `{ id: "ref", markers: [{ id: 0, size: 0.08 }] }` placed with `things.ref = { keyframes: [{ t: 0, position: [-0.15, -0.1, 0] }] }`.

## 1. An object placed in a zone triggers a sound (`enterZone`)
Zone numbers are metres in the reference's own frame: origin at the reference marker centre, x along its top edge, y up the marker, z out of its face. See `steering/app-building.md`.
```json
"references": [{ "id": "ref", "markers": [{ "id": 0, "size": 0.08 }],
  "zones": [{ "id": "bell", "shape": "box", "center": [0.15, 0.1, 0.03], "halfExtents": [0.05, 0.05, 0.05] }] }]
```
```ts
interface Output { play(sound: "ding"): void }
t.on("enterZone", (e) => { if (e.reference === "ref" && e.zone === "bell") out.play("ding") })
```
Test: a cube at world `[-0.25, 0, 0.03]` (zone coordinates `(-0.1, 0.1, 0.03)`, outside) moves to `[0, 0, 0.03]` (inside) between 1000 and 2000 ms; expect `rung` equal `["ding"]`. Add two negative scenes: starting inside (no event: the first evaluation is the initial state) and never arriving. `leaveZone` is the mirror image. The reference must be known: with a fixed camera a hidden reference is held for `continuity.reappearMs` (2000 ms) and zones keep being evaluated; with a mobile camera zones stop at once. `zone.stableMs` (150 ms) applies.

## 2. Pick-up announces a label (`focus`)
Head camera (`preset("egocentric")`): "picked up" means big and central in the image.
```ts
interface Output { say(text: string): void }
const label = (id: string) => (t.registry.objects.get(id)?.data as { label: string } | undefined)?.label ?? id
t.on("focus", (e) => out.say(label(e.object)))
t.on("uncertain", (e) => { if (e.about === "focus") out.say("Hold it closer and still") })   // never guess
```
Registry: `{ "id": "mug", "markers": [{ "id": 1, "size": 0.05 }], "data": { "label": "Blue mug" } }`. Scene: camera `eye [0,0,0] target [0,0,1] up [0,-1,0]`; the mug faces the camera (`axis [0,1,0], angleDeg 180`), rests at `[0.2, 0.1, 0.9]` (too small and off-centre), then moves to `[0, 0, 0.3]` at 1800 ms. Expect `said` equal `["Blue mug"]`. For small stickers lower `focus.minSize` or set `focus.maxDistance`. Absolute events are off in this configuration; `focus` is relative.

## 3. Two objects near each other (`near` / `apart`)
```ts
interface Output { play(sound: "click" | "release"): void }
const pair = (e: { a: string; b: string }) => [e.a, e.b].sort().join("+") === "key+lock"
t.on("near", (e) => { if (pair(e)) out.play("click") })
t.on("apart", (e) => { if (pair(e)) out.play("release") })
```
Two objects (`key`, `lock`) plus a reference so the camera frame is anchored. Scene: `lock` still at the origin, `key` from 0.2 m to 0.05 m (1500 to 2500 ms), held, then back to 0.2 m (4000 to 5000 ms). Expect `["click", "release"]`. Defaults: near below 0.1 m, apart above 0.15 m (distance between the object origins). Tune with `thresholds: { near: { near, apart } }`. If one object vanishes while near, `apart` arrives with `distance: Infinity`.

## 4. Flip a card (`faceChanged`)
```json
{ "id": "card", "markers": [
  { "id": 1, "size": 0.05, "face": "front" },
  { "id": 2, "size": 0.05, "face": "back", "pose": { "position": [0, 0, 0], "rotation": [1, 0, 0, 0] } } ] }
```
```ts
interface Output { show(face: string): void }
t.on("faceChanged", (e) => { if (e.object === "card") out.show(e.to) })
```
Scene: the card lies at the origin, then turns 180 degrees about x (`axis [1,0,0], angleDeg 180`) between 2000 and 3000 ms, lifted 3 cm halfway. Expect `shown` equal `["back"]`. A hand usually hides the card during the flip: the core keeps continuity for `continuity.reappearMs` (2 s), so do not rebuild that in the app. Add `"realism": {}` to the scene and keep it green.

## 5. A knob with notches (`rotated`, step mode)
```ts
interface Output { setVolume(level: number): void }
let volume = 0
t.on("rotated", (e) => { volume = Math.min(10, Math.max(0, volume + Math.sign(e.twistDeg))); out.setVolume(volume) })
```
Create with `thresholds: { rotated: { mode: "step", angleDeg: 30 } }` (notch spacing). Scene: one object, camera `{ mobility: "fixed", reference: "none" }`, keyframes about `axis [0,0,1]`: 0 deg to 30 (2000 ms) to 60 (3000 ms), hold, back to 30 (5500 ms). Expect levels `[1, 2, 1]`. `twistDeg` is signed: positive = counter-clockwise seen by the camera. Finger jitter below about a quarter of the spacing never steps. Default (settled) mode would only report after the hand stops.

## 6. Placed on / lifted from a surface (`placedOn` / `liftedFrom`)
```json
"references": [{ "id": "ref", "markers": [{ "id": 0, "size": 0.08 }],
  "surfaces": [{ "id": "shelf", "size": [0.4, 0.3], "contactDistance": 0.015 }] }]
```
```ts
t.on("placedOn", (e) => out.say(`${e.object} is on ${e.surface}`))
t.on("liftedFrom", (e) => out.say(`${e.object} left ${e.surface}`))
```
The surface is the reference's z=0 plane, a 40 x 30 cm rectangle centred on its origin (use `surfaces[].pose` to move it). The object origin must be within `contactDistance` of `restHeight` above it. Scene: book at `[0.1, 0, z]` relative to the reference, z = 0.1 (held), 0 from 1800 ms, 0.1 again at 4200 ms. Expect `["book is on shelf", "book left shelf"]`. Start the scene off the surface: an object already on it when first seen emits nothing. These are absolute events: fixed camera or visible reference required (fixed camera: a hidden reference is held for 2 s; mobile: no hold).
Confidence note: scene intrinsics here are "calibrated", but a live `browserCamera` is "estimated" and capped at 0.7. Do not assert confidence above that.

## When a recipe does not fire
Call MCP `explain_events` with the fixture, the registry and `event` (for example `enterZone`). It reports visibility, confidence over time and a checklist per condition (size, centre, distance, stable time, reference visible, zone containment) and says `not-derivable` when the public data is not enough. Fix the scene or thresholds; never change `packages/core` for an app.
