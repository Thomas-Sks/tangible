# Talking Objects: Tasks

Blocked on review of requirements.md (open decisions). Test-first: replay scenes before handlers.

- [ ] 0. Spike (needs hardware)
  - Glasses: no device available. Build the bridge against the DAT docs and MockDevice only; mark glasses results as untested
  - Phone strap: same distances with `browserCamera`
  - Record both with devtools or the bridge; save the fixtures under `apps/talking-objects/fixtures/`
- [ ] 1. Scaffold with `scaffold_app { name: "talking-objects", preset: "egocentric" }`; data schema; 25-slot registry builder; marker sheet of slots
- [ ] 2. Replay scenes for each item in requirements.md "Replay tests" (red)
- [ ] 3. `announcer.ts` until the scenes pass (V1–V6)
- [ ] 4. `labelling.ts` + unit tests (L1–L5)
- [ ] 5. `store.ts` (IndexedDB, export, import)
- [ ] 6. `speech.ts`, `earcons.ts`, `aria-live` mirror
- [ ] 7. Screens, disclaimer, settings; axe and keyboard Playwright tests
- [ ] 8. `sources/glasses.ts` + contract test with recorded bridge messages
- [ ] 9. Android (or iOS) bridge: DAT stream -> OpenCV ArucoDetector -> WebView messages; MockDevice test
- [ ] 10. Glasses calibration and intrinsics table
- [ ] 11. Manual screen reader passes and the real-pack test at three distances
- [ ] 12. Bonus: barcode + Open Food Facts at labelling (consent, barcode number only)
