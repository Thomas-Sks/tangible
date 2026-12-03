import type { Cancel, Clock } from "@tangible/core"

/** System clock adapter for live sessions (the core itself never reads the time). */
export function systemClock(): Clock {
  return {
    now: () => performance.now(),
    every(ms: number, fn: () => void): Cancel {
      const id = setInterval(fn, ms)
      return () => clearInterval(id)
    },
  }
}
