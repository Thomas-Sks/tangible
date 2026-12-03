# Voix des objets: Tasks

Blocked on review of requirements.md (open decisions). Test-first: replay scenes before handlers.

- [ ] 0. Spike (needs hardware)
  - Glasses: DAT CameraAccess sample at 504 x 896 / 24 fps; measured fps and latency; smallest marker read reliably at 30, 40 and 50 cm
  - Phone strap: same distances with `browserCamera`
  - Record both with devtools or the bridge; save the fixtures under `apps/app-voix/fixtures/`
- [ ] 1. Scaffold with `scaffold_app { name: "app-voix", preset: "egocentric" }`; data schema; 25-slot registry builder; marker sheet of slots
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
