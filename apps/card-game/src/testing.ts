// Test helpers: describe card gestures as a synthetic scene, replay it through the real core and the game.
import { createTangible, loadRegistry } from "@tangible/core"
import { sceneFromJson, synthesize, type Fixture, type SceneJson } from "@tangible/core/testing"
import { replaySource, VirtualClock } from "@tangible/source-replay"
import { cameraConfig, cardDataSchema, cardRegistry, coreThresholds } from "./cards.js"
import { initialState, step, type Effect, type GameInput, type GameState } from "./game.js"
import { connect, InputInterpreter } from "./input.js"

type Key = { t: number; x: number; y?: number; spinDeg?: number; flip?: "front" | "back" | "mid"; lift?: number }
type V3 = [number, number, number]

/** Keyframes of one card: position on the table (m), spin about its normal, and which face is up. */
export function card(keys: readonly Key[], present?: Array<[number, number]>) {
  return {
    keyframes: keys.map((k) => {
      const z = k.lift ?? (k.flip === "mid" ? 0.05 : 0)
      if (k.flip === "back" || k.flip === "mid") {
        // Turn over about the card's x axis (180 degrees), halfway for "mid".
        return { t: k.t, position: [k.x, k.y ?? 0, z] as V3, axis: [1, 0, 0] as V3, angleDeg: k.flip === "mid" ? 90 : 180 }
      }
      return { t: k.t, position: [k.x, k.y ?? 0, z] as V3, axis: [0, 0, 1] as V3, angleDeg: k.spinDeg ?? 0 }
    }),
    ...(present ? { present } : {}),
  } as { keyframes: Array<{ t: number; position: V3; axis: V3; angleDeg: number }>; present?: Array<[number, number]> }
}

export function table(name: string, durationMs: number, things: Record<string, ReturnType<typeof card>>): SceneJson {
  return {
    name, camera: cameraConfig, durationMs, noisePx: 0.3, seed: 7,
    cameraPath: [{ t: 0, eye: [0, 0, 0.6], target: [0, 0, 0], up: [0, 1, 0] }],
    things,
  }
}

export interface PlayResult { readonly state: GameState; readonly effects: Array<Effect & { t: number }>; readonly inputs: GameInput[] }

/** Replay a scene through createTangible (same path as live), the interpreter and the reducer. */
export async function play(scene: SceneJson, start: GameState = initialState(), extra: GameInput[] = []): Promise<PlayResult> {
  const registry = loadRegistry(cardRegistry, { dataSchema: cardDataSchema })
  return playFixture(synthesize(sceneFromJson(scene), registry), start, extra)
}

/** Replay a recorded or synthetic fixture through the game. */
export async function playFixture(fixture: Fixture, start: GameState = initialState(), extra: GameInput[] = []): Promise<PlayResult> {
  const registry = loadRegistry(cardRegistry, { dataSchema: cardDataSchema })
  const clock = new VirtualClock()
  const t = await createTangible({ registry, camera: cameraConfig, thresholds: coreThresholds, source: replaySource(fixture, clock, 0), clock, autoStart: false })
  let state = start
  const effects: Array<Effect & { t: number }> = []
  const inputs: GameInput[] = []
  const pending = [...extra].sort((a, b) => a.t - b.t)
  const send = (i: GameInput) => {
    while (pending.length && pending[0]!.t <= i.t) apply(pending.shift()!)
    apply(i)
  }
  const apply = (i: GameInput) => {
    inputs.push(i)
    const r = step(state, i)
    state = r.state
    effects.push(...r.effects.map((e) => ({ ...e, t: i.t })))
  }
  connect(t, new InputInterpreter(), send)
  await t.start()
  pending.forEach(apply)
  return { state, effects, inputs }
}
