import { validateThresholds } from "./config-schema.js"
import { defaultOneEuro, type OneEuroConfig } from "./math/one-euro.js"

export interface CameraConfig {
  readonly mobility: "fixed" | "mobile"
  /**
   * Descriptive only, the engine never reads it: what is actually observable is derived from the data every frame
   * (a reference marker visible or held, a gravity sample received). Declaring "gravity" without motion samples, or
   * "marker" without a visible reference, changes nothing; the missing information is reported with `uncertain`
   * (reason `unobservable`) where it matters. Kept for fixture and tool compatibility.
   */
  readonly reference: "none" | "marker" | "gravity"
}

export interface Thresholds {
  readonly appear: { readonly minFrames: number; readonly ofLast: number }
  readonly disappearMs: number
  /**
   * `minSize`: apparent size (fraction of the image). `maxDistance` (metres, optional): the object must also be at
   * most this far from the camera, which works for any sticker size ("within reach").
   */
  readonly focus: { readonly minSize: number; readonly maxDistance?: number; readonly zone: { readonly x: readonly [number, number]; readonly y: readonly [number, number] }; readonly stableMs: number; readonly unfocusMs: number }
  /** An object is stable when, over the last `ms`, it stayed within `radius` metres and `rotDeg` degrees of its current pose. */
  readonly stable: { readonly radius: number; readonly rotDeg: number; readonly ms: number }
  readonly moved: { readonly distance: number }
  /**
   * `settled` (default): one event once the object turned more than angleDeg and is still again.
   * `step`: notches every angleDeg of twist about the object's own z axis (a notch is reached at 75 % of the spacing),
   * emitted while it is turning
   * (knobs, dials, hand-turned objects that are never still).
   */
  readonly rotated: { readonly angleDeg: number; readonly mode: "settled" | "step"; /** Step mode: fraction of the notch spacing that triggers a step (hysteresis). */ readonly notchAt: number }
  readonly tilted: { readonly angleDeg: number }
  readonly faceChanged: { readonly stableMs: number; readonly hysteresis: number }
  /**
   * An object that reappears within `reappearMs` after `disappear` keeps its continuity: a different face emits
   * faceChanged and a different orientation emits rotated (a hand often hides an object while turning it).
   */
  readonly continuity: { readonly reappearMs: number }
  readonly surface: { readonly stableMs: number }
  readonly zone: { readonly stableMs: number; readonly margin: number }
  readonly near: { readonly near: number; readonly apart: number }
  /** `ramps`: where size and viewing angle reach full confidence (small stickers, low-resolution cameras). */
  readonly confidence: { readonly min: number; readonly ambiguityLimit: number; readonly uncertainCooldownMs: number; readonly estimatedIntrinsicsCap: number; readonly ramps: { readonly sidePx: readonly [number, number]; readonly cosGrazing: readonly [number, number] } }
  readonly disambiguation: { readonly continuityPxPerDeg: number; readonly historyMs: number }
  readonly filter: OneEuroConfig
  readonly tickMs: number
}

export const defaultThresholds: Thresholds = {
  appear: { minFrames: 3, ofLast: 5 },
  disappearMs: 500,
  focus: { minSize: 0.008, zone: { x: [0.25, 0.75], y: [0.25, 0.75] }, stableMs: 300, unfocusMs: 300 },
  stable: { radius: 0.012, rotDeg: 6, ms: 300 },
  moved: { distance: 0.02 },
  rotated: { angleDeg: 15, mode: "settled", notchAt: 0.75 },
  tilted: { angleDeg: 15 },
  faceChanged: { stableMs: 200, hysteresis: 1.2 },
  continuity: { reappearMs: 2000 },
  surface: { stableMs: 300 },
  zone: { stableMs: 150, margin: 0.01 },
  near: { near: 0.1, apart: 0.15 },
  confidence: { min: 0.4, ambiguityLimit: 0.6, uncertainCooldownMs: 1000, estimatedIntrinsicsCap: 0.7, ramps: { sidePx: [20, 60], cosGrazing: [0.15, 0.5] } },
  disambiguation: { continuityPxPerDeg: 0.15, historyMs: 1000 },
  filter: defaultOneEuro,
  tickMs: 100,
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }

/** Merges over the defaults and validates the result (throws a readable error on unknown keys or impossible values). */
export function mergeThresholds(over: DeepPartial<Thresholds> | undefined): Thresholds {
  validateThresholds(over, (o) => rawMerge(o))
  return rawMerge(over)
}

function rawMerge(over: DeepPartial<Thresholds> | undefined): Thresholds {
  const merge = (base: any, o: any): any => {
    if (o === undefined) return base
    if (Array.isArray(base) || typeof base !== "object" || base === null) return o
    const out: any = { ...base }
    for (const k of Object.keys(o)) out[k] = merge(base[k], o[k])
    return out
  }
  return merge(defaultThresholds, over)
}
