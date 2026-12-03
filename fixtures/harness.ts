import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { expect, it } from "vitest"
import { createTangible, createRegistry, loadRegistry, EVENT_NAMES, type TangibleEvent } from "@tangible/core"
import { checkAll, parseJsonl, runFixture, synthesize, toJsonl } from "@tangible/core/testing"
import { replaySource, VirtualClock } from "@tangible/source-replay"
import type { SceneCase } from "./scenes/common.js"

const dir = join(dirname(fileURLToPath(import.meta.url)), "data")

/** One replay test per scene: file is up to date, the JSONL replays, the full API path gives the same events, expectations hold. */
export function defineReplayTests(cases: readonly SceneCase[]): void {
  for (const c of cases) {
    const name = c.scene.name
    const file = join(dir, `${name}.jsonl`)
    const registry = loadRegistry(c.registry)
    const fixture = synthesize(c.scene, registry)
    const text = toJsonl(fixture)

    it(`${name}: fixture file is up to date`, () => {
      if (process.env.UPDATE_FIXTURES === "1") { mkdirSync(dir, { recursive: true }); writeFileSync(file, text) }
      expect(existsSync(file), `${file} missing. Run: pnpm fixtures:update`).toBe(true)
      expect(readFileSync(file, "utf8") === text, "fixture differs from its scene. Run: pnpm fixtures:update").toBe(true)
    })

    it(`${name}: expectations hold when replaying the file`, () => {
      const replayed = parseJsonl(readFileSync(file, "utf8"))
      const run = runFixture(replayed, registry, { flushMs: 0, ...(c.thresholds ? { thresholds: c.thresholds } : {}) })
      const events = run.events.filter((e) => e.t <= c.scene.durationMs) // ignore the end-of-session flush
      const problem = checkAll(events, c.expect, c.forbid ?? []) ?? c.check?.(events, run.final, run.absoluteEnabledAt) ?? null
      expect(problem, `${problem}\nAll events:\n${run.events.map((e) => `${e.t} ${e.name} ${JSON.stringify(e)}`).join("\n")}`).toBeNull()
    })

    it(`${name}: expectations still hold with real-world losses (hand covering turns, motion blur)`, () => {
      // Synthesized on the fly (no fixture file): same scene, plus the detection losses a real table produces.
      const real = synthesize({ ...c.scene, realism: {} }, registry)
      const run = runFixture(real, registry, { flushMs: 0, ...(c.thresholds ? { thresholds: c.thresholds } : {}) })
      const events = run.events.filter((e) => e.t <= c.scene.durationMs)
      const forbid = (c.forbid ?? []).filter((f) => !c.realismAllows?.includes(f.name))
      const problem = checkAll(events, c.expect, forbid) ?? c.check?.(events, run.final, run.absoluteEnabledAt) ?? null
      expect(problem, `${problem}\nAll events:\n${events.map((e) => `${e.t} ${e.name} ${JSON.stringify(e)}`).join("\n")}`).toBeNull()
    })

    it(`${name}: public API replay gives the same events as the direct run`, async () => {
      const replayed = parseJsonl(readFileSync(file, "utf8"))
      const direct = runFixture(replayed, registry, { flushMs: 1000, ...(c.thresholds ? { thresholds: c.thresholds } : {}) }).events
      const clock = new VirtualClock()
      const t = await createTangible({
        registry: createRegistryOrThrow(c.registry), camera: replayed.header.camera, source: replaySource(replayed, clock, 1000), clock, autoStart: false,
        ...(c.thresholds ? { thresholds: c.thresholds } : {}), ...(c.rules ? { rules: c.rules } : {}),
      })
      const viaApi: TangibleEvent[] = []
      for (const n of EVENT_NAMES) t.on(n, (e) => viaApi.push(e as TangibleEvent))
      const ruleEvents: { name: string; t: number }[] = []
      for (const x of c.ruleExpect ?? []) t.onRule(x.name, (e) => ruleEvents.push({ name: e.name, t: e.t }))
      await t.start()
      expect(JSON.stringify(viaApi)).toBe(JSON.stringify(direct))
      for (const x of c.ruleExpect ?? []) {
        const hit = ruleEvents.find((e) => e.name === x.name && e.t >= (x.fromMs ?? 0) && e.t <= (x.toMs ?? Infinity))
        expect(hit, `rule event ${x.name} expected in [${x.fromMs ?? 0}, ${x.toMs ?? "end"}] ms`).toBeDefined()
      }
    })
  }
}

function createRegistryOrThrow(raw: unknown) {
  const r = createRegistry(raw)
  if (!r.ok) throw new Error(JSON.stringify(r.errors))
  return r.registry
}
