// Scene timing on the final timeline. Transitions overlap the two scenes they
// join, so they shorten the total. Pure functions of the storyboard.
import type { Capture, SceneSpec } from '../types';
import { transitionFrames } from '../kit/transitions';

export function captureTime(capture: Capture, at: number | string): number {
  if (typeof at === 'number') return at;
  const mark = capture.events.find((e) => e.type === 'mark' && e.name === at);
  if (!mark) throw new Error(`Unknown mark "${at}" in ${capture.video}`);
  return mark.t;
}

export function sceneDurationS(s: SceneSpec): number {
  if (s.capture) {
    const c = s.capture;
    return (captureTime(c.data, c.to) - captureTime(c.data, c.from)) / (c.rate ?? 1);
  }
  if (s.durationS === undefined) throw new Error(`Scene "${s.id}" needs durationS or capture`);
  return s.durationS;
}

export interface Placed { spec: SceneSpec; start: number; frames: number; inFrames: number }

export function placeScenes(specs: SceneSpec[], fps: number): { placed: Placed[]; total: number } {
  let start = 0;
  const placed: Placed[] = [];
  specs.forEach((spec, i) => {
    const frames = Math.round(sceneDurationS(spec) * fps);
    const inFrames = i === 0 ? 0 : transitionFrames(spec.transition);
    start -= inFrames;
    placed.push({ spec, start, frames, inFrames });
    start += frames;
  });
  return { placed, total: Math.max(1, start) };
}
