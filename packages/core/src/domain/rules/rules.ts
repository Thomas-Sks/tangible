import { z } from "zod"
import type { EventName, RuleEvent, TangibleEvent } from "../events/types.js"

const eventNames = [
  "appear", "disappear", "focus", "unfocus", "moved", "rotated", "tilted", "faceChanged",
  "liftedFrom", "placedOn", "near", "apart", "enterZone", "leaveZone", "uncertain", "ambiguous",
] as const satisfies readonly EventName[]

/** Declarative rule: when X then emit a named event. Rules are data, validated like the registry. */
export const ruleSchema = z.strictObject({
  id: z.string().min(1),
  when: z.strictObject({
    event: z.enum(eventNames),
    object: z.string().optional(),
    minConfidence: z.number().min(0).max(1).optional(),
  }),
  then: z.strictObject({
    emit: z.string().min(1),
    payload: z.record(z.string(), z.unknown()).optional(),
  }),
})
export type Rule = z.infer<typeof ruleSchema>

export function parseRules(input: unknown): Rule[] {
  return z.array(ruleSchema).parse(input)
}

const objectsOf = (e: TangibleEvent): readonly string[] => {
  if ("object" in e) return [e.object]
  if ("objects" in e) return e.objects
  if ("a" in e) return [e.a, e.b]
  return []
}

export function evaluateRules(rules: readonly Rule[], events: readonly TangibleEvent[]): RuleEvent[] {
  const out: RuleEvent[] = []
  for (const e of events) {
    for (const r of rules) {
      if (r.when.event !== e.name) continue
      if (r.when.object !== undefined && !objectsOf(e).includes(r.when.object)) continue
      if (r.when.minConfidence !== undefined && e.confidence < r.when.minConfidence) continue
      out.push({ name: r.then.emit, t: e.t, confidence: e.confidence, rule: r.id, source: e.name, payload: { objects: objectsOf(e), ...(r.then.payload ?? {}) } })
    }
  }
  return out
}
