import type { Output } from "./announcer.js"

/**
 * Speaks with the product's stored ElevenLabs voice when there is one, else the device voice. Every message is also
 * written to an aria-live region, so screen reader users get it even with the app voice muted.
 */
export class Voice implements Output {
  rate = 1
  muted = false
  private ctx: AudioContext | null = null
  private current: HTMLAudioElement | null = null
  private readonly clips = new Map<string, string>()
  constructor(private readonly live: HTMLElement, private readonly lastLine: HTMLElement) {}

  /** base64 mp3 per object id, from the kit. */
  setClips(audio: Readonly<Record<string, string>>): void {
    for (const url of this.clips.values()) URL.revokeObjectURL(url)
    this.clips.clear()
    for (const [id, b64] of Object.entries(audio)) {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      this.clips.set(id, URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" })))
    }
  }

  unlock(): void {
    this.ctx ??= new AudioContext()
    void this.ctx.resume()
  }

  say(text: string, opts: { interrupt?: boolean; audioFor?: string } = {}): void {
    this.live.textContent = ""
    setTimeout(() => { this.live.textContent = text }, 30) // re-set so a repeated sentence is announced again
    this.lastLine.textContent = text
    if (this.muted) return
    if (opts.interrupt) { this.current?.pause(); globalThis.speechSynthesis?.cancel() }
    const clip = opts.audioFor ? this.clips.get(opts.audioFor) : undefined
    if (clip) {
      const a = new Audio(clip)
      a.playbackRate = this.rate
      this.current = a
      void a.play().catch(() => this.speak(text))
      return
    }
    this.speak(text)
  }

  private speak(text: string): void {
    const synth = globalThis.speechSynthesis
    if (!synth) return
    const u = new SpeechSynthesisUtterance(text)
    u.rate = this.rate
    u.lang = document.documentElement.lang || "en-US"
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
