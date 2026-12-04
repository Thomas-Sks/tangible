import { z } from "zod"

/**
 * Strict validation of thresholds. Two passes: the caller's partial object is checked on its own (unknown keys,
 * types, bounds), then the merged result is checked again for the cross-field rules (a value that is fine alone can
 * contradict a default, e.g. `near.apart` below the default `near.near`).
 */
const pos = z.number().positive()
const nonNeg = z.number().min(0)
const unit = z.number().min(0).max(1)
const count = z.int().min(1)
const range = z.tuple([unit, unit])
const ramp = (lo: number, hi: number) => z.tuple([z.number().min(lo).max(hi), z.number().min(lo).max(hi)])

type Shape = Record<string, z.ZodType>
function build(partial: boolean) {
  const obj = (shape: Shape) => (partial ? z.strictObject(shape).partial() : z.strictObject(shape))
  return obj({
    appear: obj({ minFrames: count, ofLast: count }),
    disappearMs: pos,
    focus: obj({
      minSize: unit, maxDistance: pos.optional(),
      zone: obj({ x: range, y: range }), stableMs: nonNeg, unfocusMs: nonNeg,
    }),
    stable: obj({ radius: pos, rotDeg: pos, ms: nonNeg }),
    moved: obj({ distance: pos }),
    rotated: obj({ angleDeg: pos, mode: z.enum(["settled", "step"]), notchAt: z.number().gt(0).max(1) }),
    tilted: obj({ angleDeg: pos }),
    faceChanged: obj({ stableMs: nonNeg, hysteresis: z.number().min(1) }),
    continuity: obj({ reappearMs: nonNeg }),
    surface: obj({ stableMs: nonNeg }),
    zone: obj({ stableMs: nonNeg, margin: nonNeg }),
    near: obj({ near: pos, apart: pos }),
    confidence: obj({
      min: unit, ambiguityLimit: unit, uncertainCooldownMs: nonNeg, estimatedIntrinsicsCap: unit,
      ramps: obj({ sidePx: ramp(0, Number.MAX_VALUE), cosGrazing: ramp(0, 1) }),
    }),
    disambiguation: obj({ continuityPxPerDeg: nonNeg, historyMs: pos }),
    filter: obj({ minCutoff: pos, beta: nonNeg, dCutoff: pos }),
    tickMs: pos,
  })
}

const partialSchema = build(true)
const fullSchema = build(false).superRefine((v, ctx) => {
  const t = v as {
    appear: { minFrames: number; ofLast: number }; near: { near: number; apart: number }
    focus: { zone: { x: [number, number]; y: [number, number] } }
    confidence: { ramps: { sidePx: [number, number]; cosGrazing: [number, number] } }
  }
  const bad = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message })
  if (t.appear.minFrames > t.appear.ofLast) bad(["appear", "minFrames"], `must be <= appear.ofLast (${t.appear.ofLast})`)
  if (t.near.near >= t.near.apart) bad(["near", "apart"], `must be > near.near (${t.near.near}), otherwise near/apart would flicker`)
  for (const axis of ["x", "y"] as const) if (t.focus.zone[axis][0] >= t.focus.zone[axis][1]) bad(["focus", "zone", axis], "must be [lo, hi] with lo < hi")
  if (t.confidence.ramps.sidePx[0] >= t.confidence.ramps.sidePx[1]) bad(["confidence", "ramps", "sidePx"], "must be [a, b] with a < b")
  if (t.confidence.ramps.cosGrazing[0] >= t.confidence.ramps.cosGrazing[1]) bad(["confidence", "ramps", "cosGrazing"], "must be [a, b] with a < b")
})

function describe(issues: readonly z.core.$ZodIssue[]): string[] {
  const out: string[] = []
  for (const i of issues) {
    const at = (path: readonly PropertyKey[]) => ["thresholds", ...path.map(String)].join(".")
    if (i.code === "unrecognized_keys") for (const key of i.keys) out.push(`${at([...i.path, key])}: unknown key`)
    else out.push(`${at(i.path)}: ${i.message}`)
  }
  return out
}

/** Throws a readable error naming every offending path. `merged` is only checked when `over` itself is valid. */
export function validateThresholds(over: unknown, merge: (over: any) => unknown): void {
  if (over === undefined) return
  const first = partialSchema.safeParse(over)
  if (!first.success) throw new Error(`Invalid thresholds:\n${describe(first.error.issues).map((l) => `  - ${l}`).join("\n")}`)
  const second = fullSchema.safeParse(merge(first.data))
  if (!second.success) throw new Error(`Invalid thresholds:\n${describe(second.error.issues).map((l) => `  - ${l}`).join("\n")}`)
}
