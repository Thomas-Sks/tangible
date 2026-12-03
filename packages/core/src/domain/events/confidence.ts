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
export function confidence(e: Evidence, intrinsicsEstimated: boolean, estimatedCap: number): number {
  const grazing = clamp01((e.cosGrazing - 0.15) / 0.35)
  const size = clamp01((e.sidePx - 20) / 40)
  const sharp = 1 - clamp01(e.blur)
  const unambiguous = 1 - 0.7 * clamp01(e.ambiguity)
  const steady = 1 - 0.5 * clamp01(e.jitter / 0.02)
  const c = grazing * size * sharp * unambiguous * steady
  const capped = intrinsicsEstimated ? Math.min(c, estimatedCap) : c
  return Math.round(capped * 1000) / 1000
}
