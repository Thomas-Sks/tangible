// Builds review sheets from the rendered videos for the critic (no code needed):
//   out/review/<format>-scenes.png  one row per scene: frames at 25/50/75%
//   out/review/<format>-cuts.png    one row per transition: -0.2 s, middle, +0.2 s
//   out/review/report.md            measured facts (durations, words/s, transitions)
// Usage: npm run render && npm run review
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { storyboard } from '../src/storyboard';
import { placeScenes } from '../src/lib/timeline';
import type { Format } from '../src/types';

const fps = storyboard.fps;
const files: Record<Format, string> = { landscape: 'out/video-16x9.mp4', vertical: 'out/video-9x16.mp4' };
fs.mkdirSync('out/review/tmp', { recursive: true });
const report: string[] = ['# Review report (measured)', ''];

const grab = (video: string, frame: number, out: string, w: number) =>
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', (frame / fps).toFixed(3), '-i', video, '-frames:v', '1', '-vf', `scale=${w}:-2`, out]);

const sheet = (rows: string[][], out: string) => {
  const rowFiles = rows.map((r, i) => {
    const f = `out/review/tmp/row-${i}.png`;
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...r.flatMap((x) => ['-i', x]), '-filter_complex', `${r.map((_, j) => `[${j}]`).join('')}hstack=${r.length}`, f]);
    return f;
  });
  if (rowFiles.length === 1) fs.copyFileSync(rowFiles[0], out);
  else execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...rowFiles.flatMap((x) => ['-i', x]), '-filter_complex', `${rowFiles.map((_, j) => `[${j}]`).join('')}vstack=${rowFiles.length}`, out]);
};

for (const format of Object.keys(files) as Format[]) {
  const video = files[format];
  if (!fs.existsSync(video)) { report.push(`- ${format}: ${video} missing, render first`); continue; }
  const newestSrc = Math.max(...fs.readdirSync('src', { recursive: true }).map((f) => fs.statSync(`src/${f}`).mtimeMs));
  if (fs.statSync(video).mtimeMs < newestSrc) throw new Error(`${video} is older than src/: render again before reviewing`);
  const { placed, total } = placeScenes(storyboard.scenes[format], fps);
  const w = format === 'landscape' ? 640 : 300;
  const sceneRows = placed.map((p, i) => [0.25, 0.5, 0.75].map((k, j) => {
    const f = `out/review/tmp/${format}-s${i}-${j}.png`;
    grab(video, p.start + Math.round(p.frames * k), f, w);
    return f;
  }));
  sheet(sceneRows, `out/review/${format}-scenes.png`);
  const cutRows = placed.slice(1).filter((p) => p.inFrames >= 0).map((p, i) => [-6, Math.round(p.inFrames / 2), p.inFrames + 6].map((d, j) => {
    const f = `out/review/tmp/${format}-c${i}-${j}.png`;
    grab(video, Math.max(0, p.start + d), f, w);
    return f;
  }));
  if (cutRows.length) sheet(cutRows, `out/review/${format}-cuts.png`);
  const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).toString());
  report.push(`## ${format}`, '', `- Rendered ${dur.toFixed(2)} s, storyboard ${(total / fps).toFixed(2)} s, target ${storyboard.targetS[format]} s`, '',
    '| # | scene | start s | length s | in | words/s |', '|---|---|---|---|---|---|');
  placed.forEach((p, i) => {
    const words = (p.spec.say ?? '').split(/\s+/).filter(Boolean).length;
    report.push(`| ${i + 1} | ${p.spec.id} | ${(p.start / fps).toFixed(2)} | ${(p.frames / fps).toFixed(2)} | ${p.spec.transition?.name ?? (i ? 'fade' : '-')} | ${(words / (p.frames / fps)).toFixed(2)} |`);
  });
  report.push('', `Scene sheet rows = scenes in order (25/50/75%). Cut sheet rows = transitions in order (before, middle, after).`, '');
}
fs.writeFileSync('out/review/report.md', report.join('\n'));
fs.rmSync('out/review/tmp', { recursive: true, force: true });
console.log(report.join('\n'));
