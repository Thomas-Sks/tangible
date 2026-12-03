// Replays a session recorded in the game (R key) through the core and the game logic, and prints what happened.
// Usage: pnpm game:replay <recording.jsonl> [phase]   (phase: title | select | fight, default select)
import { readFileSync } from "node:fs"
import { createTangible, EVENT_NAMES, loadRegistry, type TangibleEvent } from "@tangible/core"
import { parseJsonl } from "@tangible/core/testing"
import { replaySource, VirtualClock } from "@tangible/source-replay"
import { cardDataSchema, cardRegistry, coreThresholds } from "./src/cards.js"
import { initialState } from "./src/game.js"
import { playFixture } from "./src/testing.js"

const [file, phase = "select"] = process.argv.slice(2)
if (!file) { console.error("usage: pnpm game:replay <recording.jsonl> [title|select|fight]"); process.exit(2) }
const fixture = parseJsonl(readFileSync(file, "utf8"))
const frames = fixture.frames
const seen = (id: number) => frames.filter((f) => f.markers.some((m) => m.id === id)).length
const gaps = (ids: number[]) => {
  let longest = 0, cur = 0
  for (const f of frames) { if (f.markers.some((m) => ids.includes(m.id))) cur = 0; else longest = Math.max(longest, ++cur) }
  return longest
}
const dur = (frames.at(-1)?.t ?? 0) / 1000
console.log(`${fixture.header.name}: ${frames.length} frames over ${dur.toFixed(1)} s (${(frames.length / Math.max(dur, 0.001)).toFixed(1)} fps), ${fixture.header.intrinsics.width}x${fixture.header.intrinsics.height}, intrinsics ${fixture.header.intrinsics.source}`)
for (const [p, ids] of [[1, [1, 2]], [2, [3, 4]]] as const) {
  console.log(`  card ${p}: front seen in ${seen(ids[0])} frames, back in ${seen(ids[1])}, longest gap ${gaps([...ids])} frames`)
}

console.log("\nCore events:")
const registry = loadRegistry(cardRegistry, { dataSchema: cardDataSchema })
const clock = new VirtualClock()
const t = await createTangible({ registry, camera: fixture.header.camera, thresholds: coreThresholds, source: replaySource(fixture, clock, 0), clock, autoStart: false })
for (const n of EVENT_NAMES) t.on(n, (e) => {
  const ev = e as TangibleEvent
  const { name, t: time, confidence, ...rest } = ev
  console.log(`  ${(time / 1000).toFixed(2).padStart(6)}s ${name.padEnd(12)} ${Math.round(confidence * 100)}% ${JSON.stringify(rest).slice(0, 110)}`)
})
await t.start()

console.log(`\nGame effects (starting in phase "${phase}"):`)
const r = await playFixture(fixture, initialState({ phase: phase as "title" | "select" | "fight" }))
for (const e of r.effects) if (e.type !== "pip") console.log(`  ${(e.t / 1000).toFixed(2).padStart(6)}s ${JSON.stringify(e)}`)
console.log(`\nFinal: phase ${r.state.phase}, ${r.state.players.map((p, i) => `P${i + 1} monster ${p.monster} hp ${p.hp} pips ${p.pips} locked ${p.locked}`).join(" · ")}`)
