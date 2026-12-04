# Review: Tangible video, round 1 (16:9 draft, half resolution)

Inputs viewed: `out/review/report.md`, `landscape-scenes.png`, `landscape-cuts.png`, all 88 frames in
`out/frames/video-16x9/` plus the sheet, and extra frames in `out/review/critic/` (light-leak, scene 9
layer change, scene 10 zooms, demo-slot boundaries, hard cut at 18 s). Out of scope by design: 9:16,
captions, empty facecam zone, demo placeholders, placeholder repo URL.

Measured: 175.00 s / 5250 frames (in tolerance). Slot boundaries: Talking Objects progress reads 0:00 at
74.0 s and 0:44 at 118.8 s, Monster Mash 0:00 at 122.0 s and 0:45 at 167.0 s, so the 45 s windows sit
clear of the transitions. No element rests in the facecam zone (x 96–442, y 680–1026). The numbers on
screen match the spec QA list (16 events, 7 tools, 7/3/5 Kiro counts, Power 3 skills, zod only, 7 ghosts).
Audio: sfx only, no music bed (−91 dB between hits); music is optional in the spec.

## P0

1. P0 · talking-intro / monster-intro / why-camera / why-replay · t=70.6–74.0 s, 119.0–122.0 s, 18–20.5 s,
   20.5–23.5 s · above the titles; above the preset row; above the run columns · banned items from
   `motion.md`: eyebrow labels with 01/02 numbering in letter-spaced caps ("APP 01", "APP 02"), and
   decorative tracked caps ("16 EVENTS · 4 CAMERA PRESETS", "RUN 1" / "RUN 2") → delete "APP 01" and
   "APP 02" entirely (the sub-line "assistive · phone on a strap" / "face-to-face card game" already
   carries the context); set the scene 5 and 6 labels in sentence case at 22 px `theme.muted`, tracking 0
   ("16 events · 4 camera presets", "Run 1", "Run 2") · keep the titles, the pumpkin underline, the
   bracketed card in scene 13 and the run columns' layout.

## P1

2. P1 · reveal · t=12.3–13.3 s · full frame · the `light-leak` into the title moment is a violet wash
   (same hue as the accent), not the spec's candle glow pumpkin → bone; only a faint orange halo is left at
   13.3 s. The one Halloween light moment reads as a generic purple flash → tint the leak `theme.pumpkin`
   at peak (≈ 60 % opacity at frame 11 of 22) fading to bone `theme.text` at 25 % by frame 22, keep it
   off the marker's cells · keep the 22-frame duration, the ArUco → ghost morph and the ding.

3. P1 · all scenes · whole video · Halloween touch is close to invisible: no fog is perceptible on any
   still (backdrop reads as a flat aurora gradient, freezedetect flags near-static frames at 49.9 s and
   51.9 s), particles are a few specks → raise the two fog layers to 16–18 % opacity (top of the spec
   range) with visible drift (14 px/s front layer), particles at 35–40 % and 2.5–3 px · keep it subtle,
   no new motifs, keep the pumpkin budget (scenes 4, 12, 15 only).

4. P1 · contains-devtools · t=44.0 s and 48.0 s · overlay zoom inside the product frame · the zoom crops
   the very objects it spotlights: at 44 s the `board` reference is cut by the frame bottom and p2 by the
   right edge; at 48 s the "2 p2" label touches the top edge and p1's label floats alone on the left
   ("board/grid · board/s2") with its marker off-frame → reduce the overlay zoom from ≈ 2.2× to 1.6×
   and recentre on the board area (target box: board marker + 4 squares s1–s4, 60 px margin inside the
   frame), so the board and all three pieces stay in view while p1 changes square · keep the "No camera ·
   deterministic replay" chip and the rounded spotlight box.

5. P1 · contains-devtools · t=49.9–51.9 s · events log zoom · the zoom frames the "MARKER SHEET" form
   (Ids, mm, Download PDF) over the top 40 % of the shot, and the rows are not spotlighted (no dimming),
   so the eye lands on a form unrelated to the line "lifted and placed" → move the zoom target down to the
   "EVENTS" list only (header + 8 rows), apply the spec spotlight: other rows to 35 %, `liftedFrom` 4.50 s
   then `placedOn` 6.30 s scaled 1.08, 45 frames each · keep 1.6× scale and the 54-frame hold.

6. P1 · close · t=167.0–167.6 s · centre · the `iris` into the close reads as a double exposure: the
   "Tangible" wordmark (with the marker icon) is drawn at full opacity on top of the still-visible Monster
   Mash placeholder (play button and title under it), no visible circular edge → make the iris an actual
   mask: circle from the wordmark's marker centre, radius 0 → 1300 px over 18 frames expo-out, everything
   outside the circle is the outgoing scene, nothing of the close drawn outside it · keep the marker →
   ghost beat and the wordmark hero overshoot.

