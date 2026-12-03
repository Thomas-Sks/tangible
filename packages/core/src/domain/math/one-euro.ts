import * as q from "./quat.js"
import type { Pose, Quat, Vec3 } from "./types.js"

export interface OneEuroConfig {
  /** Minimum cutoff (Hz). Lower = smoother at rest. */
  readonly minCutoff: number
  /** Speed coefficient. Higher = less lag when moving. */
  readonly beta: number
  /** Derivative cutoff (Hz). */
  readonly dCutoff: number
}
export const defaultOneEuro: OneEuroConfig = { minCutoff: 1, beta: 2, dCutoff: 1 }

const alpha = (cutoff: number, dtSec: number) => {
  const tau = 1 / (2 * Math.PI * cutoff)
  return 1 / (1 + tau / dtSec)
}

/** One Euro filter on a fixed-size numeric vector. Time `t` in ms. */
export class OneEuroVec {
  private x: number[] | null = null
  private dx: number[] = []
  private tPrev = 0
  constructor(private readonly size: number, private readonly cfg: OneEuroConfig = defaultOneEuro) {}

  reset(): void { this.x = null }

  filter(value: readonly number[], t: number): number[] {
    if (this.x === null) {
      this.x = [...value]
      this.dx = new Array<number>(this.size).fill(0)
      this.tPrev = t
      return [...value]
    }
    const dt = Math.max((t - this.tPrev) / 1000, 1e-3)
    this.tPrev = t
    const ad = alpha(this.cfg.dCutoff, dt)
    const out: number[] = []
    for (let i = 0; i < this.size; i++) {
      const raw = (value[i]! - this.x[i]!) / dt
      this.dx[i] = ad * raw + (1 - ad) * this.dx[i]!
      const a = alpha(this.cfg.minCutoff + this.cfg.beta * Math.abs(this.dx[i]!), dt)
      out.push(a * value[i]! + (1 - a) * this.x[i]!)
    }
    this.x = out
    return [...out]
  }
}

/** Pose smoothing: One Euro on position, sign-aligned One Euro on quaternion. */
export class PoseFilter {
  private readonly pos: OneEuroVec
  private readonly rot: OneEuroVec
  private last: Quat | null = null
  constructor(cfg: OneEuroConfig = defaultOneEuro) {
    this.pos = new OneEuroVec(3, cfg)
    this.rot = new OneEuroVec(4, cfg)
  }
  reset(): void { this.pos.reset(); this.rot.reset(); this.last = null }
  filter(p: Pose, t: number): Pose {
    if (![...p.position, ...p.rotation, t].every(Number.isFinite)) return p
    const rotIn = this.last ? q.align(p.rotation, this.last) : p.rotation
    const pos = this.pos.filter(p.position, t) as unknown as Vec3
    const r = q.normalize(this.rot.filter(rotIn, t) as unknown as Quat)
    this.last = r
    return { position: pos, rotation: r }
  }
}
