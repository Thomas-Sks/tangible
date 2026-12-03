// Core purity checks that dependency-cruiser cannot express.
//   node scripts/lint-core.mjs vocab   -> application vocabulary deny-list (AO1)
//   node scripts/lint-core.mjs purity  -> no DOM, no wall clock, no randomness (NFR6)
// Purity applies to shipped core code. *.test.ts files are exempt on purpose: the performance budget test
// measures wall time; tests never feed time into the engine (they use frame timestamps or VirtualClock).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const mode = process.argv[2];
const root = "packages/core/src";

const VOCAB = [
  "medicine", "medication", "drug", "pill", "card", "creature", "table",
  "voice", "speech", "game", "player", "chess", "shelf", "museum", "glasses",
];
const PURITY = [
  [/\bDate\.now\b/, "Date.now (use Clock)"],
  [/\bnew Date\b/, "new Date (use Clock)"],
  [/\bMath\.random\b/, "Math.random (use the seeded PRNG)"],
  [/\bperformance\.now\b/, "performance.now (use Clock)"],
  [/\b(window|document|navigator|localStorage|requestAnimationFrame|setTimeout|setInterval)\b/, "browser/timer global"],
];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(ts|json|md)$/.test(name)) yield p;
  }
}

const vocab = new RegExp(`\\b(${VOCAB.join("|")})s?\\b`, "i");
let failures = 0;
for (const file of walk(root)) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (mode === "vocab" && vocab.test(line)) {
      console.error(`${file}:${i + 1}: application vocabulary: ${line.trim()}`);
      failures++;
    }
    if (mode === "purity" && file.endsWith(".ts") && !file.endsWith(".test.ts")) {
      for (const [re, why] of PURITY) {
        if (re.test(line)) { console.error(`${file}:${i + 1}: ${why}`); failures++; }
      }
    }
  });
}
if (mode !== "vocab" && mode !== "purity") { console.error("usage: lint-core.mjs vocab|purity"); process.exit(2); }
if (failures) process.exit(1);
console.log(`core ${mode}: ok`);
