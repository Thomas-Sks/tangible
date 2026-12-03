import { describe, expect, it } from "vitest"
import { loadRegistry } from "@tangible/core"
import { lookAt, poseOf, still, synthesize } from "@tangible/core/testing"
import { detectionInputContract } from "./contract.js"
import { recordSource, replaySource, VirtualClock } from "./index.js"

const registry = loadRegistry({ version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }] })
const fixture = synthesize({
  name: "contract", intrinsics: { fx: 900, fy: 900, cx: 640, cy: 360, width: 1280, height: 720, dist: [], source: "calibrated" },
  camera: { mobility: "fixed", reference: "none" }, fps: 30, durationMs: 1000,
  cameraPose: still(lookAt([0, 0, 0.5], [0, 0, 0], [0, 1, 0])), things: { a: still(poseOf([0, 0, 0])) },
}, registry)

describe("replaySource", () => {
  detectionInputContract(() => replaySource(fixture))

  it("advances the virtual clock to each frame and flushes after the end", async () => {
    const clock = new VirtualClock()
    const ticks: number[] = []
    clock.every(250, () => ticks.push(clock.now()))
    await replaySource(fixture, clock, 500).start()
    expect(ticks).toEqual([250, 500, 750, 1000, 1250, 1500])
  })

  it("recordSource round-trips what it saw", async () => {
    const rec = recordSource(replaySource(fixture), fixture.header)
    rec.input.subscribe(() => {})
    await rec.input.start()
    expect(rec.fixture().frames).toEqual(fixture.frames)
  })
})
