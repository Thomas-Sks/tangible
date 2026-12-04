# Spec: Tangible video (Kiroween, Skeleton Crew)

## GOAL

In 175 s, a developer or judge understands why Tangible exists, sees what the skeleton contains
running for real (devtools replaying a fixture, no camera), believes it carries many different apps
(7 ghost use cases), then watches the two apps built on it.

## OUTPUT

| Item | Value |
|---|---|
| Formats | **16:9 only**, 1920x1080, 30 fps. **No vertical format** (no 9:16 composition, no 9:16 script). |
| Length | **175 s = 5250 frames** (tolerance ± 1 s = ± 30 frames; hard max 180 s). |
| Captions | `captions: 'none'`. No burned-in text of the voice-over. |
| Facecam | `facecam.reserve: true`. Circle 346 px, bottom-left inside title-safe: x 96–442, y 680–1026. Nothing important (headline, chip, zoom target, footage UI being discussed) rests in that zone. Shrinks to 60 % during zooms. |
| Voice | The presenter reads `script.md` live over the cut (webcam added afterwards). The render carries music + sfx + demo audio only. |
| Demo slots | `public/demo-talking.mp4` and `public/demo-monster.mp4`, **exactly 45.0 s each (1350 frames)**, played in full, never trimmed or sped up. Until the files exist, a placeholder (night-2 card with the app name and a 45 s progress bar) fills the frame. |

### Timeline (net on-screen time; sums to 175 s)

Durations are net. Transition overlaps are added to the incoming scene's sequence (`durationInFrames
= net + transition frames`) so the final timeline still totals 5250 frames. Overlaps into or out of a
demo slot are always borne by the neighbouring non-demo scene: the 1350 frames of footage are fully
visible.

| # | id | act | concept | Start s | Net s | Frames |
|---|---|---|---|---|---|---|
| 1 | `hook-marker` | hook | kinetic-type | 0.0 | 3.0 | 90 |
| 2 | `hook-event` | problem | spotlight (one event chip) | 3.0 | 4.0 | 120 |
| 3 | `hook-pains` | problem | exploded (3 pain cards) | 7.0 | 6.0 | 180 |
| 4 | `reveal` | reveal | illustration (ArUco → pixel ghost, title) | 13.0 | 5.0 | 150 |
| 5 | `why-camera` | feature | chart (16 event chips cascade + 4 camera presets) | 18.0 | 2.5 | 75 |
| 6 | `why-replay` | feature | timeline (fixture lines → same events twice) | 20.5 | 3.0 | 90 |
| 7 | `why-config` | feature | spotlight on real README code | 23.5 | 3.5 | 105 |
| 8 | `why-cost` | feature | illustration (browser + printed marker sheet) | 27.0 | 3.0 | 90 |
| 9 | `contains-stack` | feature | exploded (4 layers, camera moves layer to layer) | 30.0 | 13.5 | 405 |
| 10 | `contains-devtools` | proof | product-full (devtools footage) | 43.5 | 10.5 | 315 |
| 11 | `ghosts-rail` | feature | exploded rail of 7 cards with real fixture quads | 54.0 | 10.5 | 315 |
| 12 | `ghost-blind` | climax | counter (+ turning knob) | 64.5 | 6.5 | 195 |
| 13 | `talking-intro` | feature | kinetic-type | 71.0 | 3.0 | 90 |
| 14 | `talking-demo` | feature | product-split (user footage + explainer) | 74.0 | 45.0 | 1350 |
| 15 | `monster-intro` | feature | kinetic-type | 119.0 | 3.0 | 90 |
| 16 | `monster-demo` | feature | product-split (user footage + explainer) | 122.0 | 45.0 | 1350 |
| 17 | `close` | cta | cta | 167.0 | 8.0 | 240 |
| | | | | **Total** | **175.0** | **5250** |

Non-demo time: 85 s (13 + 5 + 12 + 24 + 17 + 3 + 3 + 8). Something new every 2–4 s in scenes 1–12:
inside the long scenes (9, 10, 11) a new element, camera move or spotlight lands at least every 3.5 s
(beats listed in `script.md`).

## LOOK

Tokens (all from `src/theme.ts`, never hex in scenes):

| Role | Token |
|---|---|
| Stage / backdrop base | `theme.canvas` `#0b0616`, aurora `theme.aurora` |
| Panels, slot frame | `theme.panel` `#120a22` |
| Cards, chips | `theme.card` `#1d1036`, raised `theme.elevated`, hairline `theme.line` 1 px |
| Headlines | `theme.text` (bone `#f4ecdf`) |
| Body, bullets | `theme.body`; secondary `theme.muted`; helper `theme.faint` |
| Main accent (the one chromatic signal) | `theme.accent` ghost violet `#b48cff`; `accentDeep` for pressed/filled; `accentSoft` for chip fills |
| Secondary accent (rare) | `theme.pumpkin` `#ff8a2a`: **max one element per scene, and only in scenes 4 (candle glow), 12 (the "0" counter), 15 (Monster Mash title underline)**. Never on text body. |
| CTA | `theme.ctaBg` bone with `theme.ctaText` |

