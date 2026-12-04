import { apparentSize, type Intrinsics } from "../camera/camera.js"
import type { MarkerRef } from "../registry/registry.js"
import * as pose from "../math/pose.js"
import * as quat from "../math/quat.js"
import * as vec3 from "../math/vec3.js"
import type { Pose, Pt } from "../math/types.js"
import type { MarkerDetection } from "../../ports/in/detection-input.js"
import { markerPoseCandidates, type PoseCandidate } from "./ippe.js"

export interface MarkerObservation {
  readonly ref: MarkerRef
  /** Marker pose in the camera frame, candidate chosen over time. */
  readonly pose: Pose
  readonly error: number
  /** 0 = unambiguous, 1 = two indistinguishable solutions that disagree. */
  readonly ambiguity: number
  /** Cosine between the marker normal and the viewing ray, in [0, 1]. */
  readonly cosGrazing: number
  readonly sidePx: number
  readonly sizeFrac: number
  /** Marker centre in image fractions [0, 1]. */
  readonly centre: Pt
  readonly blur: number
  readonly weight: number
  /**
   * Set on the frame where accumulated evidence overturned the planar solution chosen so far: the pose this marker
   * would have had on this frame without the switch (the other candidate). The pose jumps although nothing moved;
   * callers must not compare orientations across it (the engine retakes its baselines).
   */
  readonly unswitched: Pose | null
}

/**
 * Per marker: the chosen solution, and the smoothed reprojection error of the chosen and of the other solution.
 * One frame cannot tell the two planar solutions apart under noise; their errors accumulated over frames can.
 */
interface History { pose: Pose; t: number; chosenErr: number; otherErr: number; frames: number; sinceSwitch: number }

/** Smoothing of the per-solution error (about 7 frames), frames needed before switching, and the switch margin. */
const ALPHA = 0.15, MIN_FRAMES = 8, SWITCH_RATIO = 0.7

/** Chooses, per marker, between the two planar pose candidates using continuity over time. */
export class MarkerObserver {
  private readonly history = new Map<number, History>()
  constructor(private readonly continuityPxPerDeg: number, private readonly historyMs: number) {}

  reset(): void { this.history.clear() }

  /** Seed the pose history of a marker (tests, or a restored session). */
  prime(id: number, p: Pose, t: number): void { this.history.set(id, { pose: p, t, chosenErr: 0, otherErr: 0, frames: 0, sinceSwitch: MIN_FRAMES }) }

  observe(det: MarkerDetection, ref: MarkerRef, k: Intrinsics, t: number): MarkerObservation | null {
    const cands = markerPoseCandidates(det.corners, ref.size, k)
    if (cands.length === 0) return null
    const prev = this.history.get(det.id)
    const usePrev = prev !== undefined && t - prev.t <= this.historyMs && t >= prev.t
    let best: PoseCandidate = cands[0]!
    let ambiguity = 0
    let unswitched: Pose | null = null
    if (cands.length > 1) {
      const [x, y] = cands as [PoseCandidate, PoseCandidate]
      let other: PoseCandidate = y
      let h: History
      if (usePrev) {
        // Continuity: keep the solution closest to the previous pose, so noise cannot flip between the two...
        const dist = (c: PoseCandidate) => quat.angle(quat.mul(quat.conjugate(prev.pose.rotation), c.pose.rotation))
        best = dist(x) <= dist(y) ? x : y
        other = best === x ? y : x
        const f = prev.frames === 0
        h = { pose: best.pose, t, frames: prev.frames + 1, sinceSwitch: prev.sinceSwitch + 1,
          chosenErr: f ? best.error : prev.chosenErr + ALPHA * (best.error - prev.chosenErr),
          otherErr: f ? other.error : prev.otherErr + ALPHA * (other.error - prev.otherErr) }
        // ...unless, over many frames, the other solution fits clearly better: the history was wrong, switch.
        if (h.frames >= MIN_FRAMES && h.sinceSwitch >= MIN_FRAMES && h.otherErr < h.chosenErr * SWITCH_RATIO) {
          ;[best, other] = [other, best]
          h = { ...h, pose: best.pose, chosenErr: h.otherErr, otherErr: h.chosenErr, sinceSwitch: 0 }
          unswitched = other.pose
        }
      } else {
        h = { pose: best.pose, t, chosenErr: best.error, otherErr: other.error, frames: 1, sinceSwitch: MIN_FRAMES }
      }
      this.history.set(det.id, h)
      // Ambiguity: how close the other solution's accumulated fit is to the chosen one (1 = no evidence either
      // way, or the chosen one fits worse), weighted by how far apart the two solutions are.
      const ratio = h.otherErr < 1e-9 ? 1 : Math.min(1, h.chosenErr / h.otherErr)
      const deg = (quat.angle(quat.mul(quat.conjugate(x.pose.rotation), y.pose.rotation)) * 180) / Math.PI
      // Two solutions that differ by a few degrees are the same pose for practical purposes.
      ambiguity = ratio * Math.min(1, Math.max(0, (deg - 5) / 25))
    } else {
      this.history.set(det.id, { pose: best.pose, t, chosenErr: best.error, otherErr: best.error, frames: 1, sinceSwitch: MIN_FRAMES })
    }
    const ray = vec3.normalize(best.pose.position)
    const normal = quat.rotate(best.pose.rotation, [0, 0, 1])
    const cosGrazing = Math.max(0, -vec3.dot(normal, ray))
    const c = det.corners
    const centre: Pt = [
      (c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4 / k.width,
      (c[0][1] + c[1][1] + c[2][1] + c[3][1]) / 4 / k.height,
    ]
    const sizeFrac = apparentSize(k, c)
    const sidePx = Math.sqrt(sizeFrac * k.width * k.height)
    const weight = Math.max(1e-6, cosGrazing) * sidePx / (1 + best.error)
    return { ref, pose: best.pose, error: best.error, ambiguity, cosGrazing, sidePx, sizeFrac, centre, blur: det.blur ?? 0, weight, unswitched }
  }
}

/** Pose of the owner (object or reference) in the camera frame, from one marker. */
export const ownerPoseFromMarker = (o: MarkerObservation): Pose => pose.compose(o.pose, pose.invert(o.ref.pose))
