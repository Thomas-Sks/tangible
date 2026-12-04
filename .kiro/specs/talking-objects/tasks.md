# Talking Objects: Tasks (revision 3)

- [x] 1. Core options with a second use: `focus.maxDistance` (museum labels), `confidence.ramps`; existing tests unchanged
- [x] 2. `model.ts`: product and list schemas, layouts (box, bottle band, small), registry builder, thresholds
- [x] 3. Replay scenes with a head camera; `announcer.ts` until they pass (U1–U6)
- [x] 4. `print.ts`: exact-size sticker sheet with check square; `DICT_4X4_250` sheets in devtools
- [x] 5. Backend: `/voice` (ElevenLabs via Secrets Manager), shared lists `/lists` (pairing, sync, unpair)
- [x] 6. Helper desk: list, editor with layout preview, print, voice badge, pair by QR, sync state, unpair
- [x] 7. User app: pairing link, silent sync (30 s, foreground, online, ETag), IndexedDB, stored audio with device-voice fallback, light theme
- [x] 8. E2E: helper pairs -> new product reaches the phone silently -> user hears the product; update while listening; unpair; axe WCAG 2.2 AA on every screen
- [ ] 9. Deploy the stack (new routes) and both apps; live test of the list routes
- [x] 10. ElevenLabs configured (voice Sarah, eleven_turbo_v2_5, English enforced); generation verified live end to end
- [ ] 11. Real phone on a strap: readable distance for 15, 20, 25 mm stickers
- [ ] 12. Glasses bridge (native app around the Device Access Toolkit): not built, no hardware
- [ ] 13. Manual VoiceOver and TalkBack passes
