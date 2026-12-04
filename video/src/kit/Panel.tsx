// Explainer pieces: chips, staggered bullets, leader lines, closing CTA.
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { evolvePath } from '@remotion/paths';
import type { LucideIcon } from 'lucide-react';
import { theme } from '../theme';
import { ease, stagger, useEnter } from './motion';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const Chip: React.FC<{ icon?: LucideIcon; text: string; delay?: number; tone?: 'accent' | 'neutral'; size?: number }> = ({ icon: Icon, text, delay = 0, tone = 'neutral', size = 26 }) => {
  const style = useEnter(delay, { from: 'scale', frames: 16 });
  const accent = tone === 'accent';
  return (
    <div style={{
      ...style, display: 'inline-flex', alignItems: 'center', gap: size * 0.4, padding: `${size * 0.38}px ${size * 0.7}px`,
      borderRadius: theme.radius.control * 2, background: accent ? theme.accentSoft : theme.card,
      boxShadow: `inset 0 0 0 1px ${accent ? theme.accent : theme.line}`, color: accent ? theme.text : theme.body,
      fontFamily: theme.fontBody, fontWeight: 500, fontSize: size, whiteSpace: 'nowrap',
    }}>
      {Icon && <Icon size={size * 1.05} strokeWidth={1.5} color={accent ? theme.accent : theme.muted} />}
      {text}
    </div>
  );
};

export const Bullets: React.FC<{ items: { icon?: LucideIcon; text: string }[]; delay?: number; size?: number; gap?: number }> = ({ items, delay = 0, size = 30, gap }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: gap ?? size * 0.9 }}>
    {items.map((it, i) => <Bullet key={i} {...it} delay={delay + stagger(i, 6)} size={size} />)}
  </div>
);

const Bullet: React.FC<{ icon?: LucideIcon; text: string; delay: number; size: number }> = ({ icon: Icon, text, delay, size }) => {
  const style = useEnter(delay, { from: 'left', distance: 30 });
  return (
    <div style={{ ...style, display: 'flex', alignItems: 'flex-start', gap: size * 0.6 }}>
      <div style={{ flex: 'none', width: size * 1.6, height: size * 1.6, borderRadius: theme.radius.card, background: theme.card, boxShadow: `inset 0 0 0 1px ${theme.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {Icon ? <Icon size={size * 0.9} strokeWidth={1.5} color={theme.accent} /> : <div style={{ width: size * 0.3, height: size * 0.3, borderRadius: size, background: theme.accent }} />}
      </div>
      <div style={{ fontFamily: theme.fontBody, fontSize: size, lineHeight: 1.3, color: theme.body, paddingTop: size * 0.22 }}>{text}</div>
    </div>
  );
};

/** Line drawing from a label (from) to its target (to), ending on a dot. Coordinates in px of the parent. */
export const LeaderLine: React.FC<{ from: { x: number; y: number }; to: { x: number; y: number }; delay?: number; dot?: boolean; color?: string; curve?: boolean }> = ({ from, to, delay = 0, dot = true, color = theme.accent, curve = true }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame - delay, [0, 18], [0, 1], { ...clamp, easing: ease.expoOut });
  const mx = (from.x + to.x) / 2;
  const d = `M ${from.x} ${from.y} C ${mx} ${from.y}, ${mx} ${to.y}, ${to.x} ${to.y}`;
  const { strokeDasharray, strokeDashoffset } = evolvePath(t, d);
  const end = interpolate(frame - delay - 14, [0, 10], [0, 1], { ...clamp, easing: ease.expoOut });
  return (
    <svg style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }} width="100%" height="100%">
      <path d={d} fill="none" stroke={color} strokeWidth={2} strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} />
      {dot && <circle cx={to.x} cy={to.y} r={7 * end} fill={color} />}
      {dot && <circle cx={to.x} cy={to.y} r={18 * end} fill="none" stroke={color} strokeOpacity={0.4 * end} strokeWidth={2} />}
    </svg>
  );
};

/** Closing call to action: title, light-on-dark button, URL. */
export const Cta: React.FC<{ title: string; subtitle?: string; accent?: string[]; action: string; url?: string; size?: number; delay?: number }> = ({ title, subtitle, accent = [], action, url, size = 120, delay = 0 }) => {
  const sub = useEnter(delay + 8);
  const btn = useEnter(delay + 14, { from: 'scale' });
  const link = useEnter(delay + 22);
  const frame = useCurrentFrame();
  const t = interpolate(frame - delay, [0, 20], [0, 1], { ...clamp, easing: ease.expoOut });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: size * 0.32 }}>
      <div style={{ fontFamily: theme.fontDisplay, fontWeight: theme.maxWeight, fontSize: size, letterSpacing: theme.tracking(size), color: theme.text, lineHeight: 1, opacity: t, transform: `translateY(${(1 - t) * 30}px)`, filter: `blur(${(1 - t) * 8}px)` }}>{title}</div>
      {subtitle && (
        <div style={{ ...sub, fontFamily: theme.fontDisplay, fontWeight: 500, fontSize: size * 0.34, letterSpacing: theme.tracking(size * 0.34), color: theme.body }}>
          {subtitle.split(' ').map((w, i) => (
            <span key={i} style={{ color: accent.some((a) => w.toLowerCase().startsWith(a.toLowerCase())) ? theme.accent : undefined }}>{(i ? ' ' : '') + w}</span>
          ))}
        </div>
      )}
      <div style={{ ...btn, padding: `${size * 0.16}px ${size * 0.3}px`, borderRadius: theme.radius.control, background: theme.ctaBg, color: theme.ctaText, fontFamily: theme.fontBody, fontWeight: 500, fontSize: size * 0.26, boxShadow: `0 -1px 0 0 ${theme.line} inset` }}>{action}</div>
      {url && <div style={{ ...link, fontFamily: theme.fontBody, fontSize: size * 0.2, color: theme.muted, borderBottom: `1px solid ${theme.accent}`, paddingBottom: 2 }}>{url}</div>}
    </div>
  );
};

/** Accent-soft marker drawing behind an inline phrase (left to right), text shifting to the strong color. */
export const Marker: React.FC<{ children: React.ReactNode; delay?: number; frames?: number }> = ({ children, delay = 0, frames = 14 }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame - delay, [0, frames], [0, 1], { ...clamp, easing: ease.expoOut });
  return (
    <span style={{ position: 'relative', display: 'inline-block', padding: '0 0.12em' }}>
      <span style={{ position: 'absolute', left: 0, right: 0, top: '12%', bottom: '8%', background: theme.accentSoft, boxShadow: `inset 0 -3px 0 ${theme.accent}`, transform: `scaleX(${t})`, transformOrigin: 'left', borderRadius: theme.radius.control }} />
      <span style={{ position: 'relative', color: t > 0.5 ? theme.text : undefined }}>{children}</span>
    </span>
  );
};
