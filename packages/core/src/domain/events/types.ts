import type { Pose, Vec3 } from "../math/types.js"

export interface EventPayloads {
  appear: { object: string }
  disappear: { object: string }
  focus: { object: string }
  unfocus: { object: string }
  moved: { object: string; from: Vec3; to: Vec3; distance: number; frame: string }
  /** `twistDeg`: signed turn about the object's own z axis (positive = counter-clockwise seen from +z). */
  rotated: { object: string; angleDeg: number; axis: Vec3; twistDeg: number; frame: string }
  tilted: { object: string; inclinationDeg: number; fromDeg: number; relativeTo: "reference" | "gravity" }
  /** `from`/`to`: the dominant VISIBLE face (the one best seen by the camera), which is not necessarily the face on top. */
  faceChanged: { object: string; from: string; to: string }
  /** The face pointing UP changed (needs a known up: a reference or gravity). See also `ObjectState.upFace`. */
  upFaceChanged: { object: string; from: string; to: string }
  liftedFrom: { object: string; reference: string; surface: string }
  placedOn: { object: string; reference: string; surface: string }
  near: { a: string; b: string; distance: number }
  apart: { a: string; b: string; distance: number }
  enterZone: { object: string; reference: string; zone: string }
  leaveZone: { object: string; reference: string; zone: string }
  /**
   * `low-confidence`: an event was about to fire below `confidence.min`.
   * `unobservable`: the camera set-up cannot tell what happened (e.g. head turn vs object turn without a reference
   * or gravity, or the top face of an object whose "up" is unknown). Nothing was emitted for `about`.
   */
  uncertain: { object: string; about: EventName; reason: "low-confidence" | "unobservable" }
  ambiguous: { objects: readonly string[]; about: EventName; reason: "several-objects" | "pose-ambiguity" }
}
export type EventName = keyof EventPayloads
export type EventOf<N extends EventName> = { readonly name: N; readonly t: number; readonly confidence: number } & EventPayloads[N]
export type TangibleEvent = { [N in EventName]: EventOf<N> }[EventName]

/** Event produced by a declarative rule. */
export interface RuleEvent {
  readonly name: string
  readonly t: number
  readonly confidence: number
  readonly rule: string
  readonly source: EventName
  readonly payload: Readonly<Record<string, unknown>>
}

export interface ObjectState {
  readonly id: string
  readonly present: boolean
  readonly visible: boolean
  /** Pose in `PoseSnapshot.frame`. */
  readonly pose: Pose | null
  readonly cameraPose: Pose | null
  /** Last known pose in the camera frame while the object is present, even if this frame missed it (short losses). */
  readonly lastCameraPose: Pose | null
  /** Time the object was last seen, ms (null if never). */
  readonly lastSeenT: number | null
  readonly confidence: number
  /** Dominant visible face of a multi-face object (best seen, not the face on top). */
  readonly face: string | null
  /**
   * Face pointing up (reference z axis, else gravity), for a visible multi-face object. null = unknown: no up
   * direction (mobile camera without reference or gravity), object not visible, single-face object, or resting
   * on an edge (two faces equally close to up).
   */
  readonly upFace: string | null
  readonly focused: boolean
  /** "reference/surface" keys the object currently rests on. */
  readonly surfaces: readonly string[]
  /** "reference/zone" keys that currently contain the object. */
  readonly zones: readonly string[]
}
export interface ReferenceState { readonly id: string; readonly visible: boolean; readonly cameraPose: Pose | null }
export interface PoseSnapshot {
  readonly t: number
  /** "camera" or the id of the reference whose frame poses are expressed in. */
  readonly frame: string
  readonly absoluteEvents: boolean
  readonly objects: readonly ObjectState[]
  readonly references: readonly ReferenceState[]
}
