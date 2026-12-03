import type { PoseSnapshot, TangibleEvent } from "@tangible/core"
import { slotOf, type SlotData } from "./data.js"
import { PHRASES } from "./phrases.js"

export interface Output {
  /** Speak (and mirror to an aria-live region). `interrupt` cancels what is being said. */
  say(text: string, opts?: { readonly interrupt?: boolean }): void
  earcon(kind: "idle" | "ok" | "lost"): void
}

export interface AnnouncerOptions {
  /** App's own confidence bar on top of the core's (V1, V3). */
  readonly announceMin?: number
  /** Do not repeat the same box within this delay... (V2) */
  readonly repeatMs?: number
  /** ...unless it was out of focus at least this long. */
  readonly awayMs?: number
  readonly notRecognisedEveryMs?: number
  readonly idleMs?: number
  /** "Bring it closer": a box seen roughly in front, but too far to be in focus, for this long. */
  readonly tooFarMs?: number
}

interface SlotState { announcedT: number; unfocusT: number }

/**
 * Decides what to say from core events and pose snapshots (V1–V6). Pure logic: no DOM, no clock.
 * Events of a frame are collected, then decided on the frame's snapshot, so two boxes focused in the same frame
 * are announced together and never one alone (V4).
 */
export class Announcer {
  private readonly o: Required<AnnouncerOptions>
  private readonly slots = new Map<number, SlotState>()
  private batch: TangibleEvent[] = []
  private lastNotRecognised = Number.NEGATIVE_INFINITY
  private lastGroup = ""
  private lastActivityT = 0
  private lastIdleT = 0
  private farSince = new Map<number, number>()
  enabled = true

  private readonly out: Output
  constructor(private readonly labelOf: (slot: number) => SlotData | null, out: Output, opts: AnnouncerOptions = {}) {
    // Anything said counts as activity for the idle reassurance (V6).
    this.out = { say: (text, o) => { this.lastActivityT = this.nowT; out.say(text, o) }, earcon: (k) => out.earcon(k) }
    this.o = { announceMin: 0.6, repeatMs: 4000, awayMs: 1000, notRecognisedEveryMs: 3000, idleMs: 20000, tooFarMs: 1500, ...opts }
  }

  onEvent(e: TangibleEvent): void { this.batch.push(e) }

  private nowT = 0

  onSnapshot(s: PoseSnapshot): void {
    const t = s.t
    this.nowT = t
    const events = this.batch
    this.batch = []
    for (const e of events) {
      if (e.name === "unfocus") { const k = slotOf(e.object); if (k !== null) this.state(k).unfocusT = e.t }
    }
    if (s.objects.some((o) => o.focused)) this.lastActivityT = t
    if (!this.enabled) return

    const focused = s.objects.filter((o) => o.focused).map((o) => slotOf(o.id)).filter((k): k is number => k !== null).sort((a, b) => a - b)
    const ambiguous = events.some((e) => e.name === "ambiguous" && e.about === "focus")

    // V4: several boxes in focus: name them all, never one alone.
    if (focused.length >= 2 || ambiguous) {
      const key = focused.join(",")
      if (focused.length >= 2 && key !== this.lastGroup) {
        this.lastGroup = key
        const names = focused.map((k) => this.labelOf(k)?.label ?? PHRASES.unlabelled.split(".")[0]!)
        this.out.say(PHRASES.two(names), { interrupt: true })
        for (const k of focused) this.state(k).announcedT = t
      }
      return
    }
    if (focused.length < 2) this.lastGroup = ""

    for (const e of events) {
      if (e.name === "focus") {
        const k = slotOf(e.object)
        if (k === null) continue
        if (e.confidence < this.o.announceMin) { this.notRecognised(t); continue }
        const st = this.state(k)
        const away = e.t - st.unfocusT
        if (t - st.announcedT < this.o.repeatMs && away < this.o.awayMs) continue // V2
        st.announcedT = t
        const data = this.labelOf(k)
        if (!data?.label) this.out.say(PHRASES.unlabelled, { interrupt: true }) // V5
        else this.out.say(PHRASES.announce(data.label, data.note), { interrupt: true }) // V1
      } else if (e.name === "uncertain" && (e.about === "focus" || e.about === "appear")) {
        // V3, only for a box the user is presenting: straight ahead and within arm's reach.
        // Boxes seen in passing around the room must not trigger a warning every few seconds.
        const o = s.objects.find((x) => x.id === e.object)
        const p = o?.cameraPose?.position ?? o?.lastCameraPose?.position
        if (p && p[2] < 0.7 && Math.abs(p[0] / p[2]) < 0.3 && Math.abs(p[1] / p[2]) < 0.3) this.notRecognised(t)
      }
    }

    // "Bring it closer": a box straight ahead but too small to be in focus.
    for (const o of s.objects) {
      const k = slotOf(o.id)
      if (k === null) continue
      const p = o.cameraPose?.position
      const ahead = !!p && !o.focused && p[2] > 0.45 && p[2] < 1.3 && Math.abs(p[0] / p[2]) < 0.3 && Math.abs(p[1] / p[2]) < 0.3
      if (!ahead) { this.farSince.delete(k); continue }
      const since = this.farSince.get(k) ?? t
      this.farSince.set(k, since)
      if (t - since >= this.o.tooFarMs && t - this.lastNotRecognised >= this.o.notRecognisedEveryMs) {
        this.lastNotRecognised = t
        this.out.say(PHRASES.tooFar)
        this.farSince.set(k, t)
      }
    }

    // V6: reassure the user that the app is still listening.
    if (t - Math.max(this.lastActivityT, this.lastIdleT) >= this.o.idleMs) { this.lastIdleT = t; this.out.earcon("idle") }
  }

  private notRecognised(t: number): void {
    if (t - this.lastNotRecognised < this.o.notRecognisedEveryMs) return
    this.lastNotRecognised = t
    this.out.say(PHRASES.notRecognised)
  }

  private state(k: number): SlotState {
    let st = this.slots.get(k)
    if (!st) this.slots.set(k, (st = { announcedT: Number.NEGATIVE_INFINITY, unfocusT: Number.NEGATIVE_INFINITY }))
    return st
  }
}
