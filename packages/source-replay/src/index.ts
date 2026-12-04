import type { DetectionFrame, DetectionInput, Unsubscribe } from "@tangible/core"
import { parseJsonl, toJsonl, VirtualClock, type Fixture, type FixtureFrame } from "@tangible/core/testing"

export { parseJsonl, toJsonl, VirtualClock, type Fixture }


/** Real-time playback for people watching (devtools, demos): wait the recorded gap before each frame. */
export interface Pace {
  /** Injected so this package stays free of timers; in a browser: `(ms) => new Promise((r) => setTimeout(r, ms))`. */
  readonly sleep: (ms: number) => Promise<void>
  /** Playback speed, default 1 (real time). 2 plays twice as fast. */
  readonly speed?: number
}

/**
 * Replay source: implements the DetectionInput port from a recorded session.
 * `start()` delivers every frame in order and advances the virtual clock to each frame time,
 * so time-based behaviour is identical to a live run. After the last frame the clock runs on
 * for `flushMs` so pending timers (for example `disappear`) fire.
 * Without `pace` it runs as fast as possible (tests, CLI). With `pace` it waits between frames;
 * the events are the same either way, because the virtual clock follows the frame times.
 */
export function replaySource(fixture: Fixture, clock?: VirtualClock, flushMs = 1000, pace?: Pace): DetectionInput {
  const listeners = new Set<(f: DetectionFrame) => void>()
  let stopped = false
  return {
    subscribe(cb): Unsubscribe { listeners.add(cb); return () => { listeners.delete(cb) } },
    async start() {
      let last = 0
      for (const [i, f] of fixture.frames.entries()) {
        if (pace) await pace.sleep(i === 0 ? 0 : (f.t - last) / (pace.speed ?? 1))
        if (stopped) return
        clock?.advanceTo(f.t)
        const frame: DetectionFrame = { t: f.t, intrinsics: fixture.header.intrinsics, markers: f.markers, ...(f.motion ? { motion: f.motion } : {}) }
        for (const cb of [...listeners]) cb(frame)
        last = f.t
      }
      clock?.advanceTo(last + flushMs)
    },
    stop() { stopped = true },
  }
}

/** Wrap any DetectionInput and record what it delivers, to be saved as a fixture (R12). */
export function recordSource(source: DetectionInput, header: Fixture["header"]): { readonly input: DetectionInput; fixture(): Fixture } {
  const frames: FixtureFrame[] = []
  const input: DetectionInput = {
    subscribe: (cb) => source.subscribe((f) => {
      frames.push({ t: f.t, markers: f.markers.map((m) => ({ id: m.id, corners: m.corners, ...(m.blur !== undefined ? { blur: m.blur } : {}) })), ...(f.motion ? { motion: f.motion } : {}) })
      cb(f)
    }),
    start: () => source.start(),
    stop: () => source.stop(),
  }
  return { input, fixture: () => ({ header, frames }) }
}
