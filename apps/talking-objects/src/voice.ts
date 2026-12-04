import type { Output } from "./announcer.js"
import { FIXED_PHRASES, phraseFile } from "./phrases.js"

/** 50 ms of silence as a WAV file (8 kHz, 8-bit mono), played inside the first tap to unlock the audio element on mobile. */
export function silentWav(): string {
  const n = 400, b = new Uint8Array(44 + n), v = new DataView(b.buffer)
  const str = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i) }
  str(0, "RIFF"); v.setUint32(4, 36 + n, true); str(8, "WAVE"); str(12, "fmt ")
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true)
  v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, "data"); v.setUint32(40, n, true)
  b.fill(128, 44) // 8-bit PCM silence
  let bin = ""
  for (const x of b) bin += String.fromCharCode(x)
  return `data:audio/wav;base64,${btoa(bin)}`
}



/**
 * Speaks with the product's stored ElevenLabs voice when there is one, else the device voice. Every message is also
 * written to an aria-live region, so screen reader users get it even with the app voice muted.
 */
export class Voice implements Output {
  rate = 1
  muted = false
  private ctx: AudioContext | null = null
  /**
   * One audio element for every clip. Mobile browsers only let a page play sound that starts inside a tap; an element
   * that played once inside a tap may play again later. A new Audio() per clip would be blocked outside the tap.
   */
  private readonly player: HTMLAudioElement = new Audio()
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

  /** Call synchronously inside a tap (before any await): unlocks clips, the device voice and the earcons. */
  unlock(): void {
    this.ctx ??= new AudioContext()
    void this.ctx.resume()
    if (!this.player.dataset.unlocked) {
      this.player.src = silentWav()
      void this.player.play().then(() => { this.player.dataset.unlocked = "1" }).catch(() => undefined)
    }
    const synth = globalThis.speechSynthesis
    if (synth && !this.spoke) {
      // iOS keeps the device voice silent until a first utterance is spoken inside a tap.
      const u = new SpeechSynthesisUtterance(" ")
      u.volume = 0
      synth.speak(u)
      this.spoke = true
    }
  }
  private spoke = false

  say(text: string, opts: { interrupt?: boolean; audioFor?: string } = {}): void {
    this.live.textContent = ""
    setTimeout(() => { this.live.textContent = text }, 30) // re-set so a repeated sentence is announced again
    this.lastLine.textContent = text
    if (this.muted) return
    if (opts.interrupt) { this.player.pause(); globalThis.speechSynthesis?.cancel() }
    // Product: its stored ElevenLabs clip. Fixed sentence: the clip shipped with the app. Otherwise the device voice.
    const clip = opts.audioFor ? this.clips.get(opts.audioFor) : this.phraseUrl(text)
    if (clip) {
      this.player.src = clip
      this.player.playbackRate = this.rate
      void this.player.play().catch(() => this.speak(text))
      return
    }
    this.speak(text)
  }

  /** Set to false when the build has no phrase clips (`public/voice/manifest.json` missing). */
  phraseClips: ReadonlySet<string> | null = null
  private phraseUrl(text: string): string | undefined {
    if (!this.phraseClips || !FIXED_PHRASES.includes(text)) return undefined
    const f = phraseFile(text)
    return this.phraseClips.has(f) ? `${import.meta.env.BASE_URL}voice/${f}` : undefined
  }

  /** Load the list of shipped phrase clips (fails quietly: the device voice is used instead). */
  async loadPhraseClips(): Promise<void> {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}voice/manifest.json`)
      if (r.ok) this.phraseClips = new Set((await r.json()) as string[])
    } catch { /* offline or not generated: device voice */ }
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
