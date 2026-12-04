// Validates the storyboard and prints scene timings (start frame, 25/50/75%).
// Usage: npm run check   (exit 1 on errors)
import fs from 'node:fs';
import path from 'node:path';
import { storyboard } from '../src/storyboard';
import { placeScenes } from '../src/lib/timeline';
import type { Format } from '../src/types';

const errors: string[] = [];
const warns: string[] = [];
const fps = storyboard.fps;
let plan: { scenes?: Record<string, { id: string; concept?: string }[]> } = {};
try { plan = JSON.parse(fs.readFileSync('plan/storyboard.json', 'utf8')); } catch { /* optional */ }

for (const format of Object.keys(storyboard.scenes) as Format[]) {
  const specs = storyboard.scenes[format];
  if (!specs.length) continue;
  const { placed, total } = placeScenes(specs, fps);
  const totalS = total / fps;
  const target = storyboard.targetS[format];
  console.log(`\n${format}: ${totalS.toFixed(2)} s (target ${target} s), ${specs.length} scenes`);
  console.log('id'.padEnd(18), 'start', 'frames', 'in', ' 25%  50%  75%', ' w/s');
  for (const p of placed) {
    const words = (p.spec.say ?? '').split(/\s+/).filter(Boolean).length;
    const wps = words / (p.frames / fps);
    const q = [0.25, 0.5, 0.75].map((k) => String(p.start + Math.round(p.frames * k)).padStart(4)).join(' ');
    console.log(p.spec.id.padEnd(18), String(p.start).padStart(5), String(p.frames).padStart(6), String(p.inFrames).padStart(3), q, wps.toFixed(2).padStart(5));
    if (wps > 2.6) errors.push(`${format}/${p.spec.id}: ${wps.toFixed(2)} words/s (max 2.3, hard limit 2.6)`);
    else if (wps > 2.3) warns.push(`${format}/${p.spec.id}: ${wps.toFixed(2)} words/s (aim ≤ 2.3)`);
    if (p.frames < fps * 1.2) warns.push(`${format}/${p.spec.id}: shorter than 1.2 s`);
    if (!fs.existsSync(path.join('src/scenes', `${p.spec.id}.tsx`))) warns.push(`${format}/${p.spec.id}: src/scenes/${p.spec.id}.tsx not built yet`);
  }
  if (Math.abs(totalS - target) > 1) errors.push(`${format}: ${totalS.toFixed(2)} s vs target ${target} s (± 1 s)`);
  specs.slice(1).forEach((s) => { if (!s.transition) errors.push(`${format}/${s.id}: no transition (pick one from the catalog)`); });
  const names = specs.slice(1).map((s) => s.transition?.name ?? 'fade');
  names.forEach((n, i) => { if (i > 0 && n === names[i - 1] && n !== 'cut') errors.push(`${format}: transition "${n}" twice in a row (into ${specs[i + 1].id})`); });
  if (specs.length >= 5 && new Set(names).size < 3) errors.push(`${format}: fewer than 3 different transitions`);
  if (names.filter((n) => n === 'light-leak').length > 1) errors.push(`${format}: light-leak used more than once`);
  const concepts = (plan.scenes?.[format] ?? []).map((s) => s.concept);
  concepts.forEach((c, i) => { if (c && i > 0 && c === concepts[i - 1]) errors.push(`${format}: concept "${c}" twice in a row (plan/storyboard.json)`); });
}

for (const w of warns) console.log(`warn  ${w}`);
for (const e of errors) console.log(`ERROR ${e}`);
if (errors.length) process.exit(1);
console.log('\ncheck passed');
