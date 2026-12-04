import type { EventName } from "./types.js"

/**
 * What an event needs from the camera set-up to be emitted at all (the engine gates on exactly this):
 * - `none`: always possible.
 * - `worldFrame`: a frame that does not move with the camera: a fixed camera, or a mobile one while a reference is
 *   visible or held. `PoseSnapshot.absoluteEvents` / `enabledEventFamilies().absolute` say whether it holds now.
 * - `reference`: `worldFrame` AND a visible or held reference that defines the surface or zone. A fixed camera that sees
 *   no reference has `worldFrame` but still cannot emit these.
 * - `up`: a known "up" direction: a visible/held reference (its z axis) or a gravity sample.
 */
export type EventRequirement = "none" | "worldFrame" | "reference" | "up"

/** Events about where an object is in the world: they need `worldFrame` (`moved`) or a reference (the four others). */
export const ABSOLUTE_EVENTS = ["moved", "placedOn", "liftedFrom", "enterZone", "leaveZone"] as const satisfies readonly EventName[]
/** The subset of `ABSOLUTE_EVENTS` defined by a reference's surfaces and zones: they also need a visible or held reference. */
export const REFERENCE_EVENTS = ["placedOn", "liftedFrom", "enterZone", "leaveZone"] as const satisfies readonly EventName[]

/** Human and agent readable description of every core event (used by tooling such as the MCP server). */
export const EVENT_CATALOG: Readonly<Record<EventName, { readonly family: "presence" | "relative" | "absolute" | "relation" | "doubt"; readonly requires: EventRequirement; readonly payload: string; readonly when: string; readonly thresholds: string }>> = {
  appear: { requires: "none", family: "presence", payload: "object", when: "object seen in at least appear.minFrames of the last appear.ofLast frames, with enough confidence", thresholds: "appear" },
  disappear: { requires: "none", family: "presence", payload: "object", when: "object not seen for more than disappearMs", thresholds: "disappearMs" },
  focus: { requires: "none", family: "relative", payload: "object", when: "largest marker of the object is big (focus.minSize of the image) and inside focus.zone, for focus.stableMs", thresholds: "focus" },
  unfocus: { requires: "none", family: "relative", payload: "object", when: "focus conditions lost for focus.unfocusMs", thresholds: "focus" },
  moved: { requires: "worldFrame", family: "absolute", payload: "object, from, to, distance (m), frame", when: "object moved more than moved.distance in the stable frame, then became stable", thresholds: "moved, stable" },
  rotated: { requires: "none", family: "relative", payload: "object, angleDeg, axis (object frame), twistDeg (signed, about own z), frame", when: "settled mode: turned more than rotated.angleDeg then still; step mode: each notch of twist about its own z axis while turning", thresholds: "rotated, stable, continuity" },
  tilted: { requires: "up", family: "relative", payload: "object, inclinationDeg, fromDeg, relativeTo", when: "angle between the object's z axis and up (reference z or gravity) changed by more than tilted.angleDeg", thresholds: "tilted" },
  faceChanged: { requires: "none", family: "relative", payload: "object, from, to", when: "the dominant VISIBLE face (the best seen one, not necessarily the one on top) of a multi-face object changed for faceChanged.stableMs, or the object reappeared on another face within continuity.reappearMs. With a mobile camera and no known up, it comes with an `uncertain` about upFaceChanged", thresholds: "faceChanged, continuity" },
  upFaceChanged: { requires: "up", family: "relative", payload: "object, from, to", when: "the face pointing up (reference z axis, else gravity; ObjectState.upFace) of a multi-face object changed and held for faceChanged.stableMs, or the object reappeared with another face up within continuity.reappearMs. Never emitted while up is unknown", thresholds: "faceChanged, continuity" },
  liftedFrom: { requires: "reference", family: "absolute", payload: "object, reference, surface", when: "object left a reference surface for surface.stableMs", thresholds: "surface" },
  placedOn: { requires: "reference", family: "absolute", payload: "object, reference, surface", when: "object rests on a reference surface (within contactDistance of restHeight) for surface.stableMs", thresholds: "surface" },
  near: { requires: "none", family: "relation", payload: "a, b, distance (m)", when: "3D distance between two objects below near.near", thresholds: "near" },
  apart: { requires: "none", family: "relation", payload: "a, b, distance (m)", when: "after near, distance above near.apart (hysteresis), or a member of the pair disappeared (distance Infinity)", thresholds: "near" },
  enterZone: { requires: "reference", family: "absolute", payload: "object, reference, zone", when: "object centre inside a reference zone for zone.stableMs", thresholds: "zone" },
  leaveZone: { requires: "reference", family: "absolute", payload: "object, reference, zone", when: "object centre outside the zone (plus zone.margin) for zone.stableMs", thresholds: "zone" },
  uncertain: { requires: "none", family: "doubt", payload: "object, about (event name), reason", when: "an event was about to fire but confidence < confidence.min (reason low-confidence), or the core measured a change it cannot attribute (reason unobservable: a mobile camera without a reference or gravity cannot tell the head turning from the object turning; a change of the visible face while up is unknown, about upFaceChanged). The event is NOT emitted", thresholds: "confidence" },
  ambiguous: { requires: "none", family: "doubt", payload: "objects, about, reason", when: "several objects in focus at once, or pose ambiguity too high to decide", thresholds: "confidence" },
}
