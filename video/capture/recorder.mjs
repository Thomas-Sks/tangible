// Records a scripted browser session as a sharp, constant-frame-rate MP4 plus an
// event log (cursor moves, clicks, marks) used by the video for zooms and cursor.
//
//   const rec = await startRecording({ url: 'http://localhost:5173', out: 'public/capture' });
//   await rec.click('text=Open', { zoom: true });
//   await rec.mark('facts');
//   await rec.stop();               // -> public/capture/screen.mp4 + events.json
//
// The page is rendered at `scale`x (default 2) so zooms up to 2x stay sharp.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export async function startRecording({
  url,
  out = 'public/capture',
  name = 'screen',
  width = 1920,
  height = 1080,
  scale = 2,
  fps = 30,
  setup, // async (page, context) => {}: routes, fake data, auth, before navigation
  headless = true,
  chromeChannel = 'chrome', // set to undefined to use Playwright's bundled Chromium
} = {}) {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    headless,
    channel: chromeChannel,
    args: [`--force-device-scale-factor=${scale}`, '--hide-scrollbars'],
  });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
  const page = await context.newPage();
  if (setup) await setup(page, context);
  if (url) await page.goto(url, { waitUntil: 'networkidle' });

  const frameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-'));
  const frames = []; // { file, ms }
  const events = [];
  let cursor = { x: width / 2, y: height / 2 };
  let t0 = null;
  const now = () => (t0 === null ? 0 : (Date.now() - t0) / 1000);
  const log = (e) => events.push({ t: +now().toFixed(3), ...e });

  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', async (f) => {
    const ms = f.metadata.timestamp * 1000;
    if (t0 === null) t0 = ms;
    const file = path.join(frameDir, `${String(frames.length).padStart(6, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ file, ms });
    await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', {
    format: 'jpeg', quality: 92, maxWidth: width * scale, maxHeight: height * scale,
  });
  while (t0 === null) await sleep(20);
  log({ type: 'move', x: cursor.x / width, y: cursor.y / height });

  /** Moves the visible cursor smoothly (real hover effects happen on the way). */
  async function moveTo(x, y, { durationMs = 650 } = {}) {
    const from = { ...cursor };
    const steps = Math.max(8, Math.round(durationMs / 16));
    for (let i = 1; i <= steps; i++) {
      const k = easeInOut(i / steps);
      cursor = { x: from.x + (x - from.x) * k, y: from.y + (y - from.y) * k };
      await page.mouse.move(cursor.x, cursor.y);
      log({ type: 'move', x: cursor.x / width, y: cursor.y / height });
      await sleep(durationMs / steps);
    }
  }

  async function center(target) {
    const loc = typeof target === 'string' ? page.locator(target).first() : target;
    await loc.scrollIntoViewIfNeeded();
    const box = await loc.boundingBox();
    if (!box) throw new Error(`Not visible: ${target}`);
    return { loc, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  return {
    page,
    context,
    /** Waits, letting the screen settle (keeps the recording natural). */
    wait: (ms) => sleep(ms),
    /** Logs a named point in time; storyboard scenes can start or end at a mark. */
    mark: (name) => log({ type: 'mark', name }),
    moveTo: async (target, opts) => { const c = await center(target); await moveTo(c.x, c.y, opts); },
    /**
     * Moves to the element, clicks it and logs the click.
     * zoom: true marks the click as worth a zoom in the video.
     * hold: seconds to keep the zoom after the click (default: video setting).
     * nav: true when the click changes page or tab (the camera zooms out right after).
     */
    async click(target, { zoom = false, hold, nav = false, label, after = 700 } = {}) {
      const c = await center(target);
      await moveTo(c.x, c.y);
      await sleep(120);
      log({ type: 'click', x: c.x / width, y: c.y / height, zoom, ...(nav ? { nav } : {}), ...(hold ? { hold } : {}), ...(label ? { label } : {}) });
      await page.mouse.click(c.x, c.y);
      await sleep(after);
    },
    /** Clicks the field, then types at a readable but brisk pace. */
    async type(target, text, { zoom = false, delayMs = 45, after = 500 } = {}) {
      await this.click(target, { zoom, after: 150 });
      await page.keyboard.type(text, { delay: delayMs });
      await sleep(after);
    },
    /** Smooth scroll by `dy` CSS pixels. */
    async scroll(dy, { durationMs = 900 } = {}) {
      const steps = Math.round(durationMs / 16);
      for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, dy / steps); await sleep(16); }
      await sleep(300);
    },
    /** Stops, writes <name>.mp4 (H.264, CFR) and events.json; returns their paths. */
    async stop() {
      await sleep(400);
      const endMs = Date.now();
      await cdp.send('Page.stopScreencast');
      await browser.close();
      // Frames arrive only when the screen changes: hold each one until the next.
      const list = frames.map((f, i) => {
        const next = i + 1 < frames.length ? frames[i + 1].ms : endMs;
        return `file '${f.file}'\nduration ${Math.max(0.001, (next - f.ms) / 1000).toFixed(4)}`;
      });
      list.push(`file '${frames.at(-1).file}'`);
      const listFile = path.join(frameDir, 'list.txt');
      fs.writeFileSync(listFile, list.join('\n'));
      const video = path.join(out, `${name}.mp4`);
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile,
        '-vf', `fps=${fps},scale=${width * scale}:${height * scale}:flags=lanczos,format=yuv420p`,
        '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-g', String(fps), '-movflags', '+faststart', video,
      ]);
      const duration = (endMs - t0) / 1000;
      const meta = { video: `${name}.mp4`, width, height, scale, fps, duration: +duration.toFixed(3), events };
      const eventsFile = path.join(out, `${name}.events.json`);
      fs.writeFileSync(eventsFile, JSON.stringify(meta, null, 1));
      fs.rmSync(frameDir, { recursive: true, force: true });
      return { video, events: eventsFile, duration };
    },
  };
}