`theme.slime` is not used.

Fonts:
- Display: Inter Tight (`theme.fontDisplay`), weights 400/500/600, never above 600. Tracking by `theme.tracking(px)`.
- Body, chips, code, event names: Inter (`theme.fontBody`) with `font-variant-numeric: tabular-nums`.
- **Creepster**: loaded only in scene 4 (`@remotion/google-fonts/Creepster`), only for the word "Kiroween". Nowhere else.

Sizes (px, 1920x1080): hero title 140 · headline 72 · sub-headline 44 · explainer title 44 ·
bullet 28 · chip / event name 28 · code 26 · small label 22 · counter 180.
Line length ≤ 32 characters for headlines.

Radii: cards and panels `theme.radius.card` = 10; chips and controls `theme.radius.control` = 3;
browser/slot frame 10; facecam circle.

Layout: title-safe 96 px sides, 54 px top/bottom. Product and footage frames sit right of the facecam
column: frame x 500–1824 (1324 px wide). Explainer panel x 96–460, y 96–640 (above the facecam).
Demo footage is fitted `object-fit: contain` in the frame; if the user's footage is portrait (phone),
the frame becomes a phone-shaped card centred at x 1160, height 920, and the explainer widens to x 96–760.

Atmosphere (Halloween, restrained):
- Backdrop on every scene: aurora mesh from `theme.aurora` + grain 4 % + **fog**: 2 layers of soft
  noise drifting at 8 px/s and 14 px/s (parallax), opacity 10–18 % + **particles**: 40 dust motes,
  1.5–3 px, `theme.muted` at 25–40 %, rising 6–20 px/s, seeded with `random(seed)`. Never pauses across cuts.
- **Candle-glow light leak**: exactly once, the `light-leak` transition into scene 4, tinted pumpkin → bone.
- **Signature motif, ArUco → pixel ghost**: a 6x6-cell ArUco (DICT_4X4_50 marker drawn as cells, 4x4
  data + black border) whose cells re-arrange into a 6x6-cell pixel ghost (violet). Cells move with
  staggered springs (base 3 frames, `Math.pow(i, 0.8)`). Used exactly 3 times: scene 4 (hero, full size
  400 px), scene 11 (each card's marker becomes a 40 px ghost when its event lands), scene 17 (small,
  beside the wordmark). Draw real marker bit patterns (ids 1, 7, 10 from DICT_4X4_50), never random cells.
- No costume imagery: no bats, cobwebs, cartoon pumpkins, blood, skulls.

## MOTION

Curves (bezier):
- expo-out `(0.16, 1, 0.3, 1)`: entrances, zoom in, counters.
- smooth `(0.25, 0.1, 0.25, 1)`: chip state changes, highlight moves.
- dramatic `(0.7, 0, 0.3, 1)`: camera moves between layers in scene 9, scene 12 punch-in.
- gentle `(0.4, 0, 0.6, 1)`: ambient tilt, fog, particles.

Springs:
- precise `{ damping: 200, stiffness: 300 }`: chips, bullets, event log callouts.
- heavy `{ damping: 200, stiffness: 80, mass: 2 }`: product frame, slot frame, layer cards in scene 9.
- hero overshoot `{ damping: 12, stiffness: 200, mass: 0.5 }`: one landing per scene max. Used in
  scene 2 (event chip), 4 (ghost lands), 12 (the "0" counter), 17 (wordmark).

Durations (frames @30):
- Micro (cell flip, press): 4. UI (chip, bullet): 9. Panel/frame entrance: 18. Decorative sweep: 24.
- Entrance = opacity (first 1/3 of the move) + translateY 24 px or scale 0.94 → 1 + blur 8 → 0 px.
  Exits mirror it in 12 frames. Masked reveal for every headline (clip from below, 14 frames).
