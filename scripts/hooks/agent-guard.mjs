// Kiro PreToolUse guard. Reads the hook event (JSON) on stdin.
//   node scripts/hooks/agent-guard.mjs commit  -> before an agent shell command containing `git commit`: run `pnpm -s check`
//   node scripts/hooks/agent-guard.mjs ghost   -> before an agent file write: refuse to change an EXISTING ghost use-case file
//                                                (adding a new ghost case is allowed; bending an existing one is not)
// Exit 2 blocks the tool call (stderr is the reason shown to the agent); exit 0 lets it run.
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { ghostPaths } from "./ghost.mjs"

const mode = process.argv[2]
let raw = ""
for await (const chunk of process.stdin) raw += chunk
let event = {}
try { event = JSON.parse(raw || "{}") } catch { /* not JSON: inspect the raw text */ }
// The tool arguments are somewhere in the event; collect strings without depending on its exact shape.
// `paths`: only values of path-like keys, so editing a doc that merely mentions a ghost file is not blocked.
const strings = [], paths = []
const walk = (v, key = "") => {
  if (typeof v === "string") { strings.push(v); if (/path|file|target|uri/i.test(key)) paths.push(v) }
  else if (Array.isArray(v)) v.forEach((x) => walk(x, key))
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k)
}
walk(event)
if (!strings.length) strings.push(raw)

if (mode === "commit") {
  if (!strings.some((s) => /\bgit\b[^\n]*\bcommit\b/.test(s))) process.exit(0)
  const r = spawnSync("pnpm", ["-s", "check"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
  if (r.status === 0) process.exit(0)
  const tail = `${r.stdout}\n${r.stderr}`.trim().split("\n").slice(-25).join("\n")
  process.stderr.write(`Commit blocked: \`pnpm check\` fails. Fix it first (never weaken a lint or a ghost test).\n${tail}\n`)
  process.exit(2)
}

if (mode === "ghost") {
  const hits = ghostPaths(paths).filter((p) => existsSync(p))
  if (!hits.length) process.exit(0)
  process.stderr.write(`Blocked: ${hits.join(", ")} is an existing ghost use-case file. Ghost tests prove the core is generic: ` +
    "if one fails, fix the core, not the test. Adding a new ghost case is allowed; a human maintainer can still edit an existing one directly.\n")
  process.exit(2)
}

process.stderr.write(`agent-guard: unknown mode ${mode}\n`)
process.exit(0)
