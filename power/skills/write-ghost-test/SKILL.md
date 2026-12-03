---
name: write-ghost-test
description: Add a ghost use case (an app we will not build) as a replay test to prove the Tangible core is generic.
---

# Write a ghost use case

A ghost use case is a replay test for an app nobody builds. It passes without touching `packages/core` or the core is over-fitted.

## Step 1: Write the scene
Create `fixtures/scenes/ghost-<name>.ts` exporting a `SceneCase` (see `fixtures/scenes/ghost-chess.ts`):
registry, scene (camera path, things over time), `expect` (ordered events), `forbid` (events that must never happen),
optional `rules` / `ruleExpect` and `check` on the final snapshot.

## Step 2: Register it
Add it to `ghosts` in `fixtures/scenes/index.ts`, then run `pnpm fixtures:update` to write `fixtures/data/ghost-<name>.jsonl`.

## Step 2b: Realism
Every ghost case also runs with `realism` (hand occlusion, motion blur). If an expectation fails only there, the core
lost continuity: fix the core. `realismAllows` may list only events that become physically true under occlusion
(for example a real `disappear`), with a comment explaining why.

## Step 3: Interpret a failure
- If the scene itself is physically wrong (marker out of view, too small, seen from behind), fix the scene.
- If the core emits the wrong event for a valid scene, fix the core and keep the expectations as written.
- Never loosen `expect` / `forbid` just to pass. Record why in the commit message.

## Step 4: Check
`pnpm test:ghost` then `pnpm check`.
