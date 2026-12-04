# Talking Objects: Design (revision 3)

The app is two composition roots sharing one model: the helper desk (`helper.html`) and the user app (`index.html`). The core is used through its public options only; rev 2 added two generic core options (`focus.maxDistance`, `confidence.ramps`), each with a second, non-medical use (museum labels read at a set distance; any app with small stickers).

## 1. Glasses facts (verified on Meta developer docs)
Sources: [streaming](https://wearables.developer.meta.com/docs/develop/dat/streaming), [stream processing](https://wearables.developer.meta.com/docs/develop/dat/camera-stream-processing/). Content was rephrased for compliance with licensing restrictions.

- The Device Access Toolkit is a native SDK (iOS 17.2+, Android 10+), developer preview only.
- Streams are portrait 9:16 (720×1280, 504×896, 360×640), already undistorted, stabilized and HEVC-compressed. No intrinsics are given.
- Consequence: the replay scenes use a 504×896 head camera with fx 360 (`GLASSES` in `src/testing.ts`). The field of view is an estimate and is marked [UNVERIFIED] in requirements.md.
- No glasses bridge is built (no hardware). The demo uses a phone on a strap, which runs the same user app.

## 2. Architecture
```
Helper desk (computer)                         Backend (AWS, infra/talking-lambda.js)
  helper.ts ── product form, layout preview      POST   /lists        no login: new session { id (128-bit), key = HMAC(secret, id) }
            ── print.ts (exact-size PDF)         POST   /voice        session key + daily character budget, calls ElevenLabs
            ── api.ts ────────────────────────>  PUT    /lists/{id}   session key, replaces the whole list
            ── QR code with ?pair=<id> (once)    DELETE /lists/{id}   session key, unpairs
                                                 GET    /lists/{id}   id only (bearer secret), ETag / 304
                                                 Secret: assistantCode (HMAC key), elevenlabsKey, voiceId

User app (phone on a strap, or phone paired with glasses)
  main.ts ── ?pair=<id> -> id stored, URL cleaned -> fetchList -> kitSchema.parse -> db.ts (IndexedDB)
          ── poll: on open, on foreground, on "online", every 30 s (If-None-Match, so unchanged lists cost a 304)
          ── buildRegistry(products) + cameraConfig + coreThresholds -> createTangible(browserCamera)
          ── announcer.ts (pure) -> voice.ts (stored mp3, else device voice; aria-live mirror)
```
One helper desk serves one person. The deployment is a public demo: there is no login, every visitor's desk gets its own session, and nothing is shared between visitors. Idle lists expire after 7 days. Updates are silent: a new name or note is used at the next announcement; a new marker layout rebuilds the session while listening continues. Nothing is sent to ElevenLabs while the user is using the app, and the key never reaches a browser.

## 3. Modules (`apps/talking-objects/src`)
| Module | Role |
|---|---|
| `model.ts` | Zod schemas (product, kit), sticker count and `layout()` per container, registry builder, core thresholds (`REACH_M` 0.4) |
| `print.ts` | Sticker sheet: exact-size codes, quiet zone, cut lines, product name, 20 mm check square |
| `api.ts` | `createSession`, `generateVoice`, `pushList`, `deleteList`, `fetchList`, `voiceStatus` (base URL from `VITE_TALKING_API`) |
| `db.ts` | Small IndexedDB key-value store |
| `announcer.ts` | Pure state machine: events in, utterances out (U1–U6). Replay-tested |
| `voice.ts` | Plays stored clips, falls back to `speechSynthesis`; interruptible; every message mirrored to `aria-live` |
| `phrases.ts` | All user-facing text |
| `helper.ts` | Desk screens: list, editor with preview, print, voice badge, pair by QR, sync state, unpair |
| `main.ts` | User screens: disclaimer, home with "Start listening", camera status; pairing and silent sync |
| `testing.ts` | Scene helpers: `GLASSES`, `PHONE`, `product()`, `head()`, `held()`, `standing()`, `listen()` |

## 4. Layouts
- `box`: two stickers (front, back), 25 mm.
- `bottle`: a band of N = ceil(π·d / (1.6·size)) stickers, clamped to 3–6, 20 mm, each normal pointing outward; all belong to one object.
- `small`: one 15 mm sticker on the cap.
Marker ids come from `DICT_4X4_250` and are allocated by the app, never typed by the helper.

## 5. "Only what is in the hand"
Handled by core focus settings, not by app geometry:
- `focus.maxDistance = 0.4 m`; the announcer adds "picked up" (came 10 cm closer within 2.5 s), `focus.minSize = 0`.
- `focus.zone`: x [0.15, 0.85], y [0.15, 1] (the lower-central part of a head camera view, where hands are).
- `focus.stableMs = 300`, `unfocusMs = 400`.
- `confidence.ramps.sidePx = [12, 28]` so 15–20 mm stickers at arm's length keep enough confidence.
The announcer adds only app rules: no repeat within 4 s, `ambiguous` names both items, `uncertain` speaks only within reach (rate-limited to 3 s).

## 6. Voice
- At save time, the desk sends "name. note" to `POST /voice` with the session key. The mp3 is stored with the product and travels in the shared list.
- If the voice is not configured (503) or fails, the desk shows it and the user app speaks the same text with the device voice.
- Rejected: TTS at use time (latency, needs network, costs per pick-up) and a key in the browser.

## 7. Tests
- Replay scenes through `announcer` with a fake output (`announcer.test.ts`): held vs on a shelf, two items, repeat, flip, uncertain in and out of reach.
- `print.test.ts`: sticker size in the PDF and bottle band count.
- Playwright E2E (`e2e/app.spec.ts`), backend stubbed: the helper saves a product (voice not configured) and pairs the phone; a second product reaches the phone with no announcement; picking the box up in a fake-camera video says its name; a layout change while listening keeps listening; the pairing survives a reload; unpairing empties the phone. axe WCAG 2.2 AA on every screen.
- A second E2E: two visitors (two browser contexts) get separate desks, lists and pairing links.
- Backend tested live: session create, wrong key refused, voice with and without a session, list put / get / 304 / delete, CORS.

## 8. Risks
| Risk | Answer |
|---|---|
| Unknown glasses field of view | Phone strap for the demo; measure readable distance on a real device |
| Small stickers blur under HEVC | 20–25 mm default; `uncertain` asks to hold it closer |
| Pairing QR seen by someone else | 128-bit id, removed from the address bar; the helper unpairs and pairs again |
| Speech gives advice | Only the helper's text is spoken (U7) |
