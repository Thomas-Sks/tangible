// Runs a command for a Kiro hook. On failure the tail of the output goes to stderr (which Kiro sends to the agent).
import { spawnSync } from "node:child_process"
const cmd = process.argv.slice(2).join(" ")
const r = spawnSync(cmd, { shell: true, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" } })
const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.replace(/\x1b\[[0-9;]*m/g, "")
if (r.status !== 0) {
  const tail = out.split("\n").filter((l) => l.trim()).slice(-40).join("\n")
  process.stderr.write(`Hook check failed: ${cmd}\n${tail}\n`)
  process.exit(1)
}
process.stdout.write(`ok: ${cmd}\n`)
