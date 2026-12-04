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
  /**
   * "Picked up" = in the hand (the core's focus) AND brought at least `pickUpM` closer to the camera within the last
   * `pickUpMs`. A product lying within reach, or seen while turning the head, keeps about the same distance and is
   * not announced; lifting it from the table towards you is.
   */
  readonly pickUpM?: number
  readonly pickUpMs?: number
}

interface State { announcedT: number; unfocusT: number; picked: boolean; seen: Array<{ t: number; d: number }>; doubtT: number }

/**
 * Decides what to say (U1–U6). "In the hand" is the core's `focus`, configured by the app to mean within reach,
 * lower-central and held (see model.ts); "picked up" adds that it came closer (see `pickUpM`). Events of a frame are decided on the frame's snapshot, so two objects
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
    this.o = { repeatMs: 4000, awayMs: 1000, notRecognisedEveryMs: 3000, idleMs: 20000, reachM: 0.55, pickUpM: 0.1, pickUpMs: 2500, ...opts }
    this.out = { say: (text, o) => { this.lastActivityT = this.nowT; out.say(text, o) }, earcon: (k) => out.earcon(k) }
  }

  onEvent(e: TangibleEvent): void { this.batch.push(e) }

  onSnapshot(s: PoseSnapshot): void {
    const t = (this.nowT = s.t)
    const events = this.batch
    this.batch = []
    for (const e of events) if (e.name === "unfocus") { const st = this.state(e.object); st.unfocusT = e.t; st.picked = false }
    // Distance history, and the moment a focused object qualifies as picked up (it came closer).
    const newlyPicked = new Set<string>()
    for (const o of s.objects) {
      const st = this.state(o.id)
      const p = o.visible ? o.cameraPose?.position : undefined
      if (p) st.seen.push({ t, d: Math.hypot(p[0], p[1], p[2]) })
      while (st.seen.length && st.seen[0]!.t < t - this.o.pickUpMs) st.seen.shift()
      if (!o.focused) { st.picked = false; continue }
      if (!st.picked && p && st.seen.length) {
        const now = st.seen[st.seen.length - 1]!.d
        if (Math.max(...st.seen.map((x) => x.d)) - now >= this.o.pickUpM) { st.picked = true; newlyPicked.add(o.id) }
      }
    }
    const focused = s.objects.filter((o) => o.focused && this.state(o.id).picked).map((o) => o.id).sort()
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

    for (const id of newlyPicked) {
      const st = this.state(id)
      if (t - st.announcedT < this.o.repeatMs && t - st.unfocusT < this.o.awayMs) continue // U4
      st.announcedT = t
      const p = this.productOf(id)
      if (!p) this.out.say(PHRASES.unknown, { interrupt: true })
      else this.out.say(PHRASES.announce(p.name, p.note), { interrupt: true, audioFor: id }) // U1
    }
    for (const e of events) {
      if (e.name === "focus") continue // announced above, once picked up
      else if (e.name === "uncertain" && (e.about === "focus" || e.about === "appear")) {
        // U5: doubt is reported only for an object within reach; never about the rest of the room.
        const o = s.objects.find((x) => x.id === e.object)
        const p = o?.cameraPose?.position ?? o?.lastCameraPose?.position
        // Only a lasting doubt: a sticker blurred for a moment while being lifted is recognised a frame later.
        const st = this.state(e.object), inReach = !!p && Math.hypot(p[0], p[1], p[2]) <= this.o.reachM
        const lasting = inReach && e.t - st.doubtT <= this.o.pickUpMs
        if (inReach) st.doubtT = e.t
        if (lasting && t - this.lastNotRecognised >= this.o.notRecognisedEveryMs) {
          this.lastNotRecognised = t
          this.out.say(PHRASES.notRecognised)
        }
      }
    }
    if (t - Math.max(this.lastActivityT, this.lastIdleT) >= this.o.idleMs) { this.lastIdleT = t; this.out.earcon("idle") } // U6
  }

  private state(id: string): State {
    let st = this.states.get(id)
    if (!st) this.states.set(id, (st = { announcedT: Number.NEGATIVE_INFINITY, unfocusT: Number.NEGATIVE_INFINITY, picked: false, seen: [], doubtT: Number.NEGATIVE_INFINITY }))
    return st
  }
}
