import { expect, it } from "vitest"
import type { DetectionFrame, DetectionInput } from "@tangible/core"

/**
 * Contract every DetectionInput adapter must satisfy. Call it inside a `describe` block of the adapter's tests
 * with a factory that returns a fresh adapter delivering at least two frames.
 */
export function detectionInputContract(make: () => DetectionInput | Promise<DetectionInput>): void {
  const collect = async (src: DetectionInput) => {
    const frames: DetectionFrame[] = []
    const off = src.subscribe((f) => frames.push(f))
    await src.start()
    off()
    src.stop()
    return frames
  }

  it("contract: delivers frames with non-decreasing timestamps", async () => {
    const frames = await collect(await make())
    expect(frames.length).toBeGreaterThan(1)
    for (let i = 1; i < frames.length; i++) expect(frames[i]!.t).toBeGreaterThanOrEqual(frames[i - 1]!.t)
  })

  it("contract: every frame carries intrinsics and markers with an integer id and four finite corners", async () => {
    for (const f of await collect(await make())) {
      expect(f.intrinsics.width).toBeGreaterThan(0)
      expect(f.intrinsics.fx).toBeGreaterThan(0)
      expect(["calibrated", "estimated"]).toContain(f.intrinsics.source)
      for (const m of f.markers) {
        expect(Number.isInteger(m.id)).toBe(true)
        expect(m.corners).toHaveLength(4)
        for (const c of m.corners) expect(c.every(Number.isFinite)).toBe(true)
      }
    }
  })

  it("contract: frames carry no pose (pose is computed by the core)", async () => {
    for (const f of await collect(await make())) for (const m of f.markers) expect(Object.keys(m).sort()).toEqual(expect.arrayContaining(["corners", "id"]))
    for (const f of await collect(await make())) for (const m of f.markers) expect("pose" in m || "rvec" in m).toBe(false)
  })

  it("contract: unsubscribe stops delivery", async () => {
    const src = await make()
    let n = 0
    const off = src.subscribe(() => { n++; if (n === 1) off() })
    await src.start()
    src.stop()
    expect(n).toBe(1)
  })
}
