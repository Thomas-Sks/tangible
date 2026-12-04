---
name: build-tangible-app
description: Create a new web app on the Tangible skeleton that reacts to physical objects with ArUco markers, and test it by replay without a camera.
---

# Build a Tangible app

## Step 1: Learn the vocabulary
Call `list_events`. Pick the core events that express the app's interactions. Map each app concept onto a generic event
(for example "the user picks up the item" = `focus` with a head camera, or `liftedFrom` with a fixed camera and a reference).
If no event fits, stop and explain why before changing anything in `packages/core`.

## Step 2: Choose the camera configuration
- Fixed camera above a surface with a reference marker: `overhead`.
- Fixed camera facing a wall or shelf with a reference marker: `front`.
- Camera on the head, no reference: `egocentric` (absolute events are disabled, by design).
- Phone in hand with gravity: `handheld`.

## Step 3: Scaffold
Call `scaffold_app` with a kebab-case `name`, the `preset` and a one-sentence `goal`.
It creates `apps/<name>` (registry, data schema, handlers, replay test, Vite page) and `.kiro/specs/<name>`.
Fill `.kiro/specs/<name>/requirements.md` first (EARS), especially the `uncertain` / `ambiguous` behaviour.

## Step 4: Register objects and print markers
Tools only write under `apps/`, `fixtures/`, `print/`, `registries/` and `.kiro/specs/`; they never overwrite project files.

For each physical object call `register_object` (`faces` + `cubeSize` for boxes and cubes, one marker per face).
Use markers of at least 4 cm when the camera is more than 50 cm away. Call `generate_marker_sheet` with the registry;
print at 100% scale.

## Step 5: Write the behaviour test first
Describe the gestures in `apps/<name>/src/scene.json` (camera path, keyframes, presence windows, occlusions).
Run `pnpm vitest run apps/<name>`; it must fail for the new behaviour. Use `synthesize_fixture` + `run_replay` to
inspect the exact events the core emits for your scene. If an expected event is missing, call `explain_events` with `event`.
See skill `recipes` for six worked event-to-handler examples.

## Step 5b: Test like a real table
Add `"realism": {}` to the scene (hand occlusion during fast turns, motion-blur dropouts) and keep the test green.
For hand-turned selections or knobs use `thresholds: { rotated: { mode: "step", angleDeg: 90 } }`. Do not re-implement
flip or rotation continuity in the app: the core reports flips and turns made while the hand hid the object.
For the live session, `debugPanel(t)` (T key) and `sessionRecorder(source, header)` (R key) from `@tangible/devtools/debug-hud`
show what the core sees and record sessions you can replay.

## Step 6: Handlers
Implement `apps/<name>/src/handlers.ts`. Output goes through the injected `Output` interface so tests can see it.
Never invent a result on `uncertain` or `ambiguous`: tell the user, ask to retry.

## Step 7: Check
`pnpm check` (types, architecture rules, vocabulary lint, all tests). Then try it live with `pnpm --filter @tangible-app/<name> dev`.
