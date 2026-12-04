// Data in motion: counter, bar comparison, timeline.
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { evolvePath } from '@remotion/paths';
import { theme } from '../theme';
import { ease, stagger } from './motion';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const fmt = (v: number, decimals = 0) => v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/** Number ticking up with ease-out-expo, tabular figures. */
export const Counter: React.FC<{ value: number; prefix?: string; suffix?: string; decimals?: number; size?: number; delay?: number; frames?: number; color?: string }> = ({
  value, prefix = '', suffix = '', decimals = 0, size = 160, delay = 0, frames = 36, color = theme.text,
}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame - delay, [0, frames], [0, 1], { ...clamp, easing: ease.expoOut });
  const o = interpolate(frame - delay, [0, 6], [0, 1], clamp);
  return (
    <span style={{ fontFamily: theme.fontDisplay, fontWeight: theme.maxWeight, fontSize: size, lineHeight: 1, letterSpacing: theme.tracking(size), color, fontVariantNumeric: 'tabular-nums', opacity: o, filter: `blur(${(1 - Math.min(1, t * 2)) * 6}px)` }}>
      {prefix}{fmt(value * t, decimals)}{suffix}
    </span>
  );
};

/** Horizontal bars growing from the baseline with stagger; one bar highlighted in the accent. */
export const BarCompare: React.FC<{
  items: { label: string; value: number; display?: string; highlight?: boolean }[];
  delay?: number;
  width?: number;
  barHeight?: number;
  labelSize?: number;
}> = ({ items, delay = 0, width = 1100, barHeight = 64, labelSize = 32 }) => {
  const frame = useCurrentFrame();
  const max = Math.max(...items.map((i) => i.value));
  const labelW = labelSize * 4.2;
  const trackW = width - labelW - labelSize * 4.5;
  return (
    <div style={{ width, display: 'flex', flexDirection: 'column', gap: barHeight * 0.45 }}>
      {items.map((it, i) => {
        const d = delay + stagger(i, 3);
        const t = interpolate(frame - d, [0, 30], [0, 1], { ...clamp, easing: ease.expoOut });
        const o = interpolate(frame - d, [0, 8], [0, 1], clamp);
        const w = (it.value / max) * trackW * t;
        const color = it.highlight ? theme.accent : theme.elevated;
        return (
          <div key={it.label} style={{ display: 'flex', alignItems: 'center', gap: labelSize * 0.6, opacity: o, transform: `translateX(${(1 - t) * -20}px)` }}>
            <div style={{ width: labelW, textAlign: 'right', fontFamily: theme.fontBody, fontWeight: 500, fontSize: labelSize, color: it.highlight ? theme.text : theme.muted }}>{it.label}</div>
            <div style={{ position: 'relative', width: trackW, height: barHeight }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: theme.radius.control, background: theme.panel, boxShadow: `inset 0 0 0 1px ${theme.line}` }} />
              <div style={{
                position: 'absolute', left: 0, top: 0, bottom: 0, width: w, borderRadius: theme.radius.control,
                background: it.highlight ? `linear-gradient(90deg, ${theme.accentDeep}, ${theme.accent})` : color,
                boxShadow: it.highlight ? `0 0 0 1px ${theme.accent}` : undefined,
              }} />
            </div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: theme.maxWeight, fontSize: labelSize * 1.15, color: it.highlight ? theme.accent : theme.body, fontVariantNumeric: 'tabular-nums', minWidth: labelSize * 4 }}>
              {it.display ? (t > 0.98 ? it.display : fmt(it.value * t)) : fmt(it.value * t)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** A line drawing itself left to right; points land as the line reaches them. */
export const Timeline: React.FC<{ points: { date: string; label: string; highlight?: boolean }[]; delay?: number; width?: number; size?: number }> = ({
  points, delay = 0, width = 1200, size = 30,
}) => {
  const frame = useCurrentFrame();
  const draw = interpolate(frame - delay, [0, 40], [0, 1], { ...clamp, easing: ease.smooth });
  const path = `M 0 0 L ${width} 0`;
  const { strokeDasharray, strokeDashoffset } = evolvePath(draw, path);
  const h = size * 5;
  return (
    <div style={{ position: 'relative', width, height: h }}>
      <svg width={width} height={4} style={{ position: 'absolute', top: h / 2 - 2, left: 0, overflow: 'visible' }}>
        <path d={path} stroke={theme.line} strokeWidth={3} transform="translate(0,2)" />
        <path d={path} stroke={theme.accent} strokeWidth={3} strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} transform="translate(0,2)" />
      </svg>
      {points.map((p, i) => {
        const x = points.length === 1 ? width / 2 : (i / (points.length - 1)) * width;
        // Frame at which the drawing head reaches this point, then a 14-frame landing.
        let reachF = 0;
        while (reachF < 40 && ease.smooth(reachF / 40) * width < x - 1) reachF++;
        const local = interpolate(frame - delay - reachF, [0, 14], [0, 1], { ...clamp, easing: ease.expoOut });
        const reached = local > 0;
        const up = i % 2 === 0;
        const dot = p.highlight ? size * 0.75 : size * 0.45;
        return (
          <React.Fragment key={i}>
            <div style={{
              position: 'absolute', left: x - dot / 2, top: h / 2 - dot / 2, width: dot, height: dot, borderRadius: dot,
              background: p.highlight ? theme.accent : theme.body, transform: `scale(${reached ? 0.4 + 0.6 * local : 0})`,
              boxShadow: p.highlight ? `0 0 0 ${6 * local}px ${theme.accentSoft}` : undefined,
            }} />
            <div style={{
              position: 'absolute', left: x - 200, width: 400, textAlign: 'center', top: up ? 0 : h / 2 + size * 0.9,
              opacity: local, transform: `translateY(${(1 - local) * (up ? 10 : -10)}px)`, filter: `blur(${(1 - local) * 6}px)`,
            }}>
              <div style={{ fontFamily: theme.fontDisplay, fontWeight: theme.maxWeight, fontSize: size * (p.highlight ? 1.25 : 1), color: p.highlight ? theme.accent : theme.text, letterSpacing: theme.tracking(size) }}>{p.date}</div>
              <div style={{ fontFamily: theme.fontBody, fontSize: size * 0.62, color: theme.muted, marginTop: 4 }}>{p.label}</div>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};
