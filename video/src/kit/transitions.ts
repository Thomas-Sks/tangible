// Transition catalog. Pick by intent (references/motion.md), vary at every cut,
// never the same twice in a row. All are CSS-based: they render anywhere.
import type { TransitionPresentation } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { slide } from '@remotion/transitions/slide';
import { wipe } from '@remotion/transitions/wipe';
import { flip } from '@remotion/transitions/flip';
import { pushCut } from '@remotion/transitions/push-cut';
import { none } from '@remotion/transitions/none';
import { whipPan } from '@/components/remocn/whip-pan';
import { zoomBlur } from '@/components/remocn/zoom-blur';
import { lightLeak } from '@/components/remocn/light-leak';
import { theme } from '../theme';
import { irisMask } from './irisMask';

export const TRANSITIONS = {
  /** Overview → detail, diving into a feature. */
  'zoom-through': { frames: 14, make: () => zoomBlur({ blur: 14 }) },
  /** Between sibling features, high energy. */
  'whip-pan': { frames: 12, make: () => whipPan({ direction: 'left', blur: 26 }) },
  /** Next step of a sequence; content keeps moving. */
  push: { frames: 16, make: () => slide({ direction: 'from-right' }) },
  /** Section or tone change. */
  'mask-wipe': { frames: 14, make: () => wipe({ direction: 'from-bottom-left' }) },
  /** Reveal from a point (a click, a logo). */
  iris: { frames: 18, make: (w: number, h: number) => irisMask({ width: w, height: h }) },
  /** Punch-in on a beat, with a short flash. */
  'push-cut': { frames: 12, make: () => pushCut({ flashColor: theme.accent, flashOpacity: 0.12, incomingEndScale: 1 }) },
  /** Climax or logo reveal (candle glow: pumpkin fading to bone). */
  'light-leak': { frames: 22, make: () => lightLeak({ colors: [theme.pumpkin, theme.text, theme.accent, theme.pumpkin], intensity: 0.45 }) },
  /** Card turning over: before/after, problem/solution. */
  flip: { frames: 18, make: () => flip({ direction: 'from-right' }) },
  /** Soft, only between two calm scenes. */
  fade: { frames: 12, make: () => fade() },
  /** Hard cut on a beat (no overlap). */
  cut: { frames: 0, make: () => none() },
} as const;

export type TransitionName = keyof typeof TRANSITIONS;

export function transitionFrames(t?: { name: TransitionName; frames?: number }): number {
  if (!t) return TRANSITIONS.fade.frames;
  return t.frames ?? TRANSITIONS[t.name].frames;
}

export function makeTransition(t: { name: TransitionName } | undefined, w: number, h: number): TransitionPresentation<Record<string, unknown>> {
  const entry = TRANSITIONS[t?.name ?? 'fade'];
  return entry.make(w, h) as unknown as TransitionPresentation<Record<string, unknown>>;
}
