# Tangible

Tangible turns physical objects carrying printed ArUco markers into high-level interaction events for any web app:
`appear`, `focus`, `moved`, `rotated`, `tilted`, `faceChanged` / `upFaceChanged`, `placedOn` / `liftedFrom`, `near` / `apart`,
`enterZone` / `leaveZone`, and `uncertain` / `ambiguous` when it is not sure. The camera can be fixed or moving,
above, in front, at the side, on the head or in the hand. Markers can sit on any surface at any orientation.

The repository is a skeleton for building apps: a pure TypeScript perception core, optional kit bricks,
replay tooling that works without a camera, and Kiro tooling (steering, specs, hooks, MCP server, Power).

## An app is one config and a few handlers

```ts
import { createTangible, preset } from "@tangible/core"
import { browserCamera, systemClock } from "@tangible/source-browser"

const t = await createTangible({
  registry,                        // objects, markers, references, surfaces, zones, data
  camera: preset("egocentric"),    // or { mobility: "fixed", reference: "marker" }
  source: browserCamera(),         // or replaySource(fixture)
  clock: systemClock(),
})
t.on("focus", ({ object, confidence }) => { /* app logic */ })
t.on("near", ({ a, b }) => { /* app logic */ })
t.on("uncertain", ({ object }) => { /* never guess: ask the user to retry */ })
```

Create one with the MCP tool `scaffold_app`, or copy what it generates (`apps/<name>`: registry, data schema,
handlers with an injected output, a JSON scene and a replay test).

## Quick start

```sh
pnpm install
pnpm check                                  # types, architecture rules, vocabulary lint, all tests
pnpm --filter @tangible/devtools dev        # live page: camera, overlay, event log, recorder, marker sheets
pnpm replay fixtures/data/ghost-chess.jsonl fixtures/registries/ghost-chess.json   # prints the events; --json for machine output
pnpm e2e                                    # Chrome fake camera, full browser chain
```

Print markers from the devtools page or with the MCP tool `generate_marker_sheet`. Print at 100% and measure one marker.
Declare its side, in metres, as `size` in the registry.

## Layout

| Path | Role |
|---|---|
| `packages/core` | Pure TS, depends only on zod. Pose (IPPE), multi-marker fusion, frames, tracking, events, confidence, registry, rules, replay helpers. No DOM, no OpenCV, no clock. |
| `packages/source-browser` | Camera, then a Web Worker running the OpenCV.js `ArucoDetector`. Produces corners only. |
| `packages/source-replay` | Replays and records sessions, adapter contract test, `pnpm replay` CLI. |
| `packages/three` | Anchors Three.js objects to tracked poses (OpenCV to Three.js conversion). |
| `packages/motion-device` | Device motion as gravity in the camera frame. |
| `packages/devtools` | Marker sheet PDF/SVG, debug overlay, live page, E2E. |
| `packages/mcp` | MCP server: `list_events`, `validate_registry`, `register_object`, `add_zone`, `add_surface`, `generate_marker_sheet`, `synthesize_fixture`, `run_replay`, `explain_events`, `scaffold_app`. |
| `fixtures/` | Camera x marker matrix and ghost use cases (chess, shelf inventory, escape game, museum labels, chemistry cubes) as replay tests. |
| `power/` | Kiro Power: manifest, MCP config, skills, synced steering. |
| `.kiro/` | Steering, specs (core + app template), hooks. |

## Kiro tooling

- **In this repository:** the `tangible` MCP server is declared in `.kiro/settings/mcp.json` (`pnpm -s mcp`), so the tools work as soon as the folder is opened in Kiro, after `pnpm install`. Read-only tools are auto-approved; tools that write files ask first. `AGENTS.md`, the steering (`fileMatch` docs load when you edit `apps/**` or `fixtures/**`) and the hooks load by themselves.
- **Guards:** Kiro hooks run lint and core regression tests on save and the full check after each spec task. Two hooks block instead of warning: an agent's `git commit` runs `pnpm check` first (`commit-gate`), and agents cannot modify existing ghost use-case files (`ghost-lock`; adding one is allowed). A git `pre-commit` hook, installed by `pnpm install`, applies the same rules to people (`ALLOW_GHOST_EDIT=1` to override knowingly).
- **As a Power in a new project:** the template is used by cloning it (the packages are not published to npm, on purpose for now). Clone it, run `pnpm install`, export `TANGIBLE_ROOT=/path/to/the/clone` (in the IDE, also add `TANGIBLE_ROOT` to the "Mcp Approved Env Vars" setting), then install the Power from the `power/` folder. New apps are created inside the clone with `scaffold_app`, so they use the workspace packages.

