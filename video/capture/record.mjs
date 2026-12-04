// Scene 10 `contains-devtools`: the devtools live page replaying the ghost-chess fixture, no camera.
// Run from video/: node capture/record.mjs [baseUrl]   (devtools dev server must be running)
import { startRecording } from './recorder.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const base = process.argv[2] ?? process.env.DEVTOOLS_URL ?? 'http://localhost:5173/';
const registry = JSON.stringify(JSON.parse(fs.readFileSync(path.join(here, 'chess-registry.json'), 'utf8')));
const fixture = path.resolve(here, '../../fixtures/data/ghost-chess.jsonl');

// The devtools page replays a fixture synchronously (VirtualClock, no pacing), so the viewer would
// only see the final frame. For the recording only, the served replay module is paced to real time:
// each frame waits until its fixture time; the end-of-fixture flush (it fires trailing `disappear`
// events for p1/p2 at 9.60s) is held FLUSH_HOLD_MS so it falls after the 'end' mark. Repo untouched.
const FLUSH_HOLD_MS = 3000;
async function paceReplay(page) {
  await page.route('**/packages/source-replay/src/index.ts*', async (route) => {
    const res = await route.fetch();
    let js = await res.text();
    const patched = js
      .replace('let last = 0;', 'let last = 0; const __t0 = performance.now();')
      .replace('clock?.advanceTo(f.t);',
        '{ const w = __t0 + f.t - performance.now(); if (w > 0) await new Promise((r) => setTimeout(r, w)); }\n\t\t\t\tclock?.advanceTo(f.t);')
      .replace('clock?.advanceTo(last + flushMs);',
        `await new Promise((r) => setTimeout(r, ${FLUSH_HOLD_MS})); clock?.advanceTo(last + flushMs);`);
    if ((patched.match(/__t0|setTimeout/g) ?? []).length < 4) throw new Error('replay module changed: pacing patch did not apply');
    await route.fulfill({ response: res, body: patched });
  });
}

const rec = await startRecording({
  url: `${base}?registry=${encodeURIComponent(registry)}`,
  out: path.join(here, '../public/capture'),
  setup: paceReplay,
});
const { page } = rec;

// Fires `mark` once the page's event list contains a matching event.
const whenEvent = (name, object) => page.waitForFunction(
  ([n, o]) => window.__tangible.events.some((e) => e.name === n && e.object === o),
  [name, object], { polling: 16, timeout: 20000 });

rec.mark('start');
await rec.wait(1200);
await rec.click('#validate', { after: 1200 });          // green "Valid: 3 objects…" line

const [chooser] = await Promise.all([
  page.waitForEvent('filechooser'),
  rec.click('label.file', { zoom: true, hold: 1.0, after: 0 }),
]);
await chooser.setFiles(fixture);
await page.evaluate(() => document.activeElement?.blur());   // drop the yellow focus ring on the label
await page.waitForFunction(() => document.getElementById('status').textContent.startsWith('Replaying'), null, { polling: 16 });
rec.mark('loaded');
await rec.moveTo('.stats');                              // park the cursor off the overlay

await whenEvent('leaveZone', 'p1'); rec.mark('move');
await whenEvent('liftedFrom', 'p2'); rec.mark('lift');
await whenEvent('disappear', 'p3'); rec.mark('leave');
// Hold on the final board (p2 on s4, p3 gone) until ~10.7 s after 'loaded', before the flush.
await rec.wait(3200);
rec.mark('end');
await rec.wait(800);
console.log(await rec.stop());
