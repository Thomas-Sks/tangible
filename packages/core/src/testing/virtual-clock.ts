import type { Cancel, Clock } from "../ports/out/clock.js"

/** Deterministic clock for replay: time only moves when `advanceTo` is called. */
export class VirtualClock implements Clock {
  private t = 0
  private timers: { next: number; every: number; fn: () => void; alive: boolean }[] = []
  now(): number { return this.t }
  every(everyMs: number, fn: () => void): Cancel {
    const timer = { next: this.t + everyMs, every: everyMs, fn, alive: true }
    this.timers.push(timer)
    return () => { timer.alive = false }
  }
  advanceTo(t: number): void {
    for (;;) {
      const due = this.timers.filter((x) => x.alive && x.next <= t).sort((a, b) => a.next - b.next)[0]
      if (!due) break
      this.t = due.next
      due.next += due.every
      due.fn()
    }
    this.t = Math.max(this.t, t)
  }
}
