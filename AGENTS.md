# AGENTS.md

Tangible is a template for web apps driven by printed ArUco markers: a pure TypeScript core turns marker corners into high-level events (`focus`, `rotated`, `near`, `placedOn`, ...), kit packages connect cameras, replay and 3D, and two apps prove it (`apps/card-game`, `apps/talking-objects`). Detailed rules live in `.kiro/steering/`; this file is the short version for any coding agent.

## Before you change anything
- Run `pnpm check` (typecheck, architecture and vocabulary lint, all tests). It must stay green.
- Test first: write the replay test or unit test that fails, then the code.
- English everywhere (code, docs, UI text).

## Hard rules
- `packages/core` imports only `zod`. No DOM, no timers, no `Date.now()`, no `Math.random()`: all time goes through the `Clock` port. Same fixture in, same events out.
- No application words in the core (no card, medicine, table, voice...). `pnpm lint` enforces a deny-list.
- Something goes into the core or a kit package only if two different use cases need it; otherwise it stays in the app.
- Ghost use-case tests (`fixtures/scenes/ghost-*`) must pass without being edited. If one fails, fix the core, not the test.
- Never invent events: when unsure, the core emits `uncertain` (`low-confidence` or `unobservable`) or `ambiguous`.
- What an event needs from the camera set-up is defined once, in `EVENT_CATALOG[name].requires` (`none`, `worldFrame`, `reference`, `up`) with `ABSOLUTE_EVENTS` and `REFERENCE_EVENTS` in `catalog.ts`. Read those; do not write another list.
- `CameraConfig.reference` is descriptive: the engine reads `mobility`, whether a reference is visible or held, and gravity samples. A preset promises nothing.
- Thresholds are validated strictly (unknown keys throw). Handler errors go to `console.error` and `tangible.errors()`; use `onError: (e) => { throw e }` to fail tests.
- Never weaken dependency-cruiser rules or lints to make a change pass.
- Live confidence is capped at 0.7 (estimated intrinsics) while synthetic scenes are "calibrated": never assert confidence > 0.7 for live use; test with `source: "estimated"` intrinsics to see live-like values.

## Where things are
| Need | Look at |
|---|---|
| Events, thresholds, what is observable | `.kiro/steering/events.md`, `EVENT_CATALOG` in `packages/core/src/domain/events/catalog.ts` |
| Public API (createTangible, ports, replay) | `.kiro/steering/api.md` |
| Registry, zones, surfaces, test scenes (a frame is generated at `t = durationMs`), app audio pattern | `.kiro/steering/app-building.md` |
| Worked recipes (zone triggers a sound, pick-up announces, flip, knob...) | `power/skills/recipes/SKILL.md` |
| A new app | MCP tool `scaffold_app`, then `power/skills/build-tangible-app/SKILL.md` |
| A new camera or detection source | `power/skills/add-detection-source/SKILL.md` and `detectionInputContract` |
| Why an event fired or not | MCP tool `explain_events` on a recorded or synthetic fixture; workflow in `power/skills/debug-and-tune/SKILL.md` |
| Frames, OpenCV vs Three.js axes, Safari | `.kiro/steering/pitfalls.md`, `.kiro/steering/camera.md` |

## Guards (they block, they do not just warn)
- Kiro hook `commit-gate`: an agent's `git commit` runs `pnpm check` first and is blocked if it fails.
- Kiro hook `ghost-lock`: agents cannot modify existing ghost use-case files (`fixtures/scenes/ghost-*`, `fixtures/data/ghost-*`, `fixtures/harness.ts`, `fixtures/ghost.test.ts`); adding a new ghost case is allowed. The MCP tools refuse ghost files entirely.
- Git `pre-commit` (installed by `pnpm install`): the same check for people, and modified or deleted ghost files are refused unless `ALLOW_GHOST_EDIT=1` (new ones are fine).
- On save: `pnpm lint` (architecture, core vocabulary and purity), core regression tests, registry validation. After a spec task: `pnpm check`.

## Commands
`pnpm check` · `pnpm test` · `pnpm lint` · `pnpm fixtures:update` (regenerate fixtures from scenes) · `pnpm replay <fixture.jsonl> <registry.json>` (for example `pnpm replay fixtures/data/ghost-chess.jsonl fixtures/registries/ghost-chess.json`) · `pnpm e2e` · `pnpm mcp` · `pnpm --filter @tangible/devtools dev` (live page, replays recordings in real time).
