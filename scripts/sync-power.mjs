// Copies the generic steering files into the Power so it stays in sync. `--check` fails if they differ.
import { readFileSync, writeFileSync, existsSync } from "node:fs"
const files = ["architecture.md", "events.md", "camera.md", "pitfalls.md", "app-building.md", "api.md"]
const check = process.argv.includes("--check")
let stale = []
for (const f of files) {
  const src = readFileSync(`.kiro/steering/${f}`, "utf8").replace(/^---\n[\s\S]*?\n---\n/, "")
  const dst = `power/dev.kiro/steering/${f}`
  if (check) { if (!existsSync(dst) || readFileSync(dst, "utf8") !== src) stale.push(dst) }
  else writeFileSync(dst, src)
}
if (stale.length) { console.error(`Power steering out of date: ${stale.join(", ")}. Run: pnpm power:sync`); process.exit(1) }
console.log(check ? "power steering: ok" : "power steering synced")
