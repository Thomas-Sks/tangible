# Script: Tangible video (16:9 only)

Voice-over read live by the presenter (webcam bottom-left, added after the cut). No captions.
**No vertical format**: the brief asks for 16:9 only, so there is no 9:16 script.

Rate: budget = 2.3 words/s × duration. Words are counted by spaces; hyphenated words and
`faceChanged` count as one. Total: **175 s** (85 s narrated scenes + 2 × 45 s demo slots).

## Scenes 1–3: Hook / problem (13 s)

### 1 `hook-marker` · 3.0 s · budget 6.9
> A camera says: marker seven detected.

Words: **6** / 6.9
Screen: a single log line types in, `marker 7 detected`, raw corner numbers flicker beside it (from a
real fixture frame). Accent on "7".

### 2 `hook-event` · 4.0 s · budget 9.2
> Your app needs: the object was picked up.

Words: **8** / 9.2
Screen: `flip` to one event chip `liftedFrom` (hero overshoot) with the plain sentence "the object was
picked up" under it.

### 3 `hook-pains` · 6.0 s · budget 13.8
> Every project redoes pose maths, assumes a table, needs a camera to test.

Words: **13** / 13.8
Screen: three cards land 2 s apart, staggered on Z: "Pose maths, again" · "Assumes a table" ·
"Testable only with a camera plugged in".

## Scene 4: Reveal (5 s)

### 4 `reveal` · 5.0 s · budget 11.5
> This is Tangible: a skeleton that fixes it once.

Words: **9** / 11.5
Screen: candle-glow `light-leak`; an ArUco marker's cells re-arrange into a pixel ghost (ding on
landing); wordmark "Tangible" (Inter Tight 600, 140 px) and below it, small, "a Kiroween skeleton"
with "Kiroween" in Creepster (the only use).

## Scenes 5–8: Why the skeleton (12 s)

### 5 `why-camera` · 2.5 s · budget 5.75
> Any camera position, high-level events.

Words: **5** / 5.75
Screen: the 16 event names cascade as chips (source: `EVENT_CATALOG`); four camera preset icons
(overhead, front, egocentric, handheld) slide under them.

### 6 `why-replay` · 3.0 s · budget 6.9
> Deterministic replay, no camera needed.

Words: **5** / 6.9
Screen: JSONL fixture lines scroll into a "replay" box; the same event list comes out twice, rows
aligned, run 1 / run 2.

### 7 `why-config` · 3.5 s · budget 8.05
> An app: one config, a few handlers.

Words: **7** / 8.05
Screen: the real README snippet (`createTangible({ registry, camera, source, clock })` + three
`t.on(...)` handlers); spotlight on the config block, then on the handlers.

### 8 `why-cost` · 3.0 s · budget 6.9
> Cost: a browser and printed paper.

Words: **6** / 6.9
Screen: a browser window and a printed marker sheet (real sheet from `generate_marker_sheet`, ids 0–11)
slide together. No price shown.

## Scenes 9–10: What it contains (24 s)

### 9 `contains-stack` · 13.5 s · budget 31.05
Four layers on Z; the camera moves to each layer on the cue (dramatic curve, 24 frames), holds while
the line is read.

| Cue | Time in scene | Line | Words / budget | Layer shows |
|---|---|---|---|---|
| 9a | 0.0–3.5 s | A pure TypeScript core. Its only dependency: zod. | **8** / 8.05 | `packages/core`, badge "depends on: zod" |
| 9b | 3.5–7.0 s | Optional bricks: OpenCV.js worker, Three.js anchors, device motion. | **8** / 8.05 | source-browser, source-phone, source-replay, three, motion-device, devtools |
| 9c | 7.0–10.0 s | An MCP server with seven tools. | **6** / 6.9 | the 7 tool names, staggered |
| 9d | 10.0–13.5 s | For Kiro: steering, specs, hooks and a Power. | **8** / 8.05 | counters: 7 steering files · 3 specs · 5 hooks · Power, 3 skills |

Scene total: **30** / 31.05

### 10 `contains-devtools` · 10.5 s · budget 24.15
> The devtools replay a chess fixture, no camera. One piece changes square, one is lifted and placed,
> one leaves the board.

Words: **21** / 24.15
Screen: real devtools page (see spec FOOTAGE). Click "Open recording" (zoom), overlay draws the
board and pieces on a black view; spotlight on the overlay while p1 moves, then on the log rows
`enterZone` / `liftedFrom` / `placedOn`, callout on `disappear`.
Cue: "changes square" ≈ capture 2 s, "lifted and placed" ≈ 4–7 s, "leaves the board" ≈ 7.5 s.

## Scenes 11–12: Many use cases (17 s)

### 11 `ghosts-rail` · 10.5 s · budget 24.15
> Seven ghost use cases run as replay tests on one core: chess, inventory, escape game, museum,
> chemistry cubes, dial, volume knob.

Words: **21** / 24.15
Screen: a rail of 7 cards, one new card every 1.5 s, each drawing its fixture's real marker quads and
landing its key event chip (marker → pixel ghost when the chip lands):

