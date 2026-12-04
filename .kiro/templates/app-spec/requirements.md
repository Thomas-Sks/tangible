# <App name>: Requirements
Template. Copy to `.kiro/specs/<app>/`. Keep it to what is specific to this app: the core already provides perception.

## Goal
One sentence: who, what problem.

## Camera configuration
Preset or explicit `{ mobility, reference }`. Where the camera is, where markers are.

## Registry
List objects, their markers (id, size, relative pose), references, surfaces, zones, and the `data` schema (zod) for this app.

## Behaviour (EARS)
- WHEN `<core event>` on `<object>` THE APP SHALL `<app reaction>`.
- WHEN `uncertain` or `ambiguous` THE APP SHALL `<app-specific safe behaviour>`.

## Outputs
Which kit bricks are used (for example `three`, `source-phone`; audio and speech live in the app). Nothing here is in the core.

## Anti-overfitting check
- Which core events does it use? (must be existing ones)
- Does it need anything new in the core? If yes, name the second use case that also needs it; otherwise keep it in the app.

## Replay tests
Fixtures and expectations that prove each behaviour without a camera.
