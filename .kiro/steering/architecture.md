---
inclusion: always
---
# Architecture (light hexagonal)

Versatility lives in the adapters. Few ports, each justified. No ceremony.

## Layers and allowed imports
- `core/` imports nothing from `kit` or `apps`, nothing from the DOM, nothing external except `zod`.
- `kit/` packages (source-*, three, speech, ...) import `core` only (and each other only when listed in the package's README).
- `apps/` import `core` and `kit`.
Enforced by dependency-cruiser on every save (hook). The agent must not weaken the rules to make a change pass.

## Core ports
| Side | Port | Role |
|---|---|---|
| In | `DetectionInput` | Timestamped frames: camera intrinsics + per marker id and 4 pixel corners. No pose (decision B: the core computes it) |
| In (optional) | `MotionInput` | Gravity / device orientation |
| In | `TangibleAPI` | What apps use: `on()`, pose stream, `registry` |
| Out | `Clock` | System or virtual time (replay) |
| Out (optional) | `RegistryStore` | Persist registry |

Voice, 3D, haptics are NOT ports. They are kit bricks wired by an app onto events.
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
