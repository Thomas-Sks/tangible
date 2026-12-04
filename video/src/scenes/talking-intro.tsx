// Scene 13: "Talking Objects" rises inside the empty slot frame outline the demo will fill;
// sub with a small voice wave. The zoom-through transition then dives into the slot.
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { evolvePath } from '@remotion/paths';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { layouts } from '../layout';
import { Reveal, ease, useEnter } from '../kit';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// Same geometry as the demo slot frame (spec LAYOUT): x 500–1824, 16:9 + 40 px bar.
const X = 500;
const W = layouts.landscape.safe.x + layouts.landscape.safe.w - X;
const H = Math.round((W * 9) / 16) + 40;
const Y = Math.round((layouts.landscape.height - H) / 2);

const Corner: React.FC<{ d: string; t: number }> = ({ d, t }) => {
  const { strokeDasharray, strokeDashoffset } = evolvePath(t, d);
  return <path d={d} fill="none" stroke={theme.accent} strokeWidth={2} strokeLinecap="round" strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} />;
};

const VoiceWave: React.FC<{ delay: number }> = ({ delay }) => {
  const frame = useCurrentFrame();
  const on = interpolate(frame - delay, [0, 10], [0, 1], clamp);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5, height: 40 }}>
      {[0, 1, 2, 3, 4].map((i) => {
        const h = 8 + on * (14 + 14 * Math.abs(Math.sin(frame / 5 + i * 1.3)));
        return <div key={i} style={{ width: 5, height: h, borderRadius: 3, background: theme.accent }} />;
      })}
    </div>
  );
};

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();
  const draw = interpolate(frame, [0, 24], [0, 1], { ...clamp, easing: ease.expoOut });
  const outline = interpolate(frame, [4, 28], [0, 1], { ...clamp, easing: ease.expoOut });
  const push = interpolate(frame, [0, 104], [1, 1.05], { ...clamp, easing: ease.gentle });
  const label = useEnter(2, { from: 'below', distance: 20, frames: 14 });
  const sub = useEnter(16, { from: 'below', distance: 24, frames: 20 });
  const L = 64; // corner bracket arm
  const corners = [
    `M ${X} ${Y + L} L ${X} ${Y} L ${X + L} ${Y}`,
    `M ${X + W - L} ${Y} L ${X + W} ${Y} L ${X + W} ${Y + L}`,
    `M ${X + W} ${Y + H - L} L ${X + W} ${Y + H} L ${X + W - L} ${Y + H}`,
    `M ${X + L} ${Y + H} L ${X} ${Y + H} L ${X} ${Y + H - L}`,
  ];
  return (
    <>
      {/* mid: empty slot frame outline */}
      <div style={{
        position: 'absolute', left: X, top: Y, width: W, height: H, borderRadius: theme.radius.card,
        background: theme.accentSoft, opacity: outline * 0.35, boxShadow: `inset 0 0 0 1px ${theme.line}`,
      }} />
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {corners.map((d, i) => <Corner key={i} d={d} t={draw} />)}
      </svg>
      {/* front: label, title, sub */}
      <div style={{
        position: 'absolute', left: X, top: Y, width: W, height: H, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 34, transform: `scale(${push})`,
      }}>
        <div style={{ ...label, fontFamily: theme.fontBody, fontWeight: 500, fontSize: 26, color: theme.accent, letterSpacing: '0.08em', textTransform: 'uppercase' }}>App 01</div>
        <Reveal text="Talking Objects" size={140} delay={4} />
        <div style={{ ...sub, display: 'flex', alignItems: 'center', gap: 20 }}>
          <VoiceWave delay={18} />
          <div style={{ fontFamily: theme.fontDisplay, fontWeight: 500, fontSize: 44, letterSpacing: theme.tracking(44), color: theme.body }}>
            assistive · phone on a strap
          </div>
        </div>
      </div>
    </>
  );
}
