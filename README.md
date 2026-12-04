# Tangible

[![License: MIT](https://img.shields.io/badge/license-MIT-0f766e.svg)](LICENSE)
[![Kiro: Skeleton Crew](https://img.shields.io/badge/Kiro-Skeleton%20Crew-5b21b6.svg)](#how-we-built-it-with-kiro)
[![Core: zod only](https://img.shields.io/badge/core-TypeScript%20%C2%B7%20zod%20only-1d4ed8.svg)](packages/core)
[![Live demos](https://img.shields.io/badge/demos-live-c4001a.svg)](https://djgptdc7lb9td.cloudfront.net)

**Turn printed paper markers into physical interactions for any web app.**

![Monster Mash: two paper cards, two 3D monsters anchored on them](docs/screenshots/monster-fight.png)

Stick an ArUco marker on a box, a card, a jar or a knob. Tangible tells your app *what happened to the object*, not
"marker 7 detected": it was **picked up**, **flipped**, **turned one notch**, **put on the shelf**, **brought near**
another one. Any camera position (overhead, in front, at the side, on the head, in the hand), any marker orientation,
no backend, a browser and printed paper. When it is not sure, it says `uncertain` instead of guessing.

It is a template (Kiro hackathon, *Skeleton Crew* track): a small generic engine, kit bricks, deterministic replay
so agents and tests work without a camera, deep Kiro tooling, and two very different apps built on it.

| Demo | What it shows | Try it |
|---|---|---|
| **Monster Mash** | Two-player card duel. Fixed camera, 3D monsters anchored on the cards, physical selection by turning a card a quarter turn, optional phone-as-camera over WebRTC. | https://djgptdc7lb9td.cloudfront.net (add `?calm=1` to skip the jump scare) |
| **Talking Objects** | An assistive app for blind and low-vision people. A helper labels everyday products and prints small stickers; the person picks a product up and hears its name in a natural voice. Head or hand-held phone camera, audio only. | Helper desk: https://djgptdc7lb9td.cloudfront.net/talking-objects/helper.html · Phone: https://djgptdc7lb9td.cloudfront.net/talking-objects/index.html |

## Screenshots

Two apps on the same engine, plus the developer page. All captured with Chrome's fake camera by `pnpm screenshots`.

| Monster Mash: title | Monster Mash: choose by turning the card |
|---|---|
| ![Title screen](docs/screenshots/monster-start.png) | ![Selection](docs/screenshots/monster-select.png) |

| Talking Objects: helper desk | Pair the phone once | The phone says what you picked up |
|---|---|---|
| ![Helper desk with illustrated products and their real sticker codes](docs/screenshots/helper-desk.png) | ![Pairing QR code](docs/screenshots/helper-pairing.png) | ![Phone: last heard Cornflakes](docs/screenshots/phone-heard.png) |

| Devtools: live camera, overlay, frames, registry validation |
|---|
| ![Devtools live page](docs/screenshots/devtools-live.png) |

## An app is one config and a few handlers

```ts
import { createTangible, preset } from "@tangible/core"
import { browserCamera, systemClock } from "@tangible/source-browser"

const t = await createTangible({
  registry,                        // objects, markers, references, surfaces, zones, app data (zod-validated)
  camera: preset("egocentric"),    // how the camera may move: fixed, handheld, egocentric...
  source: browserCamera(),         // or replaySource(fixture) in tests: same events, no camera
  clock: systemClock(),
})
t.on("focus", ({ object }) => say(nameOf(object)))
t.on("faceChanged", ({ object, to }) => showFace(object, to))
t.on("enterZone", ({ zone }) => play("ding"))
t.on("uncertain", () => askToHoldStill())   // never guess
```

Events: `appear` / `disappear`, `focus` / `unfocus`, `moved`, `rotated` (settled or step-by-step notches),
`tilted`, `faceChanged`, `upFaceChanged`, `placedOn` / `liftedFrom`, `near` / `apart`, `enterZone` / `leaveZone`,
`uncertain`, `ambiguous`. Every event carries a confidence. The catalogue, with what each event needs to be observable,
is `EVENT_CATALOG` (also served by the MCP tool `list_events`).

## Five-minute start

Requirements: Node 22+ and pnpm 11.

```sh
git clone https://github.com/Thomas-Sks/tangible && cd tangible
pnpm install                                  # also installs the git pre-commit guard
pnpm check                                    # types, architecture rules, core vocabulary and purity, 300+ tests
pnpm --filter @tangible/devtools dev          # live page: camera, overlay, event log, recorder, marker sheets
pnpm replay fixtures/data/ghost-chess.jsonl fixtures/registries/ghost-chess.json   # events of a recorded session
pnpm game                                     # build and open Monster Mash locally
```

Start your own app from Kiro (or any MCP client) with the tool `scaffold_app`, then run `pnpm install`. It creates
`apps/<name>` with a registry, a data schema, handlers with an injected output, a replay scene and test, the debug
panel and session recorder (keys T and R), offline support, and a spec in `.kiro/specs/<name>`. Print markers from the
devtools page or with `generate_marker_sheet`, at 100 %, and measure one: its side in metres is `size` in the registry.

## Run the two apps locally

The live demos above need nothing installed. To run them from the source (a laptop webcam works on `localhost`;
phones only allow the camera over HTTPS, so use the live links on a phone):

| App | Command | Notes |
|---|---|---|
| Monster Mash | `pnpm game` | Fully local. Print the cards with `pnpm game:cards`. For the phone-as-camera mode, also run the local relay: `pnpm --filter @tangible/source-phone signaling`. |
| Talking Objects | `VITE_TALKING_API=https://uu3hnpmm6d.execute-api.eu-north-1.amazonaws.com pnpm --filter @tangible-app/talking-objects dev` | Open `http://localhost:5173/helper.html` (helper desk) and `http://localhost:5173/index.html` (user). Pairing and the ElevenLabs voice use the deployed API, which accepts `localhost:5173` (the dev server is pinned to that port). Without `VITE_TALKING_API`, products and stickers still work and the device voice is used, but the phone cannot be paired. |

The optional AWS stack (site, phone relay, Talking Objects API) is described in `infra/README.md` and deployed with
`pnpm deploy`.

## How it is built

```
camera / phone / replay file
        │  corners of each marker (OpenCV.js ArucoDetector in a Web Worker)
        ▼
packages/core   pure TypeScript, depends only on zod, no DOM, no clock
        │  pose (IPPE, both planar solutions) → object pose → frame → tracking → events + confidence
        ▼
your app        handlers → output (3D, sound, voice, UI)   ← output never lives in the core
```

| Package | Role |
|---|---|
| `core` | Pose, multi-marker fusion, reference frames, tracking, events, confidence, registry, rules, strict threshold validation, replay helpers. |
| `source-browser` | Camera and the OpenCV.js detector in a worker; recovers from stalls, frozen images, muted tracks. |
| `source-replay` | Replays and records sessions (instant for tests, real time for viewing), adapter contract test, `pnpm replay`. |
| `source-phone` | A phone's rear camera streamed to the screen over WebRTC (pairing relay, configurable ICE servers). |
| `motion-device` | Device motion as gravity in the camera frame. |
| `three` | Anchors Three.js objects on tracked poses (OpenCV to Three.js axes). |
| `devtools` | Marker sheets (PDF/SVG), debug overlay and HUD, live page. |
| `mcp` | MCP server for agents (10 tools, below). |

Apps (`apps/card-game`, `apps/talking-objects`) are composition roots and use only the public exports.
`infra/` is an optional AWS demo stack (static site, WebSocket relay for the phone camera, the Talking Objects voice
API with the ElevenLabs key kept in Secrets Manager). The template and the core never need a backend.

## Proof that the core stays generic

- **No app vocabulary in the core.** A deny-list lint fails on words like card, medicine, table or voice.
- **Ghost use cases.** Replay tests for apps nobody will build (chess, shelf inventory, escape game, museum labels,
  chemistry cubes, volume knob, tiny-marker stock tray...). If one fails, the core is fixed, never the test; agents
  cannot edit them (see the guards below).
- **Written blind.** Three ghost cases were written by fresh agents that read only the public docs, never the core's
  code, and passed with no core change. Each core option first added for one app (step rotation, `focus.maxDistance`,
  `confidence.ramps`) now has such an independent second use case.
- **With and without the template.** Two fresh agents got the same task ("flip a card to turn a page") and a hidden
  acceptance test: 9/9 with the template (43 lines, using `faceChanged`), 8/9 without (74 lines, four guessed
  thresholds). One run, published with its limits in `eval/page-turner/`.

## How we built it with Kiro

Tangible was built end to end with Kiro (60+ commits), in this order. Every step left something in `.kiro/` that the
next step, and the next agent, could use.

1. **Steering before code.** The first commit contains no code: steering, the core spec, the hooks and the app-spec
   template. The steering fixes the product (what we sell is "picked up", never
   "marker 7 detected"), the tech choices (validated: zod, OpenCV.js, `DICT_4X4_50`), the structure, and the
   architecture rules (pure core, no app words, two use cases before anything enters the core). They stay loaded on
   every request, so every later change was made under the same rules.
2. **Spec-driven core.** `.kiro/specs/core` holds 47 EARS requirements ("WHEN ... THE SYSTEM SHALL ..."), the
   design (including decision B: computing both planar pose solutions ourselves, because OpenCV.js does not expose
   `solvePnPGeneric`) and 17 tasks executed in order. Each app then got its own spec from the app template
   (`.kiro/templates/app-spec`), before any app code.
3. **Hooks as guardrails, not reminders.** On save, Kiro runs the architecture lint, the core vocabulary and purity
   lint, the core regression tests and the registry validation. After each spec task it runs the full check.
   Two hooks block: an agent's `git commit` runs `pnpm check` first, and no agent can edit an existing ghost test,
   so the core cannot be bent to pass its own proof.
4. **An MCP server written for agents.** Ten tools let an agent build without a camera: scaffold an app, register
   objects and zones, print marker sheets, synthesize a scene, replay it, and `explain_events` (why an event fired or
   did not). The same server ships in the Power, with skills (build an app, recipes, debug and tune, write a ghost
   test, add a detection source) and the synced steering.
5. **Agents to challenge the work.** Fresh sub-agents with no context reviewed the core, reproduced every reported bug
   with a test before it was fixed, wrote three ghost use cases blind from the public docs only (each passed with no
   core change), and ran the with/without-template evaluation in `eval/page-turner/`.
6. **Deployment from Kiro.** The AWS demo stack (CloudFront site, WebSocket relay, voice API with the ElevenLabs key
   in Secrets Manager) was deployed and tested through the AWS API MCP server.

| Kiro feature | In this repo |
|---|---|
| Steering | Product, structure, tech, architecture always loaded; events, camera, API and app-building docs load by file match; pitfalls load automatically when relevant. `AGENTS.md` for any agent. |
| Specs | `.kiro/specs/` for the core and both apps (requirements, design, tasks), and an app-spec template used by `scaffold_app`. |
| Hooks | On save: architecture and vocabulary lint, core regression tests, registry validation. After each spec task: full check. **Blocking guards:** an agent's `git commit` runs `pnpm check` first (`commit-gate`); agents cannot modify existing ghost tests (`ghost-lock`). |
| MCP server | `list_events`, `validate_registry` (with the app's data schema), `register_object`, `add_zone`, `add_surface`, `generate_marker_sheet`, `synthesize_fixture`, `run_replay`, `explain_events` (why an event fired or did not), `scaffold_app`. Writes are locked: real paths only, per-tool file types, no overwrite unless asked, ghost files read-only. Declared in `.kiro/settings/mcp.json`. |
| Power | `power/`: skills (build an app, recipes, debug and tune, write a ghost test, add a detection source), synced steering, MCP config. Outside this repo, set `TANGIBLE_ROOT` to a clone. |

## Honest limits

- Without calibration the camera's field of view is estimated: live confidence is capped at 0.7 and distances can be
  off by about 20 % on wide phone cameras. ChArUco calibration is not built.
- With a single moving camera and no reference, some motions are physically unobservable (a twist of the head looks
  like a twist of the object): the core reports `uncertain` rather than guessing.
- The packages are not published to npm: use the template by cloning it.

## License

MIT, see `LICENSE`.
