# Talking Objects: Tasks

- [ ] 0. Spike (needs hardware)
  - Glasses: no device available. The bridge is specified from the DAT docs only and is not built.
  - [ ] Phone strap: smallest sticker read reliably at 30, 40 and 50 cm (needs a real phone)
- [x] 1. Data schema, 25-slot registry builder (two stickers per box), sticker sheet (PDF)
- [x] 2. Replay scenes with a head-mounted camera for every behaviour, normal and with realism (hand occlusion, blur)
- [x] 3. `announcer.ts` (V1–V6) until the scenes pass. Found by the scenes: boxes merely seen around the room must not trigger "not recognised" (V3 restricted to a box presented within reach); idle reassurance is based on activity (V6 updated)
- [x] 4. `labelling.ts` + unit tests (L1–L5): saved only after explicit confirmation
- [x] 5. `store.ts`: IndexedDB on the device, validated export and import
- [x] 6. `voice.ts`: speech + earcons, every message mirrored to an aria-live region; rate and mute settings
- [x] 7. Screens: disclaimer, home, labelling, my boxes, settings; axe WCAG 2.2 AA audit on each (no violation)
- [x] 8. Camera loss is announced (V8) through the camera adapter's status
- [x] 9. Fake-camera E2E: label a box, then picking it up says its name; labels survive a reload
- [x] 10. Offline (service worker)
- [ ] 11. Glasses bridge (native Android/iOS app around the Device Access Toolkit): not built, no hardware
- [ ] 12. Manual VoiceOver and TalkBack passes, real-pack test at three distances
- [ ] 13. Bonus: barcode + Open Food Facts
