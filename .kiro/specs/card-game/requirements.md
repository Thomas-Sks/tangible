# AR Card Game: Requirements

Status: superseded. The game concept is being redesigned with the team (simpler rules); see the next revision.
Jury criteria served: Design (a complete, polished game), Innovation (paper cards and 3D creatures with no app install), versatility (the opposite of Talking Objects: fixed camera, a reference, a screen and 3D).

## Goal
Two players face each other across a table with printed cards. Each card summons a 3D creature on a shared screen. Players fight by moving, turning and flipping the paper cards. No controller is needed.

## Setup
- Camera: fixed, looking down at a printed A3 "arena" (a phone on a stand, or a USB webcam on an arm). Preset `overhead`.
- Reference: the arena carries 2 reference markers far apart (better rotation, see pitfalls) and defines the surface `mat` and two zones `side-1` and `side-2`.
- Cards: 63 x 88 mm, a 40 mm marker on the front (creature) and one on the back (spell). One object per card with two faces.
- Screen: laptop or TV showing the camera image with creatures anchored on the cards, or a stylised 3D arena (setting).

## Registry
- Deck: 2 x 6 cards. Card k uses ids 2k (front) and 2k+1 (back). The reference uses ids 0 and 1, so cards start at k = 1.
- `data` schema (app-owned): `{ owner: 1 | 2, creature: CreatureId, spell: SpellId }`. Creatures and spells are game data in the app.

## Behaviour (EARS)
- G1. WHEN a card gets `placedOn(mat)` inside its owner's zone, THE APP SHALL summon its creature above the card, with an animation and a sound.
- G2. WHILE a creature is on the mat, THE APP SHALL keep its model anchored on the card pose (position and heading), following the card in real time.
- G3. WHEN two creatures of different owners get `near`, THE APP SHALL start a duel between them. The duel ends on `apart` or when one of them is knocked out.
- G4. WHEN a card in a duel emits `rotated` about its own normal (|axis.z| >= 0.7), THE APP SHALL select the next attack for a counter-clockwise turn (axis.z > 0) and the previous one for a clockwise turn, and show the selection.
- G5. WHEN a card emits `faceChanged(front -> back)`, THE APP SHALL cast the card's spell once, then wait for `faceChanged(back -> front)` before the spell can be cast again.
- G6. WHEN a card stays off the mat (`liftedFrom` with no `placedOn` within `recallMs`, default 1.5 s) or `disappear`s, THE APP SHALL recall its creature (it leaves the board and heals).
- G7. A flip (lift, turn over, put down within `recallMs`) SHALL NOT recall the creature. The `rotated` and `tilted` events of a flip (|axis.z| < 0.7) SHALL NOT change the attack.
- G8. WHEN `uncertain` or `ambiguous` concerns a card, THE APP SHALL freeze that creature (no action), show a "?" above it, and SHALL NOT apply any game action until confident events resume.
- G9. WHEN the arena reference is not visible, THE APP SHALL pause the game and show "Show the arena to the camera". Absolute events need the reference.
- G10. A round ends when one player has no creature left. The app shows the winner and offers a rematch. It keeps no data.

## Design and accessibility (WCAG 2.2 AA on screens)
- One-tap start, a 20-second tutorial (place, turn, flip, lift), and a printable deck and arena (PDF from the sheet generator).
- Text HUD for health, selected attack and spell cooldown. Captions for every sound. Colour-blind-safe player colours, also marked with shapes (circle and square).
- Works with keyboard only for menus. Gameplay is physical by nature.

## Outputs
Three.js scene (`@tangible/three` anchoring), Web Audio sound effects and the HUD. All inside the app.

## Anti-overfitting check
- Core events used: `placedOn`, `liftedFrom`, `enterZone` (zones), `near`, `apart`, `rotated`, `faceChanged`, `disappear`, `uncertain`, `ambiguous`, plus the pose stream. All already exist.
- Game concepts (card, creature, duel, spell) stay in the app. The meanings "turn = choose attack" and "flip = spell" are app interpretations of generic events.
- No core change needed. Checked on a synthetic scene: a spin gives `rotated` with axis.z close to ±1, and a flip gives `liftedFrom`, `faceChanged`, `rotated` 180° about an in-plane axis, `tilted` and `placedOn`. Hence rules G4 and G7.

## Replay tests (written before code)
- Place a card on side 1: summon. Place it on side 2 (the wrong side): no summon.
- Bring two opposing cards close: duel. Separate them: duel ends.
- Turn a card +40° then -50°: attack +1 then -1.
- Flip a card in place: spell cast once, no recall, attack unchanged.
- Lift a card for 2 s: recall.
- Hide the arena: game paused, no events applied.

## Open questions
- [OPEN DECISION] Visual style: AR over the camera image (simple, "wow" with the real cards) or a stylised arena (more polished, hides tracking jitter). Recommendation: AR over the camera image, plus a soft shadow and an idle animation to hide jitter.
- [OPEN DECISION] 3D assets: public CC0 low-poly models (for example Kenney or Quaternius, licence to check per pack) or procedural models. Recommendation: CC0 glTF, credited in the app.
- [OPEN DECISION] Rules depth: real time with attack cooldowns (suits two players on one table) or turn-based.