7. P1 · why-camera · t=18.0–18.3 s · full frame · the hard `cut` from the reveal lands on an empty stage
   (only a ghosted "Any" fading in), so the cut on the beat shows nothing for ≈ 8 frames of a 75-frame
   scene → have the headline and the first row of 4 chips already at ≥ 80 % on frame 0 of scene 5 (start
   their entrance 6 frames before the cut inside the scene's own timeline, i.e. offset the animation), the
   cascade continues from chip 5 · keep the hard cut and the `switch` sfx on chips.

8. P1 · ghosts-rail · t=54–64.5 s · card rail · (a) the first card (Chess) sits at x ≈ 28 px, outside the
   96 px title-safe, and the rail's left/right cards are cut by the frame edge with no fade; (b) text is
   under the spec sizes: chips ≈ 24 px (spec 28), "replay 9.0 s" ≈ 20 px and camera labels ≈ 20 px (spec
   22 minimum) → start the rail at x 96 and fade cards out over the last 120 px of each side with a mask
   gradient; chips 28 px, small labels 22 px (cards may grow 8 % in height, still ending above y 660) ·
   keep 4 cards visible, the 1/7 → 7/7 counter, the marker → ghost icon swap and the "one core" ticker.

## P2

9. P2 · contains-stack · t=30–43.5 s · layer card · each layer card is ≈ 40 % empty in its lower half,
   and at 36.4–36.9 s the MCP card shows only "An MCP server," before the first tool lands → shrink the
   card height to content + 56 px padding (≈ 520 px instead of ≈ 640 px), and start the "7 tools" counter
   and the first `list_events` row 6 frames after the camera settles, not 18 · keep the Z travel and
   the dramatic 24-frame curve.

10. P2 · contains-devtools · t=51.9–53.3 s · wide shot after the callout · 1.4 s near-frozen (replay done,
    callout static) before the iris → trim the hold by 18 frames into a slow 1.0 → 1.04 push-in on the
    frame, or start the `iris` (scene 11) from the p3 marker outline 18 frames earlier · keep the
    "disappear: captured" callout and its leader line.

11. P2 · hook-event · t=3–7 s · under the `liftedFrom` chip · the three tiny labels "object · reference ·
    surface" are ≈ 18 px and unreadable → 22 px `theme.muted`, or remove them · keep the chip's hero
    overshoot and the "the object was picked up" line.

12. P2 · reveal and close · t=14–18 s, 167–175 s · around the pixel ghost · soft violet glow halo behind
    the ghost (borderline "glow halo" item) → replace with a 1 px `theme.accent` cell edge, no blur ·
    keep the ghost size, position and the Creepster "Kiroween" line.

Verdict: fail (revise) — 1 P0, 7 P1.

---

# Review: round 2 (16:9 draft, half resolution)

Inputs viewed: `out/review/report.md`, `landscape-scenes.png`, `landscape-cuts.png`, and 32 extra frames in
`out/review/critic2/` (light-leak peak, the 18 s cut, devtools zooms and events log, rail, intros, close
iris, hook chips). Rendered 175.02 s (in tolerance). `freezedetect` (−60 dB, 0.8 s) now finds no frozen
stretch anywhere. Same out-of-scope items as round 1.

## Round 1 items

1. P0 eyebrows / tracked caps: **fixed**. "APP 01/02" are gone; "Same 16 events · 4 camera presets" and
   "Run 1 / Run 2" are in sentence case, no tracking.
2. P1 light-leak hue: **fixed** (now pumpkin → bone). Its strength is a new P2 below.
3. P1 Halloween texture invisible: **fixed**. The backdrop drifts throughout and no frozen frames remain
   (the 49.9 s and 51.9 s flags are gone). Particles are visible as warm specks.
4. P1 devtools overlay zoom crops: **fixed**. At 48 s the board, p1 (s2), p2 and p3 are all in frame,
   with the spotlight box on p2/p3.
5. P1 events log zoom: **fixed**. The zoom frames EVENTS only, other rows dimmed, `liftedFrom` then
   `placedOn` spotlit in turn.
6. P1 close iris double exposure: **fixed**. There is a real circular mask with a visible edge, and
   outside it the outgoing scene is clean.
7. P1 empty stage after the 18 s cut: **fixed**. Frame 0 of why-camera shows the headline and the first
   4 chips.
8. P1 ghosts-rail safe zone and sizes: **fixed**. The first card starts at ≈ 116 px; the edge cards fade
   out (masked); chips and labels read ≈ 22–28 px.
9. P2 contains-stack empty cards / MCP lag: **fixed (acceptable)**. The MCP tools are present by 37 s,
   and the cards keep only a small gap above the chips.
10. P2 devtools frozen hold before the iris: **fixed**. The zoom-out and callout now run into the iris
    at 53.4 s, with no freeze.
11. P2 hook-event tiny labels: **fixed**. "object · reference · surface" are now chips, ≈ 22 px.
12. P2 ghost glow halo: **not fixed**. A soft violet blur still sits behind the pixel ghost at 14–18 s
    (and faintly at the close).

## New findings

### P2

1. P2 · reveal · t=12.55–12.75 s · full frame · the light-leak peak is a near-opaque (~85–90 %) flat
   orange that washes out the marker for ≈ 5 frames, so the ArUco → ghost morph is hidden at its key
   moment → cap the pumpkin peak at 60 % opacity with a radial falloff (0 % over the marker's bounding
   box + 40 px) · keep the hue, the 22-frame duration and the ding.
2. P2 · reveal / close · t=14–18 s, 170–175 s · behind the ghost · leftover glow halo (round 1 item 12)
   → remove the blur layer; at most a 1 px `theme.accent` cell edge · keep the ghost size, position and
   the "Kiroween" line.
3. P2 · contains-devtools · t=52.6–53.0 s · events panel zoom-out · on the way out, the zoom passes back
   over the "Download PDF" / marker-sheet form for ≈ 10 frames before the wide shot → ease the zoom-out
   straight to the wide frame (one 18-frame move, no intermediate framing) · keep the "disappear:
   captured" callout and the iris timing.

Verdict: pass — 0 P0, 0 P1 (3 optional P2 polish items).
