# Card Game ("Monster Mash"): Tasks

Test-first: replay scenes before game code.

- [x] 1. `cards.ts` registry (2 cards x 2 faces) and data schema; `monsters.ts` stats
- [x] 2. Replay scenes for every item of requirements.md "Replay tests" (red)
- [x] 3. `input.ts` (spin vs flip, attacker detection, card loss) and `game.ts` reducer until green; doubt property test
- [x] 4. Printable card PDF (both cards, cut lines, player colours)
- [x] 5. Three.js scene: background video, `applyIntrinsics`, anchoring, lights, shadows
- [x] 6. Procedural monsters (Pumpkin King, Wisp, Mummy, Hex Witch) with idle, strike, hit, shield, K.O.
- [x] 7. Effects and sound effects with captions
- [x] 8. Screens: title, how to play, select, countdown, fight HUD, pause, round, winner
- [ ] 9. Keyboard paths and reduced motion done; axe checks not run yet
- [x] 10. Fake-camera Playwright smoke test
- [ ] 11. Two-player playtest; tune numbers in `monsters.ts` and thresholds in the app config only

- [x] 13. Quarter-turn selection (twist about the card normal), orientation-aware display, front-camera mirroring, 1.35x monsters, graveyard props and ambience
- [x] 12. Monsters lean 60° toward the viewer and turn three-quarters to the opponent (a top-down camera only showed their heads)
