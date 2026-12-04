// Scene 4 · reveal: a real ArUco marker (DICT_4X4_50 id 7) re-arranges into a pixel ghost,
// then the wordmark rises with "a Kiroween skeleton" ("Kiroween" in Creepster, its only use).
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { ease, Reveal, springs, useEnter, useSpring } from '../kit';
import { GhostMarker } from '../components/GhostMarker';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const MARKER = 400; // hero size (spec)
const TITLE = 140; // hero title (spec)
const MORPH_AT = 40; // cells start moving
const LAND = 56; // hero overshoot; the ghost settles on the 2.2 s ding (frame 66)
const LIFT = 80; // ghost rises to make room for the wordmark
const WORD = 88; // wordmark reveal
const SUB = 104; // "a Kiroween skeleton"
const SWEEP = 116; // light sweep across the wordmark

/** Light band clipped to the letters, so no rectangle shows over the backdrop. */
const Sweep: React.FC<{ text: string; size: number; delay: number }> = ({ text, size, delay }) => {
  const frame = useCurrentFrame();
  if (frame < delay || frame > delay + 21) return null;
  const t = interpolate(frame - delay, [0, 21], [-0.2, 1.2], { ...clamp, easing: ease.smooth }) * 100;
  return (
    <div style={{
      position: 'absolute', inset: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none',
      fontFamily: theme.fontDisplay, fontWeight: theme.maxWeight, fontSize: size, lineHeight: 1.04, letterSpacing: theme.tracking(size),
      color: 'transparent', WebkitBackgroundClip: 'text', backgroundClip: 'text', opacity: 0.6,
      backgroundImage: `linear-gradient(115deg, transparent ${t - 12}%, ${theme.accent} ${t}%, transparent ${t + 12}%)`,
    }}>{text}</div>
  );
};

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();
  const cx = 960;

  // Paper marker arrives (opacity + scale + blur) and settles from a 3D tilt under the light leak.
  const enter = useEnter(0, { from: 'scale', frames: 24 });
  const settle = interpolate(frame, [0, 44], [1, 0], { ...clamp, easing: ease.expoOut });
  const ambient = Math.sin(frame / 38) * 2;

  // Hero overshoot as the ghost forms.
  const land = useSpring(LAND, springs.hero);
  const pop = frame < LAND ? 1 : 0.88 + 0.12 * land;

  // Ghost rises and shrinks to leave room for the wordmark.
  const lift = interpolate(frame, [LIFT, LIFT + 24], [0, 1], { ...clamp, easing: ease.dramatic });
  const centerY = interpolate(lift, [0, 1], [520, 330]);
  const scale = interpolate(lift, [0, 1], [1, 0.7]);

  // Candle glow: the scene's one pumpkin element, flickering, cooling once the ghost exists.
  const flicker = 0.88 + 0.07 * Math.sin(frame / 3.1) + 0.05 * Math.sin(frame / 1.7 + 1.3);
  const glowIn = interpolate(frame, [0, 18], [0, 1], { ...clamp, easing: ease.expoOut });
  const glowCool = interpolate(frame, [MORPH_AT, LAND + 14], [1, 0.4], clamp);
  const glowSize = MARKER * 2.8 * scale;

  // Accent halo ring bursting out on landing.
  const ring = interpolate(frame - (LAND + 6), [0, 28], [0, 1], { ...clamp, easing: ease.expoOut });
  const ringOpacity = frame < LAND + 6 ? 0 : (1 - ring) * 0.7;

  const sub = useEnter(SUB, { from: 'below', distance: 24, frames: 20 });
  const underline = interpolate(frame - SUB - 10, [0, 24], [0, 1], { ...clamp, easing: ease.expoOut });
  // Whole title block drifts up slowly after landing (front parallax).
  const drift = interpolate(frame, [WORD, 172], [0, -10], clamp);

  return (
    <AbsoluteFill>
      {/* back: candle glow */}
      <div style={{
        position: 'absolute', left: cx - glowSize / 2, top: centerY - glowSize / 2, width: glowSize, height: glowSize,
        background: `radial-gradient(circle, ${theme.pumpkinSoft} 0%, transparent 60%)`,
        opacity: Math.min(1, glowIn * glowCool * flicker * 1.8), filter: 'blur(16px)',
      }} />

      {/* mid: marker → ghost */}
      <div style={{
        position: 'absolute', left: cx - MARKER / 2, top: centerY - MARKER / 2, width: MARKER, height: MARKER,
        transform: `scale(${scale * pop})`, perspective: 1400,
      }}>
        <div style={{
          position: 'absolute', inset: -MARKER * 0.18, borderRadius: '50%',
          boxShadow: `0 0 0 2px ${theme.accent}, 0 0 40px ${theme.accentSoft}`, opacity: ringOpacity, transform: `scale(${0.7 + ring * 0.7})`,
        }} />
        <div style={{
          ...enter,
          transform: `${enter.transform} rotateX(${settle * 20 + ambient}deg) rotateY(${settle * -16 + ambient * 1.3}deg) rotate(${settle * -6}deg)`,
        }}>
          <GhostMarker id={7} size={MARKER} morphAt={MORPH_AT} frames={22} float glow />
        </div>
      </div>

      {/* front: wordmark + sub */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 560, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 26, transform: `translateY(${drift}px)` }}>
        <div style={{ position: 'relative' }}>
          <Reveal text="Tangible" size={TITLE} delay={WORD} />
          <Sweep text="Tangible" size={TITLE} delay={SWEEP} />
        </div>
        <div style={{ ...sub, display: 'flex', alignItems: 'baseline', gap: 16, fontFamily: theme.fontDisplay, fontWeight: 500, fontSize: 44, letterSpacing: theme.tracking(44), color: theme.body }}>
          <span>a</span>
          <span style={{ position: 'relative', fontFamily: theme.fontSpooky, fontWeight: 400, fontSize: 54, letterSpacing: '0.03em', color: theme.accent }}>
            Kiroween
            <span style={{ position: 'absolute', left: 0, right: 0, bottom: -4, height: 2, background: theme.accent, opacity: 0.55, transform: `scaleX(${underline})`, transformOrigin: 'left' }} />
          </span>
          <span>skeleton</span>
        </div>
      </div>
    </AbsoluteFill>
  );
}
