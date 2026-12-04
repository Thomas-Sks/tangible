// Kinetic type: masked word reveals, strike-and-replace, light sweep.
import React from 'react';
import { interpolate, useCurrentFrame, Easing } from 'remotion';
import { theme } from '../theme';
import { ease, stagger } from './motion';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}%€$]/gu, '');

/** Headline whose words rise from behind a mask, one after another. */
export const Reveal: React.FC<{
  text: string;
  size: number;
  accent?: string[];
  delay?: number;
  align?: 'center' | 'left';
  maxWidth?: number;
  weight?: number;
  color?: string;
}> = ({ text, size, accent = [], delay = 0, align = 'center', maxWidth, weight = 600, color = theme.text }) => {
  const frame = useCurrentFrame();
  const accented = new Set(accent.flatMap((a) => a.split(/\s+/).map(norm)));
  const words = text.split(/\s+/);
  return (
    <div style={{
      fontFamily: theme.fontDisplay, fontWeight: Math.min(weight, theme.maxWeight), fontSize: size, lineHeight: 1.04,
      letterSpacing: theme.tracking(size), color, display: 'flex', flexWrap: 'wrap', columnGap: size * 0.24, rowGap: size * 0.06,
      justifyContent: align === 'center' ? 'center' : 'flex-start', textAlign: align, maxWidth,
    }}>
      {words.map((w, i) => {
        const d = delay + stagger(i, 3);
        const t = interpolate(frame - d, [0, 20], [0, 1], { ...clamp, easing: ease.expoOut });
        const o = interpolate(frame - d, [0, 7], [0, 1], clamp);
        return (
          <span key={i} style={{ display: 'inline-block', overflow: 'hidden', paddingBottom: size * 0.12, marginBottom: -size * 0.12 }}>
            <span style={{
              display: 'inline-block', transform: `translateY(${(1 - t) * 105}%)`, opacity: o, filter: `blur(${(1 - t) * 6}px)`,
              color: accented.has(norm(w)) ? theme.accent : undefined,
            }}>{w}</span>
          </span>
        );
      })}
    </div>
  );
};

/** A wrong word is struck through, then the right one rises in its place. */
export const Strike: React.FC<{ from: string; to: string; size: number; delay?: number; color?: string }> = ({ from, to, size, delay = 0, color = theme.text }) => {
  const frame = useCurrentFrame();
  const line = interpolate(frame - delay, [0, 12], [0, 1], { ...clamp, easing: ease.expoOut });
  const swap = interpolate(frame - delay - 16, [0, 18], [0, 1], { ...clamp, easing: ease.expoOut });
  const style: React.CSSProperties = { fontFamily: theme.fontDisplay, fontWeight: theme.maxWeight, fontSize: size, letterSpacing: theme.tracking(size), lineHeight: 1.1 };
  return (
    <span style={{ position: 'relative', display: 'inline-grid', verticalAlign: 'bottom', overflow: 'hidden', paddingBottom: size * 0.1 }}>
      <span style={{ ...style, gridArea: '1/1', color: theme.muted, opacity: 1 - swap, transform: `translateY(${-swap * 100}%)` }}>
        {from}
        <span style={{ position: 'absolute', left: 0, top: '55%', height: Math.max(3, size * 0.06), width: `${line * 100}%`, background: theme.accent }} />
      </span>
      <span style={{ ...style, gridArea: '1/1', color, transform: `translateY(${(1 - swap) * 100}%)`, opacity: swap }}>{to}</span>
    </span>
  );
};

/** Diagonal light band crossing its children once, after they land. */
export const LightSweep: React.FC<{ delay?: number; frames?: number; children: React.ReactNode; radius?: number }> = ({ delay = 18, frames = 24, children, radius = 0 }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame - delay, [0, frames], [-0.3, 1.3], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const active = frame >= delay && frame <= delay + frames;
  return (
    <div style={{ position: 'relative', borderRadius: radius, overflow: 'hidden' }}>
      {children}
      {active && (
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'screen',
          background: `linear-gradient(115deg, transparent ${t * 100 - 18}%, rgba(255,255,255,0.22) ${t * 100}%, transparent ${t * 100 + 18}%)`,
        }} />
      )}
    </div>
  );
};
