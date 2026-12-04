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
- Camera on the head: `egocentric` (mobile). `moved`, `placedOn`, `liftedFrom`, `enterZone`, `leaveZone` work only while a reference marker is visible; a twist that could be the head turning is reported as `uncertain` (`unobservable`) unless gravity or another visible object shows the camera did not turn.
- Phone in hand with gravity: `handheld` (mobile). Gravity counts only when the phone actually sends motion samples (`deviceMotion`); without them it behaves like `egocentric`.
The preset is a label for `{ mobility, reference }`. The engine reads only `mobility`; it does not read `reference`, so a preset promises nothing. Check `requires` of each event you use in `list_events`.
To react to the top face of a cube use `upFaceChanged` (needs a reference or gravity); `faceChanged` is the face the camera sees best.

## Step 3: Scaffold
Call `scaffold_app` with a kebab-case `name`, the `preset` and a one-sentence `goal`.
It creates `apps/<name>` (registry, data schema, handlers, replay test, Vite page) and `.kiro/specs/<name>`.
**Next step: run `pnpm install` at the repository root.** The new app is a workspace package; typecheck, tests and `pnpm dev` fail until you do.
Fill `.kiro/specs/<name>/requirements.md` first (EARS), especially the `uncertain` / `ambiguous` behaviour.

## Step 4: Register objects and print markers
Tools only write under `apps/`, `fixtures/`, `print/`, `registries/` and `.kiro/specs/`; they never overwrite project files or existing outputs (pass `overwrite: true` to replace a fixture or sheet), and `fixtures/scenes/ghost-*`, `fixtures/data/ghost-*` and the ghost harness are read-only. Registry tools write only the `.json` registry they are given. `validate_registry`, `register_object`, `add_zone` and `add_surface` check each object's `data` against `apps/<name>/src/data.ts` (`dataSchema`) when the registry is under `apps/<name>/`, or against `dataSchemaPath`.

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
