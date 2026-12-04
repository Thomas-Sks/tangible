---
inclusion: always
---
# Product: Tangible

Tangible turns physical objects carrying ArUco markers (printed paper) into **high-level interaction events** that any web app can consume, whatever the camera position and marker orientation.

We do not sell "marker 7 detected". We sell "the object was picked up", "A is near B", "the object was flipped", "the object was placed on the shelf".

## Hackathon context
- Track: **Skeleton Crew** (a lean, flexible template, proven by two distinct applications).
- Judging: Potential Impact, Technological Implementation (deep use of Kiro), Design (complete, polished, not a proof of concept), Innovation.
- **Current scope:** the template plus two demo apps built on it, `apps/card-game` (Monster Mash, fixed camera, 3D) and `apps/talking-objects` (head camera, audio only). New features go to the template only when a second use case needs them; ghost-use-case replay tests (see `architecture.md`) keep proving versatility beyond the two apps.

## Differentiators (keep visible in docs and naming)
1. High-level physical interactions, not raw detections.
2. No "table" assumption: fixed or moving camera, any view, markers on any surface at any orientation.
3. An agent can test without a camera: deterministic record and replay.
4. An app = one config + a few handlers.
5. One engine, several output modalities (visual AR, audio only). Output is never in the core.
6. Versatility proven by tests (ghost use cases), not asserted.
7. Near-zero cost: a browser and printed paper.

## Hard "no" list
No hand/body/face tracking. No SLAM or markerless AR. No own ArUco detection (use OpenCV.js). No invented events: when in doubt emit `uncertain` or `ambiguous`.

**Backend:** the template and the core never need one; detection and events run in the browser. An app may add an optional backend for what cannot run on the device, and must keep working without it. Today: the AWS demo stack in `infra/` (static site; WebSocket relay for the card game's phone pairing; Talking Objects voice generation with the ElevenLabs key kept in Secrets Manager, and the shared product list of a paired phone).

**Images never leave the device**, with one documented, opt-in exception: the phone-as-camera demo mode streams the phone's video directly to the user's own screen (WebRTC, peer to peer). A public STUN server is used by default to find the route; no TURN relay is configured, so the video never passes through a server of ours (networks that block peer-to-peer need a TURN server passed as `iceServers`). The relay only exchanges connection messages. Talking Objects sends only the helper's typed text (name and note) to generate a voice, never images.
