import type { EventName, TangibleEvent } from "../domain/events/types.js"

export interface Expectation {
  readonly name: EventName
  /** Matches `object`, or either side of a pair (`a`/`b`), or any member of `objects`. */
  readonly object?: string
  readonly fromMs?: number
  readonly toMs?: number
  readonly minConfidence?: number
  readonly maxConfidence?: number
  /** Extra check on the event, for example a surface id or a face. */
  readonly where?: (e: TangibleEvent) => boolean
}

export const objectsOfEvent = (e: TangibleEvent): readonly string[] => {
  if ("object" in e) return [e.object]
  if ("objects" in e) return e.objects
  if ("a" in e) return [e.a, e.b]
  return []
}

const matches = (e: TangibleEvent, x: Expectation): boolean =>
  e.name === x.name &&
  (x.object === undefined || objectsOfEvent(e).includes(x.object)) &&
  (x.fromMs === undefined || e.t >= x.fromMs) &&
  (x.toMs === undefined || e.t <= x.toMs) &&
  (x.minConfidence === undefined || e.confidence >= x.minConfidence) &&
  (x.maxConfidence === undefined || e.confidence <= x.maxConfidence) &&
  (x.where === undefined || x.where(e))

const brief = (e: TangibleEvent) => `${e.name}@${e.t}ms ${objectsOfEvent(e).join(",")} conf=${e.confidence}`

/** Expected events must appear in this order (other events may be interleaved). Returns an error message or null. */
export function checkSequence(events: readonly TangibleEvent[], expected: readonly Expectation[]): string | null {
  let cursor = 0
  for (const x of expected) {
    let found = -1
    for (let i = cursor; i < events.length; i++) if (matches(events[i]!, x)) { found = i; break }
    if (found < 0) {
      const describe = `${x.name}${x.object ? ` (${x.object})` : ""} in [${x.fromMs ?? 0}, ${x.toMs ?? "end"}] ms`
      return `Missing expected event ${describe}. Got: ${events.slice(cursor).map(brief).join(" | ") || "(nothing)"}`
    }
    cursor = found + 1
  }
  return null
}

/** No event matching this expectation may occur. Returns an error message or null. */
export function checkNone(events: readonly TangibleEvent[], forbidden: Expectation): string | null {
  const e = events.find((x) => matches(x, forbidden))
  return e ? `Unexpected event ${brief(e)}` : null
}

export function checkAll(events: readonly TangibleEvent[], expected: readonly Expectation[], forbidden: readonly Expectation[] = []): string | null {
  return checkSequence(events, expected) ?? forbidden.map((f) => checkNone(events, f)).find((m) => m !== null) ?? null
}