| Card | Camera preset | Key event (from the scene's `expect`) |
|---|---|---|
| Chess | overhead | `enterZone` (square s2) |
| Shelf inventory | front | `placedOn` (lower shelf) → rule `stock-changed` |
| Escape game | handheld | `enterZone` (lock) → rule `unlock` |
| Museum labels | egocentric | `focus`, then `ambiguous` (two labels) |
| Chemistry cubes | overhead | `faceChanged` (+z → +y) |
| Dial | front | `rotated` (step, 90°) ×3 |
| Volume knob | front, 45° to the side | `rotated` (step, 30°): +1 +1 +1 −1 −1 |

### 12 `ghost-blind` · 6.5 s · budget 14.95
> A separate agent wrote the volume knob blind. It passed, no change.

Words: **12** / 14.95
Screen: punch-in on the volume knob card; the knob turns in 30° notches; headline "Written blind.
Passed unchanged."; counter "0" core changes (pumpkin, hero overshoot) with source line
"README · Known limits · ghost-volume-knob".

## Scenes 13–14: Talking Objects (3 s + 45 s)

### 13 `talking-intro` · 3.0 s · budget 6.9
> Built on it: Talking Objects.

Words: **5** / 6.9
Screen: "Talking Objects" title, sub "assistive · phone on a strap".

### 14 `talking-demo` · 45.0 s (fixed slot, `public/demo-talking.mp4`) · budget 103.5
Suggested lines; the presenter adapts them to the footage. **Stay silent while the app speaks an
object's name** (keep ≥ 10 s of the slot free of voice-over).

> A helper prepares products on a computer and prints small stickers. (11)
> They pair the phone once, with a QR code. After that, every saved product syncs by itself. (17)
> The phone rides on a head or chest strap. Pick up a jar: you hear its name and note. Objects on the
> shelf stay silent. (25)
> Under the hood it is one core event, focus, tuned to arm's reach. (13)
> An assistive tool, not a medical device. (7)

Words: **73** / 103.5 (≈ 32 s of speech, ≥ 13 s left for the app's own voice)
Explainer panel (lands bullet by bullet on the cues):
- Title: Talking Objects
- Helper prints stickers, pairs the phone once (QR)
- Phone on a head or chest strap
- Speaks only the object in hand: `focus` within 0.45 m
- Visual: a `focus` chip that lights up when an object is held.

Sources: README "Talking Objects"; `.kiro/specs/talking-objects/requirements.md` (K1 QR pairing,
U1 `focus` with `reachM` default 0.45 m, "assistive tool, not a medical device").

## Scenes 15–16: Monster Mash (3 s + 45 s)

### 15 `monster-intro` · 3.0 s · budget 6.9
> Second app: Monster Mash.

Words: **4** / 6.9
Screen: "Monster Mash" title (pumpkin underline, the scene's one pumpkin element), sub "face-to-face
card game".

### 16 `monster-demo` · 45.0 s (fixed slot, `public/demo-monster.mp4`) · budget 103.5
Suggested lines; leave room for the game's sounds.

> Two players face to face, one paper card each. (9)
> Twist the card to pick a monster, flip it to lock your choice. (13)
> Keep the cards apart to charge. Push yours toward the other to strike; flip it to shield. (17)
> Those are core events: rotated, faceChanged, near, apart. No game code in the core. (14)
> When the core doubts, the monster shows a question mark, and nothing happens. (13)

Words: **66** / 103.5 (≈ 29 s of speech)
Explainer panel:
- Title: Monster Mash
- Twist: choose a monster (`rotated`)
- Flip: lock or shield (`faceChanged`)
- Push together: strike (`near` / `apart`)
- Visual: two card shapes approach, a `near` chip fires, they separate on `apart`.

Sources: `.kiro/specs/card-game/requirements.md` (F3 `rotated` selects among 4 monsters, F4 flip locks,
C1–C5 charge / `near` strike / `apart`, U3 "keep apart to charge, push to strike, flip to shield",
D1–D3 "?" on doubt, no effect). Note: "flip it to shield" comes from U3; the presenter may drop it if
the footage does not show a shield.

## Scene 17: Close (8 s)

### 17 `close` · 8.0 s · budget 18.4
> Tangible. Paper markers in, high-level events out. Fork the skeleton from the repo below.

Words: **14** / 18.4
Screen: wordmark + small pixel ghost; line "Paper markers in. High-level events out."; repo URL on a
bone CTA plate. **Repo URL: TO SUPPLY** (the repository has no git remote configured; the user must
give the public URL before the build). The plate stays clear of the facecam zone.

## Totals

| Part | Seconds | Words | Budget |
|---|---|---|---|
| Narrated scenes (1–13, 15, 17) | 85.0 | 166 | 195.5 |
| Talking Objects slot | 45.0 | 73 (suggested) | 103.5 |
| Monster Mash slot | 45.0 | 66 (suggested) | 103.5 |
| **Total** | **175.0** | **305** | |

Narrated scenes average 1.95 words/s (15 % under budget, leaving silence for the screen).

## Number sources

| Number | Source |
|---|---|
| 16 event types | `packages/core/src/domain/events/catalog.ts` (`EVENT_CATALOG`), `.kiro/steering/events.md` |
| 7 MCP tools | `packages/mcp/src/server.ts` (7 `registerTool` calls), README layout table |
| zod only | `packages/core/package.json` dependencies |
| 7 ghost use cases | `fixtures/scenes/index.ts` (`ghosts`), `fixtures/data/ghost-*.jsonl` |
| Volume knob written blind, passed without change | README, "Known limits / Ghost history" |
| 7 steering · 3 specs · 5 hooks · 3 skills | `.kiro/steering/`, `.kiro/specs/`, `.kiro/hooks/`, `power/skills/` |
| 30° / 90° notches | `fixtures/scenes/ghost-volume-knob.ts`, `ghost-dial.ts` |
| 0.45 m reach | talking-objects requirements U1 (`reachM` default) |
| 4 monsters | card-game requirements F3 |
| Marker ids 0–11 on the sheet | devtools default "Ids 0-11" (`packages/devtools/app/index.html`) |
