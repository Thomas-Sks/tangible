# Tangible

Tangible turns printed ArUco markers stuck on physical objects into interaction events for web apps:
`appear`, `focus`, `moved`, `rotated`, `tilted`, `faceChanged`, `placedOn` / `liftedFrom`, `near` / `apart`,
`enterZone` / `leaveZone`, and `uncertain` / `ambiguous` when it is not sure. Any camera position works
(fixed above, in front, at the side, on the head, in the hand); markers can be on any surface.

An app is a composition root: a registry (objects, markers, references), a camera preset, kit bricks and handlers.
Everything is testable without a camera: describe a scene in JSON, synthesize a fixture, replay it, assert events.

## Where to start
- New app: skill `build-tangible-app` (MCP: `scaffold_app`, `register_object`, `generate_marker_sheet`, `synthesize_fixture`, `run_replay`).
- Prove the core is generic: skill `write-ghost-test`.
- New camera or detector: skill `add-detection-source`.
- Always call `list_events` before writing handlers.

## Rules
Read `steering/architecture.md` first. Never add application vocabulary or app-specific logic to `packages/core`.
