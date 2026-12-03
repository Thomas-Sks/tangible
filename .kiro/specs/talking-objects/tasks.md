# Talking Objects: Tasks (revision 2)

- [x] 1. Core options with a second use: `focus.maxDistance` (museum labels), `confidence.ramps`; existing tests unchanged
- [x] 2. `model.ts`: product and kit schemas, layouts (box, bottle band, small), registry builder, thresholds
- [x] 3. Replay scenes with a head camera; `announcer.ts` until they pass (U1–U6)
- [x] 4. `print.ts`: exact-size sticker sheet with check square; `DICT_4X4_250` sheets in devtools
- [x] 5. Backend: `/voice` (ElevenLabs via Secrets Manager), `/kits` one-time 15 min; tested live
- [x] 6. Assistant desk: list, editor with layout preview, print, voice badge, send by QR
- [x] 7. User app: kit download from the link, IndexedDB, stored audio with device-voice fallback, light theme
- [x] 8. E2E: assistant -> QR -> user hears the product; link single-use; axe WCAG 2.2 AA on every screen
- [ ] 9. Deploy with `VITE_TALKING_API`
- [ ] 10. ElevenLabs key and voice id (waiting for the user), then regenerate voices
- [ ] 11. Real phone on a strap: readable distance for 15, 20, 25 mm stickers
- [ ] 12. Glasses bridge (native app around the Device Access Toolkit): not built, no hardware
- [ ] 13. Manual VoiceOver and TalkBack passes
