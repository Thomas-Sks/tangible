# Evaluation: the same task with and without the template

One task, two fresh agents with no prior context, one hidden acceptance test written before either started.

- Task: `task.md` ("physical book": flipping a card from face A to face B turns the page). The use case is not in the repository.
- Arm A: a clean clone of the template, told only to read `AGENTS.md` and follow the docs.
- Arm B: an empty Node project with TypeScript and Vitest.
- Judge: `acceptance.test.ts`, 9 cases, self-contained (its own projection and noise, no template import). Neither agent saw it.
  It covers flips, start state, hand occlusion, a single misdetected frame, a stray marker, 1.2 px noise with 15 % dropped
  frames, grazing (80 degrees) and far (3 m) views, flip latency, a tilted and spinning card.

| | With the template | Without |
|---|---|---|
| Hidden acceptance test | **9 / 9** | 8 / 9 (a face seen at 80 degrees or 3 m turns the page) |
| Own tests written | 10, passing | 11, passing |
| Solution size | 43 lines, no hand-tuned threshold (uses the core's `faceChanged`) | 74 lines, four thresholds chosen by guess |
| Template source files read | 3 (Engine.step usage, exports, scene format) | - |

How the judge was checked: a reference solution passes 9/9, and a naive one (no filtering, no debounce) fails 2/9.

A finding from the run: the first version of the judge generated mirror-image corners (a marker frame with y down).
The template arm rejected them, because no real detector can see a marker through the paper; the hand-written arm
accepted them. The judge was fixed (y up the printed marker, as the steering says) and both arms were re-run unchanged.

Limits: one task, one run per arm, task and judge written by the template's authors. It is evidence, not a benchmark.
The judge sends intrinsics without `dist` or `source`; arm A marks them `estimated` itself.

Re-run: copy `acceptance.test.ts` next to a `src/book.ts` implementation and run `npx vitest run acceptance.test.ts`.
