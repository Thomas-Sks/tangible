// Scene 8 · why-cost: a browser window and a printed marker sheet (ids 0–11) slide together. No price.
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { evolvePath } from '@remotion/paths';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { layouts } from '../layout';
import { ease, LightSweep, Reveal, stagger, useEnter } from '../kit';
import { GhostMarker } from '../components/GhostMarker';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// Timeline (frames): push in 0–16 · hero slide 0–30 · sheet prints 8–40 · detection 44–62 · drift → mask-wipe out 92–106.
const HERO = 30;
const DETECT = 44;

// Sheet title as written by generate_marker_sheet (packages/mcp/src/tools.ts).
const SHEET_TITLE = 'Tangible markers (DICT_4X4_50). Print at 100% scale, then measure one marker.';

export default function Scene({ format }: SceneProps) {
  const frame = useCurrentFrame();
  const L = layouts[format];
  const left = 470; // right of the facecam column
  const right = L.safe.x + L.safe.w;
  const cx = (left + right) / 2;

  // Hero: both slide in from the sides and meet; the sheet travels 60 % of the distance, 4 frames later.
  const tB = interpolate(frame, [0, HERO], [0, 1], { ...clamp, easing: ease.expoOut });
  const tS = interpolate(frame - 4, [0, HERO], [0, 1], { ...clamp, easing: ease.expoOut });
  const oB = interpolate(frame, [0, 8], [0, 1], clamp);
  const oS = interpolate(frame - 4, [0, 8], [0, 1], clamp);
  // Ambient drift after the landing (gentle, 240-frame period).
  const ph = (frame / 240) * Math.PI * 2;
  const drift = Math.sin(ph) * 6;

  const bw = 780, bh = 500;
  const sw = 440, sh = Math.round(440 * 297 / 210);
  const bx = cx - 520, by = 300;
  const sx = cx + 150, sy = 210;

  return (
    <AbsoluteFill style={{ perspective: 2000 }}>
      <div style={{ position: 'absolute', left, top: L.headlineY, width: right - left }}>
        <Reveal text="A browser and paper" size={L.type.headline} accent={['paper']} align="left" delay={4} />
      </div>

      {/* Browser window (mid layer) */}
      <div style={{
        position: 'absolute', left: bx, top: by, width: bw, height: bh, opacity: oB,
        transform: `translateX(${(1 - tB) * -560}px) translateY(${drift}px) rotateY(${(1 - tB) * 18 + Math.cos(ph) * 3}deg) rotateX(${Math.sin(ph) * 2}deg)`,
        filter: `blur(${(1 - tB) * 8}px)`,
      }}>
        <Browser w={bw} h={bh} />
      </div>

      {/* Printed marker sheet (mid layer, slightly in front) */}
      <div style={{
        position: 'absolute', left: sx, top: sy, width: sw, height: sh, opacity: oS,
        transform: `translateX(${(1 - tS) * 340}px) translateY(${-drift * 0.6}px) rotate(${3 + (1 - tS) * 10 + Math.sin(ph) * 0.8}deg) rotateY(${(1 - tS) * -18}deg)`,
        filter: `blur(${(1 - tS) * 8}px)`,
      }}>
        <LightSweep delay={HERO + 2} frames={21} radius={4}>
          <Sheet w={sw} h={sh} />
        </LightSweep>
      </div>
    </AbsoluteFill>
  );
}

/** A4 sheet laid out like markerSheet(): 12 mm margins, title line, tiles of 40 mm markers with a quiet zone, 3 per row. */
const Sheet: React.FC<{ w: number; h: number }> = ({ w, h }) => {
  const frame = useCurrentFrame();
  const mm = w / 210;
  const margin = 12 * mm;
  const tile = 40 * mm * (8 / 6); // marker + one quiet cell each side
  const gap = 3 * mm;
  // "Printing": rows appear top to bottom.
  const printed = interpolate(frame - 8, [0, 32], [0, 1], { ...clamp, easing: ease.smooth });
  return (
    <div style={{ position: 'relative', width: w, height: h, background: theme.text, borderRadius: 4, boxShadow: '0 40px 90px rgba(0,0,0,0.55)', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: margin, top: margin - 2, fontFamily: theme.fontBody, fontSize: 9.5, color: theme.canvas, whiteSpace: 'nowrap' }}>{SHEET_TITLE}</div>
      {Array.from({ length: 12 }, (_, id) => {
        const r = Math.floor(id / 3), c = id % 3;
        const x = margin + c * (tile + gap);
        const y = margin + 8 * mm + r * (tile + 6 * mm + gap);
        const rowT = interpolate(printed * 4 - r, [0, 1], [0, 1], clamp);
        const d = stagger(id, 2);
        const pop = interpolate(frame - 8 - d, [0, 10], [0, 1], { ...clamp, easing: ease.expoOut });
        return (
          <div key={id} style={{ position: 'absolute', left: x, top: y, width: tile, opacity: Math.min(rowT * 1.4, pop) }}>
            <div style={{ clipPath: `inset(0 0 ${(1 - rowT) * 100}% 0)` }}>
              <GhostMarker id={id} size={tile} float={false} glow={false} />
            </div>
            <div style={{ fontFamily: theme.fontBody, fontSize: 13, color: theme.canvas, marginTop: 1, paddingLeft: tile / 8 }}>#{id}</div>
          </div>
        );
      })}
    </div>
  );
};

