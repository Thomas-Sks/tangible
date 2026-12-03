# Card Game ("Monster Mash"): Design

The app is a composition root: two-card registry + fixed camera + `browserCamera` + `@tangible/three` + a pure game reducer.

## 1. Architecture
```
browserCamera() -> createTangible({ registry: 2 cards, camera: { mobility: "fixed", reference: "none" } })
   events + pose snapshots ──> input.ts (core events -> game inputs, attacker detection)
                               game.ts  (pure reducer: (state, input) -> state + effects)
   state ──> render/ (Three.js monsters on cards)   hud/ (DOM screens)   sfx.ts (Web Audio + captions)
```
- `game.ts` is pure and has no clock: time comes from event `t` and snapshot `t`. Every rule in requirements.md is a replay test with no browser.
- `input.ts` turns core events into game inputs: `cardSeen`, `cardLost`, `spin(+1|-1)`, `flip(front|back)`, `contact(attackers)`, `separate`, `doubt`, `tick(t)`. It keeps the last 300 ms of card positions from the pose stream to find the attackers (C2).

## 2. Assets: generated, not downloaded
The monsters are built procedurally with Three.js (geometry, materials and code-driven animation).
- No licence or attribution to track, nothing to download, a small bundle, and it works offline (PWA).
- Animation is code-driven: idle bob, squash on hit, dash on strike, shield bubble, knock-out melt or collapse.
- Swappable: each monster implements `MonsterModel { root: Object3D; update(dt, state); play(action) }`. A CC0 glTF (for example from Kenney's Graveyard Kit, CC0) can replace one later without touching game code.

| Monster | Build |
|---|---|
| Pumpkin King | Ribbed sphere (lathe), carved emissive face, stem, crown; inner point light flickers |
| Wisp | Lathe "sheet" with vertex-shader wave on the hem, translucent, glowing eyes, floats |
| Mummy | Capsule body wrapped with offset torus bands, one glowing eye, loose bandage ribbons |
| Hex Witch | Cone hat with a bent tip, cloak cone, floating broom, green spark particles |

## 3. Rendering
- Camera image as the background. The Three.js camera is built with `applyIntrinsics` (field-of-view estimate until calibrated).
- Each monster is anchored to its card with `anchor()`. It stands on the card plane and always turns to face the other monster (heading from positions, not from the card angle).
- Monster height is about 7 cm. Soft contact shadow under each monster, orange and purple rim lights, light fog, floating dust motes.
- Effects: strike trail, hit flash, floating damage number, shield bubble (fresnel shader), K.O. particles (bats or embers).
- Performance budget: under 50k triangles total, a single shadow-casting light, and 60 fps on a laptop.

## 4. Screens (DOM over the canvas)
| Screen | Content |
|---|---|
| Title | Logo "Monster Mash", "Show both cards to start", How to play, card PDF download |
| Select | Split screen; each half shows the current monster turning on the player's card, stats, passive; "Turn to choose, flip to lock" |
| Countdown | 3-2-1, "Flip to the front!" |
| Fight | Corner HUDs, centre messages, captions line |
| Pause | "Show your card, player N" |
| Round / Winner | K.O., round score, winner banner, "Flip both cards for a rematch" |
Font: a free display font bundled with the app (to choose; OFL licence) for titles; the system font for body text.

## 5. Modules (`apps/card-game/src`)
`cards.ts` (registry and data schema), `monsters.ts` (stats, passives), `game.ts` (reducer), `input.ts` (event interpretation), `render/scene.ts`, `render/monsters/*.ts`, `render/effects.ts`, `hud/*.ts`, `sfx.ts`, `print.ts` (card PDF), `main.ts`.

## 6. Tests
- Replay scenes (`sceneFromJson`) for every item of "Replay tests", through `input.ts` + `game.ts`.
- Property test: any sequence of only `uncertain`, `ambiguous` and `tick` inputs never changes HP, selection or locks.
- Playwright with the fake camera: a two-card video, checking the title advances to selection and a monster canvas renders over each card.
- Manual: a two-player playtest on a real table.
