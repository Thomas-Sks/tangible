// Validates every registry JSON in apps/ and packages/ (used by the registry hook). Agent-readable output.
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { createRegistry } from "@tangible/core"

function* find(dir: string): Generator<string> {
  for (const n of readdirSync(dir)) {
    if (n === "node_modules" || n === "dist" || n.startsWith(".")) continue
    const p = join(dir, n)
    if (statSync(p).isDirectory()) yield* find(p)
    else if (/registry.*\.json$/.test(n)) yield p
  }
}
let bad = 0
for (const root of ["apps", "packages"]) {
  try { statSync(root) } catch { continue }
  for (const file of find(root)) {
    let raw: unknown
    try { raw = JSON.parse(readFileSync(file, "utf8")) } catch (e) { console.error(`${file}: invalid JSON: ${(e as Error).message}`); bad++; continue }
    const r = createRegistry(raw)
    if (r.ok) console.log(`${file}: ok`)
    else { bad++; for (const e of r.errors) console.error(`${file}: ${e.path}: expected ${e.expected}, received ${e.received}. ${e.hint}`) }
  }
}
process.exit(bad ? 1 : 0)
