# AR Card Game: Tasks

Blocked on review of requirements.md (open decisions). Test-first.

- [ ] 0. Spike: print an arena and 4 cards; record spin, flip, lift and near with devtools; save under `apps/card-game/fixtures/`
- [ ] 1. Scaffold with `scaffold_app { name: "card-game", preset: "overhead" }`; deck and arena registry; printable PDF (arena + cards)
- [ ] 2. Replay scenes for each item of requirements.md "Replay tests" (red)
- [ ] 3. `game/interpret.ts` and `game/reducer.ts` until they pass; doubt property test
- [ ] 4. Content: 6 creatures, 3 attacks each, 6 spells, element triangle, balance pass
- [ ] 5. Three.js scene with video background and `applyIntrinsics`; creature anchoring; shadows
- [ ] 6. Animations, sound effects, captions, HUD
- [ ] 7. Tutorial, winner screen, rematch; keyboard menus; axe checks
- [ ] 8. Fake-camera Playwright smoke test (creature over the card)
- [ ] 9. Two-player playtest on a real table; tune thresholds in the app config only
