import { describe, expect, it } from "vitest"
import { createTangible, loadRegistry } from "@tangible/core"
import { sceneFromJson, synthesize } from "@tangible/core/testing"
import { replaySource, VirtualClock } from "@tangible/source-replay"
import { dataSchema } from "./data.js"
import { wireHandlers } from "./handlers.js"
import registryJson from "./registry.json"
import sceneJson from "./scene.json"

describe("talking-objects (replay, no camera)", () => {
  it("reacts to the starter scene", async () => {
    const registry = loadRegistry(registryJson, { dataSchema })
    const fixture = synthesize(sceneFromJson(sceneJson), registry)
    const clock = new VirtualClock()
    const t = await createTangible({ registry, camera: fixture.header.camera, source: replaySource(fixture, clock), clock, autoStart: false })
    const shown: string[] = []
    wireHandlers(t, { show: (s) => shown.push(s) })
    await t.start()
    expect(shown).toContain("Item 1 appeared")
    expect(shown).toContain("Item 1 is near Item 2")
    expect(shown.filter((s) => s.startsWith("Not sure"))).toEqual([])
  })
})
