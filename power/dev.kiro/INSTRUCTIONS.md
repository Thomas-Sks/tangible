# Tangible

Tangible turns printed ArUco markers stuck on physical objects into interaction events for web apps:
`appear`, `focus`, `moved`, `rotated`, `tilted`, `faceChanged` / `upFaceChanged`, `placedOn` / `liftedFrom`, `near` / `apart`,
`enterZone` / `leaveZone`, and `uncertain` / `ambiguous` when it is not sure. Any camera position works
(fixed above, in front, at the side, on the head, in the hand); markers can be on any surface.

An app is a composition root: a registry (objects, markers, references), a camera preset, kit bricks and handlers.
Everything is testable without a camera: describe a scene in JSON, synthesize a fixture, replay it, assert events.

## Where to start
- New app: skill `build-tangible-app` (MCP: `scaffold_app`, `register_object`, `add_zone`, `add_surface`, `generate_marker_sheet`, `synthesize_fixture`, `run_replay`, `explain_events`).
- Worked event-to-handler examples (zone sound, pick-up label, near, flip, knob, surface): skill `recipes`.
- An event did not fire: MCP `explain_events` with `event` gives a reason checklist.
- An event fires wrongly or not at all, or thresholds need tuning on a real session: skill `debug-and-tune`.
- Prove the core is generic: skill `write-ghost-test`.
- New camera or detector: skill `add-detection-source`.
- Always call `list_events` before writing handlers: each event lists `requires` (`none`, `worldFrame`, `reference`, `up`), the camera set-up it needs. `CameraConfig.reference` is descriptive, so a preset promises nothing; the engine follows the data (mobility, a reference visible or held, gravity samples).

## Rules
Read `steering/architecture.md` first, then `steering/app-building.md` (registry, zones, scenes, tests) and `steering/api.md` (public API). Never add application vocabulary or app-specific logic to `packages/core`.

## Using the Power outside this repository
The MCP server runs only against a clone of the Tangible template with `pnpm install` done. Set `TANGIBLE_ROOT` to that clone (the server uses it as the workspace root; the default is the current directory). In the IDE, add `TANGIBLE_ROOT` to the "Mcp Approved Env Vars" setting so it is passed to the server.
