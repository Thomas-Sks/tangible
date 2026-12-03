import type { DeepPartial, Thresholds } from "../domain/config.js"
import type { PoseSnapshot, TangibleEvent } from "../domain/events/types.js"
import type { Registry } from "../domain/registry/registry.js"
import { Engine } from "../application/engine.js"
import type { Fixture } from "./fixture.js"

export interface RunResult {
  readonly events: readonly TangibleEvent[]
  readonly snapshots: readonly PoseSnapshot[]
  readonly final: PoseSnapshot
  readonly absoluteEnabledAt: ReadonlyMap<number, boolean>
}

/** Replay a fixture through the engine synchronously and deterministically (virtual time = frame time). */
export function runFixture(fixture: Fixture, registry: Registry, opts: { thresholds?: DeepPartial<Thresholds>; flushMs?: number; snapshots?: boolean } = {}): RunResult {
  const engine = new Engine(registry, fixture.header.camera, opts.thresholds)
  const events: TangibleEvent[] = []
  const snapshots: PoseSnapshot[] = []
  const absoluteEnabledAt = new Map<number, boolean>()
  let lastT = 0
  for (const f of fixture.frames) {
    events.push(...engine.step({ t: f.t, intrinsics: fixture.header.intrinsics, markers: f.markers, ...(f.motion ? { motion: f.motion } : {}) }))
    absoluteEnabledAt.set(f.t, engine.enabled().absolute)
    if (opts.snapshots) snapshots.push(engine.snapshot())
    lastT = f.t
  }
  const flush = opts.flushMs ?? 1000
  if (flush > 0) {
    const tick = engine.tickMs
    for (let t = lastT + tick; t <= lastT + flush; t += tick) events.push(...engine.tick(t))
  }
  return { events, snapshots, final: engine.snapshot(), absoluteEnabledAt }
}
