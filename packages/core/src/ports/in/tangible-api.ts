import type { EventName, EventOf, PoseSnapshot, RuleEvent } from "../../domain/events/types.js"
import type { Registry } from "../../domain/registry/registry.js"
import type { Unsubscribe } from "./detection-input.js"

/** What an application uses. */
export interface Tangible {
  on<N extends EventName>(name: N, cb: (event: EventOf<N>) => void): Unsubscribe
  /** Subscribe to events emitted by declarative rules, by their `then.emit` name. */
  onRule(name: string, cb: (event: RuleEvent) => void): Unsubscribe
  readonly poses: {
    subscribe(cb: (snapshot: PoseSnapshot) => void): Unsubscribe
    current(): PoseSnapshot
  }
  readonly registry: Registry
  /** Event families currently live. Absolute events are off with a mobile camera and no visible reference (R6). */
  enabledEventFamilies(): { readonly absolute: boolean; readonly relative: boolean }
  /** Errors thrown by app handlers and pose listeners, oldest first (the last 50). They never stop the pipeline. */
  errors(): readonly unknown[]
  /** Start the source. Called automatically by createTangible unless `autoStart: false`. */
  start(): Promise<void>
  dispose(): void
}
