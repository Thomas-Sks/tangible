// Motion primitives: curves, springs and the 3-property entrance/exit.
import type { CSSProperties } from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

export const ease = {
  expoOut: Easing.bezier(0.16, 1, 0.3, 1),
  smooth: Easing.bezier(0.25, 0.1, 0.25, 1),
  dramatic: Easing.bezier(0.7, 0, 0.3, 1),
  gentle: Easing.bezier(0.4, 0, 0.6, 1),
};

export const springs = {
  precise: { damping: 200, stiffness: 300 },
  heavy: { damping: 200, stiffness: 80, mass: 2 },
  hero: { damping: 12, stiffness: 200, mass: 0.5 },
};

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Stagger delay for item i (frames): pow(i, 0.8) * base. */
export const stagger = (i: number, base = 4) => Math.round(Math.pow(i, 0.8) * base);

/** Progress 0→1 of an expo-out move starting at `delay`, lasting `frames`. */
export function useProgress(delay = 0, frames = 18) {
  const frame = useCurrentFrame();
  return interpolate(frame - delay, [0, frames], [0, 1], { ...clamp, easing: ease.expoOut });
}

type From = 'below' | 'above' | 'left' | 'right' | 'scale';

/** Entrance animating opacity + translate/scale + blur together. */
export function useEnter(delay = 0, { from = 'below' as From, distance = 40, frames = 20 } = {}): CSSProperties {
  const frame = useCurrentFrame();
  const t = interpolate(frame - delay, [0, frames], [0, 1], { ...clamp, easing: ease.expoOut });
  const o = interpolate(frame - delay, [0, frames / 3], [0, 1], { ...clamp, easing: Easing.out(Easing.quad) });
  const d = (1 - t) * distance;
  const transform =
    from === 'below' ? `translateY(${d}px)` : from === 'above' ? `translateY(${-d}px)` :
    from === 'left' ? `translateX(${-d}px)` : from === 'right' ? `translateX(${d}px)` :
    `scale(${0.92 + 0.08 * t})`;
  return { opacity: o, transform, filter: `blur(${(1 - t) * 8}px)` };
}

/** Exit animating opacity + scale + blur together, starting at `at`. */
export function useExit(at: number, frames = 12): CSSProperties {
  const frame = useCurrentFrame();
  const t = interpolate(frame - at, [0, frames], [0, 1], { ...clamp, easing: ease.gentle });
  if (t <= 0) return {};
  return { opacity: 1 - t, transform: `scale(${1 - 0.04 * t})`, filter: `blur(${t * 6}px)` };
}

/** Spring helper bound to the current frame. */
export function useSpring(delay = 0, config = springs.precise, durationInFrames?: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config, durationInFrames });
}
