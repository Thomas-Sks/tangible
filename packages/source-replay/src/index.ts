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
  let run = 0 // bumps on every stop() and every new run: an older loop notices and returns
  let running: Promise<void> | null = null
  let nextBase = 0 // timeline offset of the next run, so time never goes backwards across restarts

  async function play(id: number, base: number): Promise<void> {
    let last = 0
    for (const [i, f] of fixture.frames.entries()) {
      if (pace) await pace.sleep(i === 0 ? 0 : (f.t - last) / (pace.speed ?? 1))
      if (id !== run) return
      const t = base + f.t
      clock?.advanceTo(t)
      nextBase = t
      const frame: DetectionFrame = { t, intrinsics: fixture.header.intrinsics, markers: f.markers, ...(f.motion ? { motion: f.motion } : {}) }
      for (const cb of [...listeners]) cb(frame)
      last = f.t
    }
    clock?.advanceTo(base + last + flushMs)
    nextBase = base + last + flushMs
  }

  return {
    subscribe(cb): Unsubscribe { listeners.add(cb); return () => { listeners.delete(cb) } },
    /**
     * Idempotent while running (joins the current run). After the end or after stop() it starts a fresh run
     * from frame 0. Frame times are shifted to continue after the previous run (and the clock, if it moved on),
     * because a clock never goes backwards: timestamps stay non-decreasing across restarts.
     */
    start() {
      if (running) return running
      const id = ++run
      const base = Math.max(nextBase, clock?.now() ?? 0)
      const p = play(id, base).finally(() => { if (running === p) running = null })
      running = p
      return p
    },
    stop() {
      run++
      running = null
    },
  }
}

/**
 * Wrap any DetectionInput and record what it delivers, to be saved as a fixture (R12).
 * A fixture has one set of intrinsics (its header). If the source changes resolution mid-session,
 * `intrinsicsChanged()` returns true and the recording is not faithful: split it or record again.
 */
export function recordSource(source: DetectionInput, header: Fixture["header"]): { readonly input: DetectionInput; fixture(): Fixture; intrinsicsChanged(): boolean } {
  const frames: FixtureFrame[] = []
  let changed = false
  const same = (a: DetectionFrame["intrinsics"], b: DetectionFrame["intrinsics"]) => JSON.stringify(a) === JSON.stringify(b)
  const input: DetectionInput = {
    subscribe: (cb) => source.subscribe((f) => {
      if (!same(f.intrinsics, header.intrinsics)) changed = true
      frames.push({ t: f.t, markers: f.markers.map((m) => ({ id: m.id, corners: m.corners, ...(m.blur !== undefined ? { blur: m.blur } : {}) })), ...(f.motion ? { motion: f.motion } : {}) })
      cb(f)
    }),
    start: () => source.start(),
    stop: () => source.stop(),
  }
  return { input, fixture: () => ({ header, frames }), intrinsicsChanged: () => changed }
}
