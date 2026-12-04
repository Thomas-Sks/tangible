// Scene 15: "Monster Mash" rises between two paper cards turning face to face; a pumpkin
// underline (the scene's one pumpkin element) draws under it. First 12 frames sit under the whip-pan.
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { evolvePath } from '@remotion/paths';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { Reveal, ease, useEnter, useSpring, springs } from '../kit';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const PaperCard: React.FC<{ side: -1 | 1; k: number; drift: number }> = ({ side, k, drift }) => (
  <div style={{
    position: 'absolute', top: 250, left: side < 0 ? 330 : 1920 - 330 - 250, width: 250, height: 340,
    borderRadius: theme.radius.card * 1.6, background: theme.card, boxShadow: `inset 0 0 0 1px ${theme.line}, 0 40px 90px rgba(0,0,0,0.45)`,
    opacity: k * 0.75,
    transform: `perspective(1400px) translateX(${side * ((1 - k) * 180 - drift)}px) rotateY(${side * (-38 + 10 * drift / 30)}deg) rotateZ(${side * 4}deg)`,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  }}>
    <div style={{ width: 96, height: 96, borderRadius: theme.radius.control * 2, boxShadow: `inset 0 0 0 2px ${theme.elevated}` }} />
  </div>
);

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();
  const cards = useSpring(0, springs.heavy, 24);
  const drift = interpolate(frame, [0, 90], [0, 30], { ...clamp, easing: ease.gentle });
  const line = interpolate(frame, [14, 38], [0, 1], { ...clamp, easing: ease.expoOut });
  const label = useEnter(0, { from: 'below', distance: 20, frames: 14 });
  const sub = useEnter(20, { from: 'below', distance: 24, frames: 20 });
  // Slightly hand-drawn underline (Halloween restraint: a stroke, not a cartoon).
  const d = 'M 6 18 C 160 6, 330 26, 480 14 S 700 6, 794 16';
  const { strokeDasharray, strokeDashoffset } = evolvePath(line, d);
  return (
    <>
      <PaperCard side={-1} k={cards} drift={drift} />
      <PaperCard side={1} k={cards} drift={drift} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 300, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ ...label, fontFamily: theme.fontBody, fontWeight: 500, fontSize: 26, color: theme.accent, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 30 }}>App 02</div>
        <Reveal text="Monster Mash" size={140} delay={2} />
        <svg width={800} height={34} style={{ marginTop: 6, overflow: 'visible' }}>
          <path d={d} fill="none" stroke={theme.pumpkin} strokeWidth={7} strokeLinecap="round" strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} />
        </svg>
        <div style={{ ...sub, marginTop: 30, fontFamily: theme.fontDisplay, fontWeight: 500, fontSize: 44, letterSpacing: theme.tracking(44), color: theme.body }}>
          face-to-face card game
        </div>
      </div>
    </>
  );
}
