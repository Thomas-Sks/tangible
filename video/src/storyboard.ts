// Runtime storyboard: plain data only (no React), so scripts can compute
// timings. Derived from plan/storyboard.json by the storyboarder.
// Product scenes: import the capture log and reference marks, e.g.
//   import screen from '../public/capture/screen.events.json';
//   const capture = (from: string, to: string, rate = 1) => ({ dir: 'capture', data: screen as Capture, from, to, rate });
//   { id: 'article', capture: capture('article', 'fixed'), transition: { name: 'zoom-through' }, say: '…' }
import type { Storyboard } from './types';

export const storyboard: Storyboard = {
  fps: 30,
  targetS: { landscape: 14, vertical: 10 },
  facecam: { reserve: false },
  captions: 'script',
  sound: { transitions: true, clicks: true, volume: 0.35 },
  scenes: {
    landscape: [
      { id: 'intro', durationS: 4.5, say: 'One product. One clear promise.' },
      { id: 'proof', durationS: 5, transition: { name: 'zoom-through' }, say: 'And the numbers to back it.' },
      { id: 'outro', durationS: 5, transition: { name: 'mask-wipe' }, say: 'Try it today.' },
    ],
    vertical: [
      { id: 'proof', durationS: 5, say: 'The numbers first.' },
      { id: 'outro', durationS: 5.5, transition: { name: 'push' }, say: 'Try it today.' },
    ],
  },
};