- Light sweep after each hero landing: diagonal band 25 % opacity, 21 frames.
- Stagger: `Math.pow(i, 0.8) * 4` frames (chips, bullets, tool names, cards).
- Secondary moves: 60 % of hero distance, start 4 frames later.
- Ambient tilt on every product/card group: 3° X, 4° Y, period 240 frames, gentle.
- Parallax: back (fog) 1×, mid (cards/frame) 1.8×, front (headlines, chips) 2.6×.
- Counters: expo-out over 36 frames, tabular figures, final value holds ≥ 30 frames.
- Spotlight (scene 7 code, scene 10 log rows): rest dims to 35 %, target scales 1.08, 45 frames.
- Footage zoom (scene 10): only from capture `zoom: true` clicks; otherwise use `spotlights`/`callouts`
  (log rows), scale 1.6× on the event log for its spotlight, in 27 frames expo-out, hold ≥ 54 frames.
- Scene 9 camera: one dramatic move per layer (Z travel 600 px + rotateX 14° → 6°), 24 frames,
  `perspective: 2000px`, then holds still while the line is read.
- Demo slots: frame enters with heavy spring (18 frames), ambient tilt reduced to 1.5° (never
  distracting from user footage), explainer bullets land on the suggested lines' cue times.

## TRANSITIONS

Incoming transition per scene (names from `src/kit/transitions.ts`; never the same twice in a row;
complex transitions only into shots ≥ 3 s):

| Into scene | Transition | Frames | Why |
|---|---|---|---|
| 1 `hook-marker` | none (first frame already moving) | 0 | — |
| 2 `hook-event` | `flip` | 18 | raw detection → high-level event (before/after) |
| 3 `hook-pains` | `push` | 16 | next step of the problem |
| 4 `reveal` | **`light-leak`** (candle glow, the only one) | 22 | title moment |
| 5 `why-camera` | `cut` | 0 | hard cut on the beat; shot is 2.5 s |
| 6 `why-replay` | `whip-pan` | 12 | sibling promise |
| 7 `why-config` | `push-cut` | 12 | punch into code |
| 8 `why-cost` | `push` | 16 | next promise |
| 9 `contains-stack` | `mask-wipe` | 14 | section change: what it contains |
| 10 `contains-devtools` | `zoom-through` | 14 | dive from the devtools layer card into the real page |
| 11 `ghosts-rail` | `iris` | 18 | opens from a marker outline in the overlay |
| 12 `ghost-blind` | `push-cut` | 12 | punch-in on the volume knob card (climax) |
| 13 `talking-intro` | `mask-wipe` | 14 | tone change: apps |
| 14 `talking-demo` | `zoom-through` | 14 | intro title dives into the slot frame |
| 15 `monster-intro` | `whip-pan` | 12 | sibling app |
| 16 `monster-demo` | `push` | 16 | content keeps moving |
| 17 `close` | `iris` | 18 | wordmark reveals from a point |

Biggest moments: `light-leak` at the reveal (scene 4); `push-cut` + hero overshoot counter at the
climax (scene 12). Internal changes inside scenes 9 and 11 are camera moves, not transitions.

## SOUND

- Music optional, 120 BPM (one bar = 2 s = 60 frames): put transitions into scenes 4, 9, 11, 13, 17
  on bar lines. Music −16 dB under the presenter's voice in non-demo scenes; **−30 dB (bed only) during
  demo slots**, so the apps' own audio (Talking Objects speaks object names; Monster Mash sounds) is
  heard at 0 dB.
- Whoosh 3 frames before every non-`cut` transition; `whip` on the 2 `whip-pan`s.
- `click` on the "Open recording" click in scene 10; `switch` on each event chip landing in scene 5
  (max 6 sounds, every other chip).
- `ding` exactly twice: ghost landing in scene 4, "passed" in scene 12.
- Mix: demo audio > (presenter voice, added later) > sfx (−18 dB) > music. No meme or Halloween
  novelty sounds (no howls, screams, creaks). Only `whoosh`, `whip`, `click`, `switch`, `ding`.

## BANNED (project-specific additions)

