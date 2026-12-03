#!/usr/bin/env -S node --experimental-strip-types
// Usage: tangible-replay <fixture.jsonl> <registry.json> [--json]
// Replays a fixture through the core without a camera and prints the events.
import { readFileSync } from "node:fs"
import { createRegistry, createTangible, EVENT_NAMES, type TangibleEvent } from "@tangible/core"
import { replaySource, VirtualClock } from "./index.js"
import { readFixture } from "./node.js"

const [fixturePath, registryPath, flag] = process.argv.slice(2)
if (!fixturePath || !registryPath) {
  console.error("usage: tangible-replay <fixture.jsonl> <registry.json> [--json]")
  process.exit(2)
}
const reg = createRegistry(JSON.parse(readFileSync(registryPath, "utf8")))
if (!reg.ok) {
  console.error(JSON.stringify(reg.errors, null, 2))
  process.exit(1)
}
const fixture = readFixture(fixturePath)
const clock = new VirtualClock()
const t = await createTangible({ registry: reg.registry, camera: fixture.header.camera, source: replaySource(fixture, clock), clock, autoStart: false })
const events: TangibleEvent[] = []
for (const name of EVENT_NAMES) t.on(name, (e) => events.push(e as TangibleEvent))
await t.start()
if (flag === "--json") console.log(JSON.stringify(events))
else for (const e of events) console.log(`${String(e.t).padStart(6)} ms  ${e.name.padEnd(12)} conf=${e.confidence}  ${JSON.stringify({ ...e, name: undefined, t: undefined, confidence: undefined })}`)
