# Card Game ("Monster Mash"): Tasks

Test-first: replay scenes before game code.

- [x] 1. `cards.ts` registry (2 cards x 2 faces) and data schema; `monsters.ts` stats
- [x] 2. Replay scenes for every item of requirements.md "Replay tests" (red)
- [x] 3. `input.ts` (spin vs flip, attacker detection, card loss) and `game.ts` reducer until green; doubt property test
- [ ] 4. Printable card PDF (both cards, cut lines, player colours)
- [ ] 5. Three.js scene: background video, `applyIntrinsics`, anchoring, lights, shadows
- [ ] 6. Procedural monsters (Pumpkin King, Wisp, Mummy, Hex Witch) with idle, strike, hit, shield, K.O.
- [ ] 7. Effects and sound effects with captions
- [ ] 8. Screens: title, how to play, select, countdown, fight HUD, pause, round, winner
- [ ] 9. Keyboard paths, axe checks, reduced motion
- [ ] 10. Fake-camera Playwright smoke test
- [ ] 11. Two-player playtest; tune numbers in `monsters.ts` and thresholds in the app config only