- Any 9:16 composition or vertical crop; any caption track.
- Content resting in the facecam zone (x 96–442, y 680–1026).
- Trimming, speeding up, or covering the demo footage with panels; the explainer sits beside it.
- Creepster outside the word "Kiroween" in scene 4; pumpkin outside scenes 4, 12, 15 or on more than one element per scene.
- Costume Halloween imagery (bats, webs, cartoon pumpkins, blood, skulls, dripping fonts other than the one Creepster word).
- Calling fixtures "recorded with a camera" or "real sessions": they are **synthetic** (README, Known limits).
- Claims not in the repo: phone performance, Safari iOS, accuracy percentages, prices, user numbers,
  "AI-powered", "works everywhere".
- Showing secrets or personal data in any footage: ElevenLabs key, helper code, CloudFront helper URL with code, QR codes with real list ids.
- Invented event names or tool names; the 16 event names and 7 tool names are listed exactly below.
- Fake devtools UI: scene 10 is the real page; mock-ups of it are banned.

## QA (critic checks first)

1. Total = 5250 frames (± 30); scenes 14 and 16 each show exactly 1350 frames of the user's footage, unclipped, at rate 1.
2. Nothing rests in the facecam zone; no captions; no 9:16 output.
3. Every number on screen matches the repo:
   - 16 event types (`EVENT_CATALOG`, `packages/core/src/domain/events/catalog.ts`): appear, disappear,
     focus, unfocus, moved, rotated, tilted, faceChanged, liftedFrom, placedOn, near, apart, enterZone,
     leaveZone, uncertain, ambiguous.
   - 7 MCP tools (`packages/mcp/src/server.ts` registerTool): list_events, validate_registry,
     register_object, generate_marker_sheet, synthesize_fixture, run_replay, scaffold_app.
   - 7 ghost use cases (`fixtures/scenes/index.ts` `ghosts`): chess, inventory, escape, museum, cubes, dial, volume-knob.
   - 5 camera configurations in the replay matrix (`matrix`): overhead flat, front wall, side grazing, head held, hand cube.
   - 5 Kiro hooks (`.kiro/hooks`): core-regression, ghost-integrity, guard-architecture, registry-check, task-check.
   - 7 steering files (`.kiro/steering`): architecture, camera, events, pitfalls, product, structure, tech.
   - 3 specs (`.kiro/specs`): core, card-game, talking-objects.
   - Power with 3 skills (`power/skills`): add-detection-source, build-tangible-app, write-ghost-test.
   - Core runtime dependency: zod only (`packages/core/package.json`).
   - Kit packages (`packages/`): source-browser, source-phone, source-replay, three, motion-device, devtools.
4. `light-leak` used once (scene 4); no transition name twice in a row; ≥ 3 names used (12 used).
5. Each spoken line within 2.3 words/s of its scene (see `script.md`); no line needs to be sped up.
6. Halloween restraint: fog/particles subtle, one candle glow, motif used 3 times, Creepster once.
7. Scene 10 footage readable: log rows legible after spotlight; overlay outlines visible.

## FOOTAGE (for the capture agent)

**What**: the devtools live page replaying the **`ghost-chess`** fixture, no camera. Picked because it
produces the widest set of visible events in 9 s from one fixed overhead view, with a reference board
(yellow outline) and three pieces (cyan outlines, axes, labels):

| Fixture time | Expected events (from `fixtures/scenes/ghost-chess.ts` `expect`) |
|---|---|
| ~0–0.2 s | `appear` p1, p2, p3 |
| 1.5–3.5 s | `leaveZone` p1 (zone=s1), `enterZone` p1 (zone=s2) |
| 4.0–5.0 s | `liftedFrom` p2 (surface=grid) |
| ≥ 5.5 s | `leaveZone` p2 (zone=s3), `enterZone` p2 (zone=s4) |
| 5.8–7.0 s | `placedOn` p2 (surface=grid) |
| 7.0–8.0 s | `disappear` p3 (captured piece) |

Fixture: `fixtures/data/ghost-chess.jsonl` (272 lines = header + frames, 9 s, 1280x720 synthetic
intrinsics). Runner-up if chess misbehaves: `ghost-cubes` (faceChanged, near, rotated, apart) but its
registry needs computed cube-face quaternions, so prefer chess.

