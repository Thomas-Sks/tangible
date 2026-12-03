/** Sound effects synthesised with Web Audio (no audio files). Every sound has a caption for deaf and hard-of-hearing players. */
export type Sound = "blip" | "lock" | "pip" | "tick" | "go" | "strike" | "hit" | "shield" | "heal" | "hex" | "ko" | "win" | "weak" | "scream" | "heartbeat" | "growl" | "whisper"

export const CAPTIONS: Record<Sound, string> = {
  blip: "[selection click]", lock: "[lock-in chime]", pip: "[energy blip]", tick: "[countdown beep]", go: "[gong]",
  strike: "[whoosh]", hit: "[thud]", shield: "[shield hum]", heal: "[healing sparkle]", hex: "[cackle]", ko: "[knock-out wail]", win: "[victory fanfare]", weak: "[fizzle]", scream: "[horrible scream]", heartbeat: "[heartbeat]", growl: "[low growl]", whisper: "[whispers]",
}

export class Sfx {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  muted = false

  /** Must be called from a user gesture (browser autoplay rules). */
  unlock(): void {
    if (this.ctx) return
    this.ctx = new AudioContext()
    this.master = this.ctx.createGain()
    this.master.gain.value = 0.5
    this.master.connect(this.ctx.destination)
  }

  private drone: { gain: GainNode; osc: OscillatorNode[]; filter: BiquadFilterNode } | null = null

  /** Continuous low drone; `level` 0..1 raises volume, pitch tension and brightness (danger). */
  setDrone(level: number): void {
    const c = this.ctx, out = this.master
    if (!c || !out) return
    if (!this.drone) {
      const gain = c.createGain(), filter = c.createBiquadFilter()
      gain.gain.value = 0; filter.type = "lowpass"; filter.frequency.value = 220
      filter.connect(gain).connect(out)
      const osc = [55, 55.7, 82.4].map((f) => { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(filter); o.start(); return o })
      this.drone = { gain, osc, filter }
    }
    const t = c.currentTime, d = this.drone
    d.gain.gain.setTargetAtTime(this.muted ? 0 : level * 0.18, t, 0.4)
    d.filter.frequency.setTargetAtTime(200 + level * 900, t, 0.4)
    d.osc[1]!.frequency.setTargetAtTime(55.7 + level * 3.5, t, 0.6) // beating grows with danger
  }

  play(s: Sound): void {
    const c = this.ctx, out = this.master
    if (!c || !out || this.muted) return
    const t = c.currentTime
    const tone = (type: OscillatorType, f0: number, f1: number, dur: number, vol = 0.3, delay = 0) => {
      const o = c.createOscillator(), g = c.createGain()
      o.type = type
      o.frequency.setValueAtTime(f0, t + delay)
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + delay + dur)
      g.gain.setValueAtTime(0.0001, t + delay)
      g.gain.exponentialRampToValueAtTime(vol, t + delay + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur)
      o.connect(g).connect(out)
      o.start(t + delay); o.stop(t + delay + dur + 0.05)
    }
    const noise = (dur: number, f: number, vol = 0.3) => {
      const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate)
      const d = b.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length)
      const src = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain()
      src.buffer = b; flt.type = "bandpass"; flt.frequency.setValueAtTime(f, t); flt.frequency.exponentialRampToValueAtTime(f * 3, t + dur)
      g.gain.value = vol
      src.connect(flt).connect(g).connect(out)
      src.start(t)
    }
    switch (s) {
      case "blip": tone("square", 660, 880, 0.08, 0.12); break
      case "lock": tone("triangle", 523, 523, 0.12, 0.25); tone("triangle", 784, 784, 0.25, 0.25, 0.1); break
      case "pip": tone("sine", 1200, 1500, 0.05, 0.06); break
      case "tick": tone("square", 440, 440, 0.1, 0.15); break
      case "go": tone("sawtooth", 220, 110, 0.8, 0.25); tone("sine", 330, 165, 0.8, 0.2); break
      case "strike": noise(0.25, 600, 0.35); break
      case "hit": tone("sine", 180, 45, 0.3, 0.6); noise(0.12, 300, 0.25); break
      case "shield": tone("sine", 300, 600, 0.35, 0.2); tone("sine", 450, 900, 0.35, 0.12); break
      case "heal": [0, 0.07, 0.14].forEach((d, i) => tone("sine", 880 + i * 220, 1320 + i * 220, 0.2, 0.12, d)); break
      case "hex": tone("sawtooth", 900, 300, 0.4, 0.15); tone("sawtooth", 950, 320, 0.4, 0.1, 0.05); break
      case "ko": tone("sawtooth", 600, 60, 1.1, 0.3); break
      case "win": [523, 659, 784, 1047].forEach((f, i) => tone("triangle", f, f, 0.3, 0.25, i * 0.13)); break
      case "weak": tone("square", 300, 120, 0.25, 0.12); break
      case "growl": tone("sawtooth", 70, 52, 0.9, 0.35); tone("sawtooth", 73, 50, 0.9, 0.25); noise(0.9, 150, 0.25); break
      case "whisper": noise(1.4, 2600, 0.12); noise(1.1, 3400, 0.08); break
      case "heartbeat": tone("sine", 70, 40, 0.14, 0.6); tone("sine", 65, 38, 0.16, 0.45, 0.22); break
      case "scream": {
        // Distorted screech: detuned saws sliding down plus a noise burst, through a wave shaper.
        const shaper = c.createWaveShaper()
        const curve = new Float32Array(1024)
        for (let i = 0; i < curve.length; i++) { const x = (i / 512) - 1; curve[i] = Math.tanh(x * 6) }
        shaper.curve = curve
        const g = c.createGain()
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6)
        shaper.connect(g).connect(out)
        for (const [f0, f1] of [[1400, 380], [1480, 420], [990, 260]] as const) {
          const o = c.createOscillator()
          o.type = "sawtooth"
          o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 1.5)
          const vib = c.createOscillator(), vg = c.createGain()
          vib.frequency.value = 23; vg.gain.value = 60
          vib.connect(vg).connect(o.frequency)
          o.connect(shaper); o.start(t); o.stop(t + 1.6); vib.start(t); vib.stop(t + 1.6)
        }
        noise(0.5, 1800, 0.5)
        break
      }
    }
  }
}
