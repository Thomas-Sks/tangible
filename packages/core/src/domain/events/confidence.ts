export interface Evidence {
  /** Cosine between the marker normal and the viewing ray, [0, 1]. */
  readonly cosGrazing: number
  /** Marker side as seen in the image, pixels. */
  readonly sidePx: number
  /** 0 = sharp, 1 = very blurred. */
  readonly blur: number
  /** Pose ambiguity, [0, 1]. */
  readonly ambiguity: number
  /** Distance between raw and smoothed position, metres. */
  readonly jitter: number
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/**
 * Confidence in [0, 1]. Monotonic: it never increases when the angle gets more grazing,
 * the marker gets smaller, blur grows, ambiguity grows or jitter grows.
 */
/** Where each factor goes from 0 to full confidence. */
export interface ConfidenceRamps {
  /** Marker side in pixels: [no confidence, full confidence]. Default [20, 60]. */
  readonly sidePx: readonly [number, number]
  /** Cosine of the viewing angle: [no confidence, full confidence]. Default [0.15, 0.5]. */
  readonly cosGrazing: readonly [number, number]
}
export const defaultRamps: ConfidenceRamps = { sidePx: [20, 60], cosGrazing: [0.15, 0.5] }
const ramp = (x: number, [a, b]: readonly [number, number]) => clamp01((x - a) / (b - a))

export function confidence(e: Evidence, intrinsicsEstimated: boolean, estimatedCap: number, ramps: ConfidenceRamps = defaultRamps): number {
  const grazing = ramp(e.cosGrazing, ramps.cosGrazing)
  const size = ramp(e.sidePx, ramps.sidePx)
  const sharp = 1 - clamp01(e.blur)
  const unambiguous = 1 - 0.7 * clamp01(e.ambiguity)
  const steady = 1 - 0.5 * clamp01(e.jitter / 0.02)
  const c = grazing * size * sharp * unambiguous * steady
  const capped = intrinsicsEstimated ? Math.min(c, estimatedCap) : c
  return Math.round(capped * 1000) / 1000
}
