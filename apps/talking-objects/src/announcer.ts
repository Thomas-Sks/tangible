import type { PoseSnapshot, TangibleEvent } from "@tangible/core"
import { PHRASES } from "./phrases.js"

export interface Spoken { readonly name: string; readonly note?: string | undefined }

export interface Output {
  /** Speak (and mirror to an aria-live region). `audioFor`: play this object's stored voice instead, if any. */
  say(text: string, opts?: { readonly interrupt?: boolean; readonly audioFor?: string }): void
  earcon(kind: "idle" | "ok" | "lost"): void
}

export interface AnnouncerOptions {
  readonly repeatMs?: number
  readonly awayMs?: number
  readonly notRecognisedEveryMs?: number
  readonly idleMs?: number
  /** Doubt is only reported for objects at most this far (metres): out-of-reach objects are never mentioned. */
  readonly reachM?: number
}

interface State { announcedT: number; unfocusT: number }

/**
 * Decides what to say (U1–U6). "In the hand" is the core's `focus`, configured by the app to mean within reach,
 * lower-central and held (see model.ts). Events of a frame are decided on the frame's snapshot, so two objects
 * focused in the same frame are named together and never one alone. Pure: no DOM, no clock.
 */
export class Announcer {
  private readonly o: Required<AnnouncerOptions>
  private readonly states = new Map<string, State>()
  private batch: TangibleEvent[] = []
  private lastNotRecognised = Number.NEGATIVE_INFINITY
  private lastGroup = ""
  private lastActivityT = 0
  private lastIdleT = 0
  private nowT = 0
  private readonly out: Output

  constructor(private readonly productOf: (objectId: string) => Spoken | null, out: Output, opts: AnnouncerOptions = {}) {
    this.o = { repeatMs: 4000, awayMs: 1000, notRecognisedEveryMs: 3000, idleMs: 20000, reachM: 0.55, ...opts }
    this.out = { say: (text, o) => { this.lastActivityT = this.nowT; out.say(text, o) }, earcon: (k) => out.earcon(k) }
  }

  onEvent(e: TangibleEvent): void { this.batch.push(e) }

  onSnapshot(s: PoseSnapshot): void {
    const t = (this.nowT = s.t)
    const events = this.batch
    this.batch = []
    for (const e of events) if (e.name === "unfocus") this.state(e.object).unfocusT = e.t
    const focused = s.objects.filter((o) => o.focused).map((o) => o.id).sort()
    if (focused.length) this.lastActivityT = t

    // U3: several objects in the hand: name them all, never one alone.
    if (focused.length >= 2) {
      const key = focused.join(",")
      if (key !== this.lastGroup) {
        this.lastGroup = key
        this.out.say(PHRASES.two(focused.map((id) => this.productOf(id)?.name ?? PHRASES.unknown.replace(".", ""))), { interrupt: true })
        for (const id of focused) this.state(id).announcedT = t
      }
      return
    }
    this.lastGroup = ""

    for (const e of events) {
      if (e.name === "focus") {
        const st = this.state(e.object)
        if (t - st.announcedT < this.o.repeatMs && e.t - st.unfocusT < this.o.awayMs) continue // U4
        st.announcedT = t
        const p = this.productOf(e.object)
        if (!p) this.out.say(PHRASES.unknown, { interrupt: true })
        else this.out.say(PHRASES.announce(p.name, p.note), { interrupt: true, audioFor: e.object }) // U1
      } else if (e.name === "uncertain" && (e.about === "focus" || e.about === "appear")) {
        // U5: doubt is reported only for an object within reach; never about the rest of the room.
        const o = s.objects.find((x) => x.id === e.object)
        const p = o?.cameraPose?.position ?? o?.lastCameraPose?.position
        if (p && Math.hypot(p[0], p[1], p[2]) <= this.o.reachM && t - this.lastNotRecognised >= this.o.notRecognisedEveryMs) {
          this.lastNotRecognised = t
          this.out.say(PHRASES.notRecognised)
        }
      }
    }
    if (t - Math.max(this.lastActivityT, this.lastIdleT) >= this.o.idleMs) { this.lastIdleT = t; this.out.earcon("idle") } // U6
  }

  private state(id: string): State {
    let st = this.states.get(id)
    if (!st) this.states.set(id, (st = { announcedT: Number.NEGATIVE_INFINITY, unfocusT: Number.NEGATIVE_INFINITY }))
    return st
  }
}
