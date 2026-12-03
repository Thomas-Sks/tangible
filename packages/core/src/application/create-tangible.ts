import { evaluateRules, parseRules, type Rule } from "../domain/rules/rules.js"
import type { CameraConfig, DeepPartial, Thresholds } from "../domain/config.js"
import type { EventName, EventOf, PoseSnapshot, RuleEvent, TangibleEvent } from "../domain/events/types.js"
import { loadRegistry, type Registry, type RegistryOptions } from "../domain/registry/registry.js"
import type { DetectionInput, MotionInput, Unsubscribe } from "../ports/in/detection-input.js"
import type { Tangible } from "../ports/in/tangible-api.js"
import type { Clock } from "../ports/out/clock.js"
import { Engine } from "./engine.js"

export interface TangibleOptions {
  /** A resolved registry, or raw registry JSON (validated here, throws a readable error). */
  readonly registry: Registry | unknown
  readonly registryOptions?: RegistryOptions
  readonly camera: CameraConfig
  readonly source: DetectionInput
  readonly motion?: MotionInput
  readonly clock?: Clock
  readonly thresholds?: DeepPartial<Thresholds>
  readonly rules?: readonly Rule[] | unknown
  /** Default true. Set false to register handlers before a replay source delivers its frames. */
  readonly autoStart?: boolean
}

const isRegistry = (r: unknown): r is Registry =>
  typeof r === "object" && r !== null && (r as Registry).markers instanceof Map && (r as Registry).objects instanceof Map

export async function createTangible(opts: TangibleOptions): Promise<Tangible> {
  const registry = isRegistry(opts.registry) ? opts.registry : loadRegistry(opts.registry, opts.registryOptions)
  const rules = opts.rules ? parseRules(opts.rules) : []
  const engine = new Engine(registry, opts.camera, opts.thresholds)
  const listeners = new Map<string, Set<(e: never) => void>>()
  const poseListeners = new Set<(s: PoseSnapshot) => void>()
  let latest: PoseSnapshot = engine.snapshot()

  const add = (key: string, cb: (e: never) => void): Unsubscribe => {
    let set = listeners.get(key)
    if (!set) listeners.set(key, (set = new Set()))
    set.add(cb)
    return () => { set!.delete(cb) }
  }
  const dispatch = (events: readonly TangibleEvent[]) => {
    const ruleEvents: RuleEvent[] = rules.length ? evaluateRules(rules, events) : []
    for (const e of events) for (const cb of [...(listeners.get(`e:${e.name}`) ?? [])]) (cb as (x: TangibleEvent) => void)(e)
    for (const e of ruleEvents) for (const cb of [...(listeners.get(`r:${e.name}`) ?? [])]) (cb as (x: RuleEvent) => void)(e)
    latest = engine.snapshot()
    for (const cb of [...poseListeners]) cb(latest)
  }

  const offFrames = opts.source.subscribe((frame) => dispatch(engine.step(frame)))
  const offMotion = opts.motion?.subscribe((m) => engine.setMotion(m))
  const offClock = opts.clock?.every?.(engine.tickMs, () => dispatch(engine.tick(opts.clock!.now())))
  let started: Promise<void> | null = null
  const start = () => (started ??= opts.source.start())
  if (opts.autoStart !== false) await start()

  return {
    start,
    registry,
    on: <N extends EventName>(name: N, cb: (e: EventOf<N>) => void) => add(`e:${name}`, cb as (e: never) => void),
    onRule: (name, cb) => add(`r:${name}`, cb as (e: never) => void),
    poses: {
      subscribe(cb) { poseListeners.add(cb); return () => { poseListeners.delete(cb) } },
      current: () => latest,
    },
    enabledEventFamilies: () => engine.enabled(),
    dispose() {
      offFrames(); offMotion?.(); offClock?.()
      opts.source.stop()
      listeners.clear(); poseListeners.clear()
    },
  }
}
