import type { EventName } from "./types.js"

/** Human and agent readable description of every core event (used by tooling such as the MCP server). */
export const EVENT_CATALOG: Readonly<Record<EventName, { readonly family: "presence" | "relative" | "absolute" | "relation" | "doubt"; readonly payload: string; readonly when: string; readonly thresholds: string }>> = {
  appear: { family: "presence", payload: "object", when: "object seen in at least appear.minFrames of the last appear.ofLast frames, with enough confidence", thresholds: "appear" },
  disappear: { family: "presence", payload: "object", when: "object not seen for more than disappearMs", thresholds: "disappearMs" },
  focus: { family: "relative", payload: "object", when: "largest marker of the object is big (focus.minSize of the image) and inside focus.zone, for focus.stableMs", thresholds: "focus" },
  unfocus: { family: "relative", payload: "object", when: "focus conditions lost for focus.unfocusMs", thresholds: "focus" },
  moved: { family: "absolute", payload: "object, from, to, distance (m), frame", when: "object moved more than moved.distance in the stable frame, then became stable", thresholds: "moved, stable" },
  rotated: { family: "relative", payload: "object, angleDeg, axis (object frame), twistDeg (signed, about own z), frame", when: "settled mode: turned more than rotated.angleDeg then still; step mode: each notch of twist about its own z axis while turning", thresholds: "rotated, stable, continuity" },
  tilted: { family: "relative", payload: "object, inclinationDeg, fromDeg, relativeTo", when: "angle between the object's z axis and up (reference z or gravity) changed by more than tilted.angleDeg", thresholds: "tilted" },
  faceChanged: { family: "relative", payload: "object, from, to", when: "the dominant visible face of a multi-face object changed for faceChanged.stableMs, or the object reappeared on another face within continuity.reappearMs", thresholds: "faceChanged, continuity" },
  liftedFrom: { family: "absolute", payload: "object, reference, surface", when: "object left a reference surface for surface.stableMs", thresholds: "surface" },
  placedOn: { family: "absolute", payload: "object, reference, surface", when: "object rests on a reference surface (within contactDistance of restHeight) for surface.stableMs", thresholds: "surface" },
  near: { family: "relation", payload: "a, b, distance (m)", when: "3D distance between two objects below near.near", thresholds: "near" },
  apart: { family: "relation", payload: "a, b, distance (m)", when: "after near, distance above near.apart (hysteresis), or a member of the pair disappeared (distance Infinity)", thresholds: "near" },
  enterZone: { family: "absolute", payload: "object, reference, zone", when: "object centre inside a reference zone for zone.stableMs", thresholds: "zone" },
  leaveZone: { family: "absolute", payload: "object, reference, zone", when: "object centre outside the zone (plus zone.margin) for zone.stableMs", thresholds: "zone" },
  uncertain: { family: "doubt", payload: "object, about (event name), reason", when: "an event was about to fire but confidence < confidence.min; the event is NOT emitted", thresholds: "confidence" },
  ambiguous: { family: "doubt", payload: "objects, about, reason", when: "several objects in focus at once, or pose ambiguity too high to decide", thresholds: "confidence" },
}