## Does the template help? (one measured run)

The same task, "flip a card to turn a page", given to two fresh agents. The judge was a hidden acceptance test that neither agent saw. With the template, the solution passed 9/9 in 43 lines, using the core's `faceChanged`. Without it, the solution passed 8/9 in 74 lines with four guessed thresholds: a face seen at 80 degrees or 3 m turned the page. Details, limits and how to re-run are in `eval/page-turner/`.

## Rules that keep it a skeleton

- The core has no application vocabulary. `pnpm lint:vocab` enforces a deny-list.
- The core imports only zod, never the kit, apps, DOM or wall clock. `pnpm lint:arch` and `pnpm lint:purity` enforce this.
- Ghost use cases must pass without changing the core. If one fails on a valid scene, fix the core, not the test.
- With a moving camera and no visible reference, `moved`, `placedOn`, `liftedFrom`, `enterZone` and `leaveZone` are switched off rather than guessed, and a twist that could be the head turning is reported as `uncertain` (`unobservable`), not as `rotated`. Each event declares what it needs in `EVENT_CATALOG[name].requires`.

## Talking Objects (app 1)

A sighted helper (a relative, a carer, a pharmacist) prepares everyday things on a computer: ketchup, mustard, spice jars, cans, cleaning products, medicine boxes. The app prints small stickers for boxes, bottles and jars. The helper pairs the phone of the person they help once, with a QR code; after that every product they save or delete reaches that phone by itself, silently. The person wears the phone on a head or chest strap (glasses-first design, glasses bridge not built) and hears the name and note of the object in their hand only, never of objects on a shelf. The voice is pre-generated with ElevenLabs when the helper saves a product (key kept in AWS Secrets Manager); the device voice is the fallback. It is an assistive tool, not a medical device.

- Helper desk: https://djgptdc7lb9td.cloudfront.net/talking-objects/helper.html (public demo, no login: every visitor gets a separate session; ElevenLabs voices are capped at 20,000 characters a day, then the device voice is used)
- User: https://djgptdc7lb9td.cloudfront.net/talking-objects/index.html
- Voice: ElevenLabs "Sarah", English only (`eleven_turbo_v2_5` with `language_code: "en"`). Change it with `node infra/talking-voice.mjs set <elevenlabs-key> <voice-id>`

## Monster Mash (card game)

Live: https://djgptdc7lb9td.cloudfront.net. Add `?calm=1` to the URL for players who do not want the ending surprise (sudden face and loud sound).

## Known limits

- **Test data is synthetic.** Fixtures are generated from scenes with the core's own projection maths. Two checks
  break that circle: OpenCV `solvePnPGeneric` golden poses for IPPE, and the real OpenCV.js detector on rendered
  marker images. No session recorded with a real camera is in the suite yet (`R` in the game records one).
- **Ghost history.** The five original ghost cases were written in the same commit as two core changes and their
  scenes were adjusted then (extra reference markers, positions). Since that commit they have not been edited except
  for one documented `realismAllows` entry (`ghost-cubes`, commit 2cdbb6b, when hand occlusion was added to the
  harness). `ghost-dial` was written in the same commit as the step rotation mode, so it is not independent evidence.
  The independent evidence is three cases written blind by fresh agents that read only the public docs, never the
  core's implementation, and passed without any core change: `ghost-volume-knob` (step rotation), `ghost-museum-distance`
  (`focus.maxDistance`: a far label is never described, even when large and centred) and `ghost-tiny-markers`
  (`confidence.ramps`: 9 mm markers, which give only `uncertain` with the defaults). Each core option that was added for
  one app now has a second, independently written use case.
- **Phones.** Detection runs on a 640-pixel-wide image in a Web Worker; timing on a mid-range phone and Safari iOS
  has not been measured. Background/foreground handling follows the Page Visibility API and is untested on iOS.
- OpenCV.js is the full 13 MB npm build (cached offline by the service worker). A minimal build is not done.
- Calibration uses a field-of-view estimate (confidence is capped). ChArUco calibration is not implemented.
