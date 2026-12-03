export type Cancel = () => void
/** Output port: time. Virtual in replay so that thresholds are simulated deterministically. */
export interface Clock {
  now(): number
  /** Optional: call `fn` every `everyMs`. Used to fire time-based events when no frame arrives. */
  every?(everyMs: number, fn: () => void): Cancel
}