/** Browser window looking through the webcam at the sheet; markers get outlined when detected. */
const Browser: React.FC<{ w: number; h: number }> = ({ w, h }) => {
  const frame = useCurrentFrame();
  const bar = 54;
  const vh = h - bar;
  const urlIn = useEnter(10, { from: 'left', distance: 20, frames: 14 });
  const chip = useEnter(DETECT + 10, { from: 'scale', frames: 14 });
  const ph = (frame / 240) * Math.PI * 2;
  // Mini sheet seen by the camera, slightly skewed.
  const m = 92;
  const quads = [
    { id: 0, x: 250, y: 120 },
    { id: 1, x: 370, y: 120 },
    { id: 3, x: 250, y: 250 },
    { id: 4, x: 370, y: 250 },
  ];
  return (
    <div style={{ width: w, height: h, borderRadius: theme.radius.card, background: theme.panel, border: `1px solid ${theme.line}`, overflow: 'hidden', boxShadow: '0 40px 90px rgba(0,0,0,0.5)' }}>
      <div style={{ height: bar, display: 'flex', alignItems: 'center', gap: 10, padding: '0 20px', borderBottom: `1px solid ${theme.line}` }}>
        {[0, 1, 2].map((d) => <div key={d} style={{ width: 12, height: 12, borderRadius: 12, background: theme.elevated }} />)}
        <div style={{ ...urlIn, marginLeft: 14, flex: 1, height: 34, borderRadius: theme.radius.control * 2, background: theme.card, display: 'flex', alignItems: 'center', padding: '0 14px', fontFamily: theme.fontBody, fontSize: 20, color: theme.muted }}>localhost:5173</div>
      </div>
      <div style={{ position: 'relative', height: vh, background: theme.canvas, overflow: 'hidden' }}>
        {/* camera view: the sheet on a desk, seen from above */}
        <div style={{
          position: 'absolute', left: 200, top: 60, width: 360, height: 400, background: theme.text, opacity: 0.92, borderRadius: 3,
          transform: `perspective(900px) rotateX(${22 + Math.sin(ph) * 1.5}deg) rotateZ(${-6 + Math.cos(ph) * 1}deg)`, transformOrigin: '50% 60%',
        }}>
          {quads.map((q) => (
            <div key={q.id} style={{ position: 'absolute', left: q.x - 200, top: q.y - 60 }}>
              <GhostMarker id={q.id} size={m * 1.33} float={false} glow={false} />
              <Outline size={m * 1.33} delay={DETECT + stagger(quads.indexOf(q), 3)} />
            </div>
          ))}
        </div>
        <div style={{ position: 'absolute', right: 22, bottom: 20, ...chip }}>
          <span style={{ display: 'inline-flex', padding: '8px 16px', borderRadius: theme.radius.control * 2, background: theme.accentSoft, border: `1px solid ${theme.accent}`, color: theme.text, fontFamily: theme.fontBody, fontWeight: 500, fontSize: 26 }}>4 markers seen</span>
        </div>
      </div>
    </div>
  );
};

/** Detection outline drawing around the black square of a marker. */
const Outline: React.FC<{ size: number; delay: number }> = ({ size, delay }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame - delay, [0, 14], [0, 1], { ...clamp, easing: ease.expoOut });
  const q = size * 0.125;
  const s = size - 2 * q;
  const d = `M ${q} ${q} L ${q + s} ${q} L ${q + s} ${q + s} L ${q} ${q + s} Z`;
  const { strokeDasharray, strokeDashoffset } = evolvePath(t, d);
  return (
    <svg width={size} height={size} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
      <path d={d} fill="none" stroke={theme.accent} strokeWidth={3} strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} />
      <circle cx={q} cy={q} r={5 * t} fill={theme.accent} />
    </svg>
  );
};
