---
inclusion: always
---
# Architecture (light hexagonal)

Versatility lives in the adapters. Few ports, each justified. No ceremony.

## Layers and allowed imports
- `packages/core` imports nothing from the other packages or from `apps/`, nothing from the DOM, nothing external except `zod` (its tests may also use `vitest` and `fast-check`).
- The other packages (`source-browser`, `source-replay`, `source-phone`, `motion-device`, `three`, `devtools`, `mcp`) are the kit. They depend on `@tangible/core`, never on `apps/`. A kit package imports another kit package only when its `package.json` lists it: today `devtools` uses `source-browser` and `source-replay`, and `mcp` uses `devtools` and `source-replay`.
- `apps/*` import `core` and the kit.
- No circular imports.
Enforced by dependency-cruiser (`.dependency-cruiser.cjs`, run by `pnpm lint:arch`) and a hook on save. The agent must not weaken the rules to make a change pass. There is no `speech` package: each app owns its audio (see `app-building.md`).

## Core ports
| Side | Port | Role |
|---|---|---|
| In | `DetectionInput` | Timestamped frames: camera intrinsics + per marker id and 4 pixel corners. No pose (decision B: the core computes it) |
| In (optional) | `MotionInput` | Gravity / device orientation |
| In | `Tangible` (`ports/in/tangible-api.ts`) | What apps use: `on()`, `onRule()`, `poses`, `registry`, `enabledEventFamilies()`, `errors()`, `start()`, `dispose()` |
| Out | `Clock` | System or virtual time (replay) |
| Out (optional) | `RegistryStore` | Persist registry |

Voice, 3D, haptics are NOT ports. A kit package (`three`) or the app itself wires them onto events.
What an event needs from the camera set-up is declared once, as `EVENT_CATALOG[name].requires` (`none`, `worldFrame`, `reference`, `up`), with `ABSOLUTE_EVENTS` and `REFERENCE_EVENTS` next to it in `domain/events/catalog.ts`; the engine, the MCP tools and the docs read that definition and never keep their own list. `CameraConfig.reference` is descriptive: the engine does not read it, so presets promise nothing; behaviour follows the data (mobility, a reference visible or held, gravity samples).
Pipeline: detections -> pose ambiguity choice -> object pose -> frame change -> tracker -> events + relations + confidence.

## Rule 1: anti-overfitting (non-negotiable)
1. **No business word in the core.** Core speaks of objects, markers, surfaces, events. Never medicine, card, creature, table, voice. Example: emit generic `focus`, never `medicineHeld`.
2. **What serves one app stays in the app.** Promote to shared kit only when a second consumer needs it. Core emits `uncertain`; the app decides what to say.
3. **The core cannot speak or draw.** It outputs events and poses only.
4. **Ghost use cases.** Replay tests for apps we will never build (physical chess, shelf inventory, escape game, museum label, chemistry cubes). If one forces a core change, the core was over-fitted: fix the core, never bend the test.

Before adding anything to `core/`, answer: "Which two different use cases need this?" If you cannot name two, it belongs in an app or kit.

## Adding an adapter
Implement the port interface and run `detectionInputContract` (from `@tangible/source-replay/contract`) in its tests. Register nothing in core. Core code never changes for a new source.

## Determinism
All time goes through `Clock`. No `Date.now()`, `Math.random()` or `performance.now()` in core. Same fixture in => same events out.
