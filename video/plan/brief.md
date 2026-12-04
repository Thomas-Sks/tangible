# Brief: Tangible video (Kiroween, Skeleton Crew track)

## Goal
Show judges and developers why Tangible exists, what the skeleton contains, how many
different apps it can carry, then show the two apps built on it.

## Audience and channel
Kiroween judges (criteria: Potential Impact, Technological Implementation with deep use of
Kiro, Design, Innovation) and developers. Uploaded as the submission video.

## Output
- **16:9 only**, 1920x1080, 30 fps. **Total length: 175 s** (hard maximum 180 s).
- No 9:16 version.
- **No captions** (`captions: 'none'`).
- **Presenter webcam bottom-left**, recorded after the cut: reserve the zone
  (`facecam.reserve: true`). The presenter speaks over the video; the script is still written
  as the voice-over the presenter will read.

## Story (in this order)
1. Problem: a camera says "marker 7 detected", not "the object was picked up". Every project
   redoes pose maths, assumes a table, and can only be tested with a camera plugged in.
2. Why the skeleton: high-level events for any camera position, deterministic replay without a
   camera, an app is one config and a few handlers, cost of a browser and printed paper.
3. What it contains: pure TS core (zod only), kit bricks (OpenCV.js worker source, replay,
   Three.js anchors, device motion, devtools), MCP server (7 tools), Kiro tooling (steering,
   specs, hooks, Power with 3 skills), ghost use-case tests. Real product footage: the devtools
   live page replaying a fixture (overlay + event log), no camera.
4. Many use cases: ghost use cases that pass without changing the core (chess, shelf inventory,
   escape game, museum labels, chemistry cubes, dial, volume knob); `ghost-volume-knob` was
   written blind by an independent agent and passed without any change.
5. App 1 demo, **Talking Objects** (assistive: helper desk prints stickers, phone on a head or
   chest strap speaks the name and note of the object in hand). **45 s placeholder slot**
   `public/demo-talking.mp4`, with an explainer panel.
6. App 2 demo, **Monster Mash** (face-to-face card game, paper cards summon 3D Halloween
   monsters, fight by moving and flipping cards). **45 s placeholder slot**
   `public/demo-monster.mp4`, with an explainer panel.
7. Close: Tangible, one line, repo link.

## Look
Premium dynamic SaaS launch film (same craft as the reference project), with a restrained
Halloween touch. Palette from the repo's own tokens (`apps/card-game/src/style.css`):
night `#120a22`, night-2 `#1d1036`, ghost violet `#b48cff` (main accent), pumpkin `#ff8a2a`
(secondary accent, rare), bone `#f4ecdf` text, muted `#c8bcd8`. Display font Inter Tight;
Creepster only for the word "Kiroween" / the title moment. Halloween motifs: fog and drifting
particles on the backdrop, candle-glow light leak, ArUco markers turning into pixel ghosts
(signature motif). Never costume-like.

## Facts source
`README.md`, `.kiro/steering/*.md`, `.kiro/specs/*/requirements.md`, `power/`, `packages/*`.

## Product and fake data
- Devtools live page: `pnpm --filter @tangible/devtools dev`; it can load a fixture
  (`fixtures/data/*.jsonl`) and replay it with a virtual clock, so no camera is needed.
- The two apps are not recorded here: the user supplies their demo videos later.
