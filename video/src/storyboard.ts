// Runtime storyboard: plain data only (no React), so scripts can compute
// timings. Derived from plan/storyboard.json by the storyboarder.
//
// Timing rule (spec.md, TRANSITIONS / Timeline): each scene's sequence is
// `net + incoming transition frames`, so the timeline totals 175 s = 5250 frames.
// Demo slots (talking-demo, monster-demo) are `incoming + 1350 + outgoing`
// transition frames: the footage (1350 frames, rate 1, never trimmed) starts at
// frame `inFrames` of the scene and ends `outFrames` before the scene ends, so no
// transition ever covers it (hold the last footage frame during the outgoing
// transition). The scene right after a demo (monster-intro, close) is therefore
// `net` only: its incoming overlap sits on the demo's held tail.
//   talking-demo: 14 in (zoom-through) + 1350 footage + 12 out (whip-pan) = 1376
//   monster-demo: 16 in (push)         + 1350 footage + 18 out (iris)     = 1384
//
// contains-devtools: capture not recorded yet. When public/capture/screen.events.json
// exists, replace its durationS with a capture range of the same length
// (10.97 s = 329 frames, starting at mark 'replay-open'):
//   import screen from '../public/capture/screen.events.json';
//   import type { Capture } from './types';
//   const capture = (from: string | number, to: string | number, rate = 1) =>
//     ({ dir: 'capture', data: screen as Capture, from, to, rate });
//   capture: capture('replay-open', <t of replay-open> + 10.97),
import type { Capture, Storyboard } from './types';
import screen from '../public/capture/screen.events.json';

const FPS = 30;
/** Duration in seconds from an exact frame count. */
const f = (frames: number) => frames / FPS;

export const storyboard: Storyboard = {
  fps: FPS,
  targetS: { landscape: 175, vertical: 0 },
  facecam: { reserve: true },
  captions: 'none',
  sound: { transitions: true, clicks: true, volume: 0.35 },
  scenes: {
    landscape: [
      {
        id: 'hook-marker',
        durationS: f(90),
        say: 'A camera says: marker seven detected.',
      },
      {
        id: 'hook-event',
        durationS: f(120 + 18),
        transition: { name: 'flip' },
        say: 'Your app needs: the object was picked up.',
      },
      {
        id: 'hook-pains',
        durationS: f(180 + 16),
        transition: { name: 'push' },
        say: 'Every project redoes pose maths, assumes a table, needs a camera to test.',
      },
      {
        id: 'reveal',
        durationS: f(150 + 22),
        transition: { name: 'light-leak' },
        say: 'This is Tangible: a skeleton that fixes it once.',
        sfx: [{ atS: 2.2, kind: 'ding' }],
      },
      {
        id: 'why-camera',
        durationS: f(75),
        transition: { name: 'cut' },
        say: 'Any camera position, high-level events.',
        sfx: [
          { atS: 0.2, kind: 'switch' },
          { atS: 0.45, kind: 'switch' },
          { atS: 0.7, kind: 'switch' },
          { atS: 0.95, kind: 'switch' },
          { atS: 1.2, kind: 'switch' },
          { atS: 1.45, kind: 'switch' },
        ],
      },
      {
        id: 'why-replay',
        durationS: f(90 + 12),
        transition: { name: 'whip-pan' },
        say: 'Deterministic replay, no camera needed.',
      },
      {
        id: 'why-config',
        durationS: f(105 + 12),
        transition: { name: 'push-cut' },
        say: 'An app: one config, a few handlers.',
      },
      {
        id: 'why-cost',
        durationS: f(90 + 16),
        transition: { name: 'push' },
        say: 'Cost: a browser and printed paper.',
      },
      {
        id: 'contains-stack',
        durationS: f(405 + 14),
        transition: { name: 'mask-wipe' },
        say:
          'A pure TypeScript core. Its only dependency: zod. ' +
          'Optional bricks: OpenCV.js worker, Three.js anchors, device motion. ' +
          'An MCP server with seven tools. ' +
          'For Kiro: steering, specs, hooks and a Power.',
      },
      {
        id: 'contains-devtools',
        // 329 frames of capture ending at mark 'end' (replay starts at mark 'loaded' = 4.62 s).
        capture: { dir: 'capture', data: screen as Capture, from: 15.31 - 329 / 30, to: 'end', rate: 1 },
        transition: { name: 'zoom-through' },
        say:
          'The devtools replay a chess fixture, no camera. One piece changes square, ' +
          'one is lifted and placed, one leaves the board.',
      },
      {
        id: 'ghosts-rail',
        durationS: f(315 + 18),
        transition: { name: 'iris' },
        say:
          'Seven ghost use cases run as replay tests on one core: chess, inventory, ' +
          'escape game, museum, chemistry cubes, dial, volume knob.',
      },
      {
        id: 'ghost-blind',
        durationS: f(195 + 12),
        transition: { name: 'push-cut' },
        say: 'A separate agent wrote the volume knob blind. It passed, no change.',
        sfx: [{ atS: 4.0, kind: 'ding' }],
      },
      {
        id: 'talking-intro',
        durationS: f(90 + 14),
        transition: { name: 'mask-wipe' },
        say: 'Built on it: Talking Objects.',
      },
      {
        // public/demo-talking.mp4 plays at scene frames 14–1364 (1350 frames, rate 1).
        id: 'talking-demo',
        durationS: f(14 + 1350 + 12),
        transition: { name: 'zoom-through' },
        say: '',
      },
      {
        id: 'monster-intro',
        durationS: f(90),
        transition: { name: 'whip-pan' },
        say: 'Second app: Monster Mash.',
      },
      {
        // public/demo-monster.mp4 plays at scene frames 16–1366 (1350 frames, rate 1).
        id: 'monster-demo',
        durationS: f(16 + 1350 + 18),
        transition: { name: 'push' },
        say: '',
      },
      {
        id: 'close',
        durationS: f(240),
        transition: { name: 'iris' },
        say: 'Tangible. Paper markers in, high-level events out. Fork the skeleton from the repo below.',
      },
    ],
    vertical: [],
  },
};
