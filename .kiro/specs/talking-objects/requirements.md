# Talking Objects: Requirements

Status: draft for review. No code yet.
Jury criteria served: Potential Impact (real problem, real users), Design (audio-first, complete flow), Innovation (printed markers + glasses camera + voice).

## Goal
A blind or low-vision person tells identical containers apart (blister packs, spice jars, tins) by picking one up: the app says what it is, through the glasses speakers. It is an assistive tool, not a medical device.

## Users and context
- Primary: blind or low-vision adult at home, alone. Uses a screen reader (VoiceOver or TalkBack) on a phone.
- Secondary: a relative who helps with the one-time labelling.
- Camera: Meta AI glasses (head-mounted, moving), through a minimal native bridge. Plan B: phone on a head or chest strap. Same app code.
- Hardware status: we have no Meta glasses. The glasses bridge is implemented from the official Device Access Toolkit documentation and tested with Meta's MockDevice kit only. It has not been tested on real glasses. The demo uses Plan B (phone on a strap).
- No screen needed during use. The phone stays in a pocket.

## Camera configuration
Preset `egocentric`: mobile camera, no reference. Absolute events are off by design (R6). The app relies on `focus`, `unfocus`, `uncertain`, `ambiguous`, `faceChanged`.

## Registry
- Pre-printed sticker sheets. Each "slot" is one object with two markers (front and back of a pack): slot k uses ids 2k and 2k+1. With `DICT_4X4_50` that gives 25 slots; `DICT_4X4_100` gives 50 (configuration only).
- `data` schema (app-owned, zod): `{ label: string (1..80) | null, note?: string (<= 200), barcode?: string, createdAt: number }`. `label: null` means "not labelled yet".
- Stored on the device only (IndexedDB). No account, no server.

## Behaviour (EARS)

### Use
- V1. WHEN `focus` fires for a labelled slot with confidence >= `announceMin` (default 0.6), THE APP SHALL speak its label, then its note if any.
- V2. WHEN the same slot gets `focus` again within `repeatMs` (default 4 s) without having been out of focus for at least 1 s, THE APP SHALL NOT repeat the announcement.
- V3. WHEN `uncertain` fires, or `focus` fires with confidence below `announceMin`, THE APP SHALL say "Not recognised, bring the box closer" at most once every 3 s, and SHALL NOT say any label.
- V4. WHEN `ambiguous` fires with `about: "focus"`, THE APP SHALL name all focused labelled slots ("Two boxes: A and B. Show only one.") and SHALL NOT announce one of them alone.
- V5. WHEN `focus` fires for a slot whose label is null, THE APP SHALL say "Unlabelled box" and offer to label it.
- V6. WHEN the app has said nothing and no box has been in focus for `idleMs` (default 20 s) while the session is active (boxes merely visible around the room do not count), THE APP SHALL play a soft earcon so the user knows the app is still listening.
- V7. THE APP SHALL never generate dosage, frequency or medical advice. The only spoken content is the label and the free note typed by the user.
- V8. WHEN the camera source stops or fails, THE APP SHALL say so ("Camera lost") and retry. It SHALL NOT stay silent.

### Labelling
- L1. WHEN the user starts labelling, THE APP SHALL ask the user to show the pack, and SHALL wait for `focus` on a slot (confidence >= `announceMin`).
- L2. WHEN a slot is in focus during labelling, THE APP SHALL ask for the name. Input is typed text. Dictation through the phone keyboard works because it is a text field.
- L3. WHEN a name is entered, THE APP SHALL read back "Paracetamol 1000, note: morning and evening. Confirm?" and SHALL save only after an explicit confirmation.
- L4. WHEN the slot already has a label, THE APP SHALL read it and ask before overwriting.
- L5. THE APP SHALL let the user delete a label and export or import all labels as a file.

### Safety and privacy
- S1. On first launch THE APP SHALL state, spoken and on screen, that it is an assistive tool and not a medical device, and that the user must check with a pharmacist when in doubt.
- S2. No image SHALL leave the device. The optional Open Food Facts lookup (bonus) sends only a barcode number, after explicit consent.

### Accessibility (WCAG 2.2 AA)
- A1. Every action is reachable with a screen reader and a hardware keyboard. Touch targets are at least 44 x 44 CSS px.
- A2. Every spoken message is also written to an `aria-live` region, so screen reader users get it even with app speech muted.
- A3. High-contrast theme by default. No information is carried by colour alone.
- A4. Speech rate and voice are adjustable. App speech pauses when the screen reader is speaking a user action (no overlap).

## Outputs
Speech (Web Speech `speechSynthesis`, `en-US` by default, any installed voice), earcons (Web Audio). Both stay inside the app. They move to the kit only if a second app needs them (rule 2 of the anti-overfitting rules).

## Anti-overfitting check
- Core events used: `focus`, `unfocus`, `uncertain`, `ambiguous`, `faceChanged` (logging only). All already exist.
- "Held in hand" is the app's interpretation of the generic `focus`. The core is not told about medicine, voice or glasses.
- Possible core change (needs approval): confidence ramps for grazing angle and apparent size are constants in `confidence.ts` (size full at 60 px). On a 504 x 896 glasses stream a 5 cm marker at 40 cm is about 50 px, so it would always score low. A second use case needs the same change: museum labels read from a distance (ghost case). Proposal: move the two ramps into `Thresholds.confidence`, with the current values as defaults. The ghost tests must stay green unchanged.

## Replay tests (written before code)
- Pick up slot 3 and hold it: one announcement of its label, nothing else.
- Hold slots 3 and 4 together: `ambiguous`, both names, no single announcement.
- Show slot 3 too far away or at a grazing angle: "Non reconnu" only, no label.
- Turn the pack over (front to back marker): no new announcement (same slot).
- Look around the room without a pack: no announcement, idle earcon after 20 s.
- Unlabelled slot: "Unlabelled box".

## Open questions
- [OPEN DECISION] Bridge platform: Android first (Kotlin, DAT on Maven Central, OpenCV Android) or iOS first (Swift). It depends on the phone you will demo with.
- [OPEN DECISION] Where detection runs with the glasses: in the native bridge (OpenCV `ArucoDetector`, sends only corners to the WebView) or in the WebView (frames sent over the JS bridge). Recommendation: native, see design.md.
- [UNVERIFIED] Stream field of view of each glasses model. The SDK gives no intrinsics, so each model needs a one-time calibration (not possible without hardware: the bridge falls back to a field-of-view estimate).
- [UNVERIFIED] Developer-preview limits: publishing is not available during the preview, but testing on your own glasses and with test users is.
