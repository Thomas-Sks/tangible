// Draws the real marker quads of a ghost fixture (synthetic, from fixtures/data/ghost-*.jsonl)
// at a given fixture time, like the devtools overlay but in the video's palette:
// object markers in the accent, reference markers as muted dashed outlines.
import React from 'react';
import { theme } from '../theme';
import { ghostQuads, type QuadFrame } from '../data/ghost-quads';

export type ViewBox = { x: number; y: number; w: number; h: number };

const sample = (frames: QuadFrame[], t: number): number[][] => {
  if (t <= frames[0][0]) return frames[0][1];
  const last = frames[frames.length - 1];
  if (t >= last[0]) return last[1];
  let lo = 0, hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][0] <= t) lo = mid; else hi = mid;
  }
  const [ta, a] = frames[lo];
  const [tb, b] = frames[hi];
  const k = (t - ta) / (tb - ta);
  return a.map((m) => {
    const n = b.find((q) => q[0] === m[0]);
    if (!n) return m;
    return m.map((v, i) => (i === 0 ? v : v + (n[i] - v) * k));
  });
};

/** Center (in fixture pixels) of marker `id` at time t, or null if not visible. */
export const markerCenter = (name: string, t: number, id: number) => {
  const m = sample(ghostQuads[name].frames, t).find((q) => q[0] === id);
  if (!m) return null;
  return { x: (m[1] + m[3] + m[5] + m[7]) / 4, y: (m[2] + m[4] + m[6] + m[8]) / 4 };
};

/** Twist angle (deg) of marker `id`'s top edge at time t (image coords). */
export const markerAngle = (name: string, t: number, id: number) => {
  const m = sample(ghostQuads[name].frames, t).find((q) => q[0] === id);
  if (!m) return 0;
  return (Math.atan2(m[4] - m[2], m[3] - m[1]) * 180) / Math.PI;
};

/** 16:9 view box around every quad of the fixture (with a margin), clamped to the image. */
export const fitBox = (name: string, margin = 0.18): ViewBox => {
  const { w, h, frames } = ghostQuads[name];
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const [, ms] of frames) for (const m of ms) for (let i = 1; i < 9; i += 2) {
    x0 = Math.min(x0, m[i]); x1 = Math.max(x1, m[i]); y0 = Math.min(y0, m[i + 1]); y1 = Math.max(y1, m[i + 1]);
  }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1);
  let bw = (x1 - x0) * (1 + margin * 2), bh = (y1 - y0) * (1 + margin * 2);
  if (bw / bh > 16 / 9) bh = (bw * 9) / 16; else bw = (bh * 16) / 9;
  bw = Math.min(w, bw); bh = Math.min(h, bh);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { x: Math.min(w - bw, Math.max(0, cx - bw / 2)), y: Math.min(h - bh, Math.max(0, cy - bh / 2)), w: bw, h: bh };
};

export const FixtureView: React.FC<{
  name: string;
  tMs: number;
  width: number;
  height: number;
  references: number[];
  highlight?: number[];
  viewBox?: ViewBox;
  stroke?: number;
  children?: React.ReactNode;
}> = ({ name, tMs, width, height, references, highlight = [], viewBox, stroke = 1, children }) => {
  const data = ghostQuads[name];
  const vb = viewBox ?? { x: 0, y: 0, w: data.w, h: data.h };
  const quads = sample(data.frames, tMs);
  const unit = vb.w / width; // fixture px per screen px
  return (
    <div style={{ position: 'relative', width, height, borderRadius: theme.radius.control * 2, overflow: 'hidden', background: theme.canvas, boxShadow: `inset 0 0 0 1px ${theme.line}` }}>
      <svg width={width} height={height} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', inset: 0 }}>
        {/* faint image grid, so the camera frame reads as a frame */}
        {Array.from({ length: 9 }, (_, i) => (
          <line key={`v${i}`} x1={(data.w / 8) * i} y1={0} x2={(data.w / 8) * i} y2={data.h} stroke={theme.line} strokeOpacity={0.35} strokeWidth={unit} />
        ))}
        {Array.from({ length: 5 }, (_, i) => (
          <line key={`h${i}`} x1={0} y1={(data.h / 4) * i} x2={data.w} y2={(data.h / 4) * i} stroke={theme.line} strokeOpacity={0.35} strokeWidth={unit} />
        ))}
        {quads.map((q) => {
          const [id, ...c] = q;
          const pts = `${c[0]},${c[1]} ${c[2]},${c[3]} ${c[4]},${c[5]} ${c[6]},${c[7]}`;
          const ref = references.includes(id);
          const hot = highlight.includes(id);
          return (
            <g key={id}>
              <polygon
                points={pts}
                fill={ref ? 'none' : hot ? theme.accentSoft : 'rgba(180, 140, 255, 0.06)'}
                stroke={ref ? theme.muted : theme.accent}
                strokeOpacity={ref ? 0.8 : hot ? 1 : 0.75}
                strokeWidth={unit * (hot ? 2.5 : 1.6) * stroke}
                strokeDasharray={ref ? `${unit * 6} ${unit * 4}` : undefined}
                strokeLinejoin="round"
              />
              {/* corner 0 dot: the marker's orientation, as in the devtools overlay */}
              <circle cx={c[0]} cy={c[1]} r={unit * 2.6 * stroke} fill={ref ? theme.muted : theme.accent} />
            </g>
          );
        })}
      </svg>
      {children}
    </div>
  );
};
