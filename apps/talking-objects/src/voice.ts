import type { Output } from "./announcer.js"

/**
 * Output to the user: speech (Web Speech API) and earcons (Web Audio), always mirrored to an aria-live region so
 * screen reader users get every message even with the app voice muted.
 */
export class Voice implements Output {
  rate = 1
  muted = false
  private ctx: AudioContext | null = null
  constructor(private readonly live: HTMLElement, private readonly lastLine: HTMLElement) {}

  unlock(): void {
    this.ctx ??= new AudioContext()
    void this.ctx.resume()
  }

  say(text: string, opts: { interrupt?: boolean } = {}): void {
    this.live.textContent = ""
    // Re-set after a tick so the same sentence twice is announced twice by screen readers.
    setTimeout(() => { this.live.textContent = text }, 30)
    this.lastLine.textContent = text
    const synth = globalThis.speechSynthesis
    if (this.muted || !synth) return
    if (opts.interrupt) synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.rate = this.rate
    u.lang = navigator.language || "en-US"
    synth.speak(u)
  }

  earcon(kind: "idle" | "ok" | "lost"): void {
    const c = this.ctx
    if (!c || this.muted) return
    const notes = kind === "ok" ? [660, 880] : kind === "lost" ? [440, 330, 220] : [523]
    notes.forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.14
      o.type = "sine"; o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25)
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.3)
    })
  }
}
