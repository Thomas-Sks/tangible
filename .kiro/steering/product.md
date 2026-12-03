---
inclusion: always
---
# Product: Tangible

Tangible turns physical objects carrying ArUco markers (printed paper) into **high-level interaction events** that any web app can consume, whatever the camera position and marker orientation.

We do not sell "marker 7 detected". We sell "the object was picked up", "A is near B", "the object was flipped", "the object was placed on the shelf".

## Hackathon context
- Track: **Skeleton Crew** (a lean, flexible template, proven by two distinct applications).
- Judging: Potential Impact, Technological Implementation (deep use of Kiro), Design (complete, polished, not a proof of concept), Innovation.
- **Current scope: the skeleton/template only.** The two demo apps are designed later. Do not build app code now. Ghost-use-case replay tests (see `architecture.md`) are what prove versatility in the meantime.

## Differentiators (keep visible in docs and naming)
1. High-level physical interactions, not raw detections.
2. No "table" assumption: fixed or moving camera, any view, markers on any surface at any orientation.
3. An agent can test without a camera: deterministic record and replay.
4. An app = one config + a few handlers.
5. One engine, several output modalities (visual AR, audio only). Output is never in the core.
6. Versatility proven by tests (ghost use cases), not asserted.
7. Near-zero cost: a browser and printed paper.

## Hard "no" list
No hand/body/face tracking. No SLAM or markerless AR. No own ArUco detection (use OpenCV.js). No backend required. No image leaves the device, with one documented, opt-in exception: the phone-as-camera demo mode streams the phone's video directly to the user's own screen over the local network (WebRTC). The optional AWS relay only exchanges connection messages, never images. No invented events: when in doubt emit `uncertain` or `ambiguous`.
