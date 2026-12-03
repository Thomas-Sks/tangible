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
}

interface History { pose: Pose; t: number; better: number }

/** Chooses, per marker, between the two planar pose candidates using continuity over time. */
export class MarkerObserver {
  private readonly history = new Map<number, History>()
  constructor(private readonly continuityPxPerDeg: number, private readonly historyMs: number) {}

  reset(): void { this.history.clear() }

  /** Seed the pose history of a marker (tests, or a restored session). */
  prime(id: number, p: Pose, t: number): void { this.history.set(id, { pose: p, t, better: 0 }) }

  observe(det: MarkerDetection, ref: MarkerRef, k: Intrinsics, t: number): MarkerObservation | null {
    const cands = markerPoseCandidates(det.corners, ref.size, k)
    if (cands.length === 0) return null
    const prev = this.history.get(det.id)
    const usePrev = prev !== undefined && t - prev.t <= this.historyMs && t >= prev.t
    let best: PoseCandidate = cands[0]!
    if (usePrev && cands.length > 1) {
      // Keep the solution closest to the previous pose (continuity), so noise cannot flip between the two.
      const dist = (c: PoseCandidate) => quat.angle(quat.mul(quat.conjugate(prev.pose.rotation), c.pose.rotation))
      const [x, y] = cands as [PoseCandidate, PoseCandidate]
      const near = dist(x) <= dist(y) ? x : y
      const other = near === x ? y : x
      best = near
      // ...but if the other solution keeps fitting clearly better, the history was wrong: switch to it.
      const clearlyBetter = other.error < near.error * 0.5 && near.error - other.error > this.continuityPxPerDeg * 3
      prev.better = clearlyBetter ? prev.better + 1 : 0
      if (prev.better >= 6) { best = other; prev.better = 0 }
    }
    let ambiguity = 0
    if (cands.length > 1) {
      const [a, b] = cands as [PoseCandidate, PoseCandidate]
      const ratio = b.error < 1e-9 ? 1 : Math.min(1, a.error / b.error)
      const between = quat.angle(quat.mul(quat.conjugate(a.pose.rotation), b.pose.rotation))
      // Two solutions that differ by a few degrees are the same pose for practical purposes.
      const deg = (between * 180) / Math.PI
      ambiguity = ratio * Math.min(1, Math.max(0, (deg - 5) / 25))
    }
    this.history.set(det.id, { pose: best.pose, t, better: prev && usePrev ? prev.better : 0 })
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
    return { ref, pose: best.pose, error: best.error, ambiguity, cosGrazing, sidePx, sizeFrac, centre, blur: det.blur ?? 0, weight }
  }
}

/** Pose of the owner (object or reference) in the camera frame, from one marker. */
export const ownerPoseFromMarker = (o: MarkerObservation): Pose => pose.compose(o.pose, pose.invert(o.ref.pose))