**How the page works** (`packages/devtools/app/main.ts`, `index.html`):
- Start: `pnpm --filter @tangible/devtools dev` → Vite on `http://localhost:5173/` (port may shift if busy).
- The registry comes from the `?registry=<url-encoded JSON>` query parameter (else a sample registry).
  It is shown in the "Registry" textarea. Use this JSON (transcribed from the chess scene; `marker(id,
  size)` = `{ id, size }`, squares from `sq()`):

```json
{"version":1,"dictionary":"DICT_4X4_50",
 "objects":[{"id":"p1","markers":[{"id":1,"size":0.04}]},{"id":"p2","markers":[{"id":2,"size":0.04}]},{"id":"p3","markers":[{"id":3,"size":0.04}]}],
 "references":[{"id":"board","markers":[{"id":10,"size":0.06}],
   "surfaces":[{"id":"grid","pose":{"position":[0.25,0.1,0],"rotation":[0,0,0,1]},"size":[0.6,0.3],"contactDistance":0.015}],
   "zones":[{"id":"s1","shape":"box","center":[0.15,0.05,0],"halfExtents":[0.03,0.03,0.05]},
            {"id":"s2","shape":"box","center":[0.15,0.15,0],"halfExtents":[0.03,0.03,0.05]},
            {"id":"s3","shape":"box","center":[0.35,0.15,0],"halfExtents":[0.03,0.03,0.05]},
            {"id":"s4","shape":"box","center":[0.35,0.05,0],"halfExtents":[0.03,0.03,0.05]}]}]}
```

  Verify it first without the browser: save it under `video/capture/` and run
  `pnpm replay fixtures/data/ghost-chess.jsonl video/capture/chess-registry.json`; the events above must appear.
- "Open recording" is a `<label class="file">` wrapping `<input id="open" type="file">`. Load the fixture
  with Playwright: click the label (`zoom: true`) while awaiting `page.waitForEvent('filechooser')`,
  then `chooser.setFiles('<abs path>/fixtures/data/ghost-chess.jsonl')`. Alternatively
  `page.setInputFiles('#open', …)` after a visible click on the label.
- On load the page clears the log, sizes the overlay canvas to 1280x720, sets the status to
  "Replaying ghost-chess (271 frames)…", then replays in real time on a virtual clock. The camera view
  stays black (no video) with the overlay drawn on it: marker outlines (cyan objects, yellow reference),
  ids + owner labels, object axes. Events are **prepended** to the "Events" list (newest on top) as
  `<time>s <name> <object> <confidence>% <extras>`; `uncertain`/`ambiguous` in yellow. At the end the
  status reads "Replayed ghost-chess: N events."
- Stats row under the view: Frame (stable frame name) and Absolute events (on, fixed camera) update live.

**Take** (one take, marks at boundaries; scene 10 uses 10.5 s from `replay-open` to `replay-done` + hold):
1. `rec.wait(1200)` on the loaded page with the chess registry in the textarea; click "Validate"
   (`zoom: false`) so the green line "Valid: 3 objects, 1 references, 4 markers (DICT_4X4_50)." shows.
   (Mark `validated`; this part is optional B-roll.)
2. `rec.mark('replay-open')`; click "Open recording" (`zoom: true`, `hold: 1.0`), set the file.
3. Let the 9 s replay play untouched; `rec.mark('replay-done')` when the status shows "Replayed";
   `rec.wait(1500)`.
- Viewport 1920x1080, page zoom 100 %. Check the first frame: the "Events" list must be visible on
  screen (it sits under Source, Registry and Marker sheet in the right panel, around y ≈ 800). If its
  top is below y 880, scroll the right panel/page by the minimum needed before `replay-open` so both
  the camera view (left) and at least 8 log rows (right) are in frame. Do not restyle the page.
- No secrets in this page; nothing to hide besides dev overlays (Vite error overlay must not appear).
- Output: `public/capture/screen.mp4` + `screen.events.json` (recorder defaults).

Storyboard hints for scene 10: spotlight the overlay as pieces move (capture s ≈ 1.5–3.5), then the
log rows `liftedFrom` / `placedOn` (≈ 4–7 s), callout "No camera" on the black view at ≈ 0.5 s,
callout "disappear: captured" at ≈ 7.5 s.

Real data for motion graphics (allowed, it is the product's own data): scene 11 cards may draw marker
quads straight from `fixtures/data/ghost-*.jsonl` (copy the needed files into `video/public/fixtures/`),
so each card animates the real synthetic scene. Event chips on cards come from each scene's `expect`.
