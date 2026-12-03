# Jeu de cartes AR: Design

The app is a composition root: arena + deck registry + `overhead` camera + `browserCamera` + `@tangible/three` + game handlers. No core change.

## 1. Architecture
```
camera (fixed, overhead) -> browserCamera() -> createTangible({ registry: arena + deck, camera: preset("overhead") })
  events -> game/ (pure state machine: summon, duel, attack selection, spells, recall)
  poses  -> render/ (Three.js: video background + creatures anchored with @tangible/three)
  game state -> hud/ (DOM overlay, aria-live summaries), sfx/ (Web Audio)
```
The game logic is a pure reducer `(state, event, t) -> state, effects[]`, replay-testable with no browser. Rendering only reads state and poses.

## 2. Modules (`apps/app-jeu/src`)
| Module | Role |
|---|---|
| `deck.ts` | Arena and 12-card registry builder, card `data` schema |
| `content/creatures.ts`, `content/spells.ts` | Game data: stats, 3 attacks per creature, element triangle |
| `game/reducer.ts` | G1–G10 as a pure reducer with timers driven by event `t` (no wall clock) |
| `game/interpret.ts` | Core events -> game intents (spin vs flip by `axis.z`, recall delay, side by zone) |
| `render/scene.ts` | Three.js scene, `applyIntrinsics`, video plane, lights, shadows |
| `render/creatures.ts` | glTF loading, idle, attack and hit animations, "?" marker for frozen creatures |
| `hud/hud.ts` | Health bars, selected attack, cooldowns, captions, winner screen |
| `sfx.ts` | Sound effects with captions |
| `main.ts` | Composition root, tutorial, settings |

## 3. Interpretation rules (app side)
- Spin vs flip: `rotated` with |axis.z| >= 0.7 is a spin (attack selection, direction = sign of axis.z). Otherwise the turn belongs to a flip and is ignored for attacks.
- Recall: start a `recallMs` timer on `liftedFrom(mat)`. Cancel it on `placedOn(mat)`. Recall when it expires or on `disappear`.
- Side: a card's side comes from `enterZone` and `leaveZone` (`side-1`, `side-2`), or from the final snapshot zones on summon.
- Doubt: `uncertain` or `ambiguous` freezes the card for 500 ms after the last doubtful event.

## 4. Rendering
- Camera image as the background; the Three.js camera built with `applyIntrinsics` from the calibration or FOV estimate, so models sit exactly on the cards.
- Creatures are scaled to about 6 cm, standing on the card plane, facing the card's "up" edge. Smoothing comes from the core filter. The render interpolates between snapshots to stay at the display frame rate.
- Contact shadow under each creature, which hides small jitter.

## 5. Tests
- Replay scenes for every item of "Replay tests" in requirements.md, through `interpret` + `reducer`.
- Property test: no sequence of only `uncertain` and `ambiguous` events changes the game state.
- Rendering: a visual smoke test in Playwright with the fake camera (a printed-card video), checking that a creature appears over the card's pixels.
- Manual: two players, a real table, three lighting conditions.

## 6. Risks
| Risk | Answer |
|---|---|
| Card occluded by hands | `disappear` only after 500 ms; recall needs `recallMs`; frozen "?" state |
| Glare on glossy paper | Matte paper; `uncertain` freezes instead of acting |
| Webcam not overhead | A phone on a stand works; preset `overhead` only needs the reference visible |
