// Scene 5 · why-camera (2.5 s): the 16 EVENT_CATALOG names cascade in as a chip grid,
// then the 4 camera presets (packages/core/src/application/presets.ts) slide in under them.
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { ArrowDownToLine, Cctv, Glasses, Smartphone, type LucideIcon } from 'lucide-react';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { ease, Reveal, stagger, useEnter } from '../kit';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// EVENT_CATALOG order (packages/core/src/domain/events/catalog.ts).
const EVENTS = [
  'appear', 'disappear', 'focus', 'unfocus',
  'moved', 'rotated', 'tilted', 'faceChanged',
  'liftedFrom', 'placedOn', 'near', 'apart',
  'enterZone', 'leaveZone', 'uncertain', 'ambiguous',
];

// presets.ts: name → camera config.
const PRESETS: { icon: LucideIcon; name: string; config: string }[] = [
  { icon: ArrowDownToLine, name: 'overhead', config: 'fixed · marker' },
  { icon: Cctv, name: 'front', config: 'fixed · marker' },
  { icon: Glasses, name: 'egocentric', config: 'mobile' },
  { icon: Smartphone, name: 'handheld', config: 'mobile · gravity' },
];

const CX = 1160; // centre of the area right of the facecam column
const COLS = 4;
const CHIP_W = 268;
const CHIP_H = 62;
const GAP_X = 20;
const GAP_Y = 18;
const GRID_W = COLS * CHIP_W + (COLS - 1) * GAP_X;
const GRID_TOP = 232;
const CHIP_START = 2;
// Hard cut in: the headline and the first chip row start before frame 0 so the cut lands on content.
const PRE = 14;
const WAVE = 50; // accent wave across the grid once all chips have landed

const EventChip: React.FC<{ name: string; i: number }> = ({ name, i }) => {
  const frame = useCurrentFrame();
  const r = Math.floor(i / COLS), c = i % COLS;
  const d = i < COLS ? -PRE + stagger(c, 2) : CHIP_START + stagger(i - COLS, 4);
  const t = interpolate(frame - d, [0, 12], [0, 1], { ...clamp, easing: ease.expoOut });
  const o = interpolate(frame - d, [0, 4], [0, 1], clamp);
  // Landing flash, then the accent wave sweeping left to right.
  const flash = interpolate(frame - d, [4, 16], [1, 0], clamp);
  const w = WAVE + c * 3 + r * 2;
  const wave = interpolate(frame, [w, w + 4, w + 14], [0, 1, 0], clamp);
  const lit = Math.max(flash * (o > 0 ? 1 : 0), wave);
  const fromX = (c - 1.5) * 40;
  const fromY = -60 - r * 10;
  return (
    <div style={{
      position: 'absolute', left: c * (CHIP_W + GAP_X), top: r * (CHIP_H + GAP_Y), width: CHIP_W, height: CHIP_H,
      opacity: o, filter: `blur(${(1 - t) * 8}px)`,
      transform: `translate(${(1 - t) * fromX}px, ${(1 - t) * fromY}px) scale(${0.9 + 0.1 * t})`,
      display: 'flex', alignItems: 'center', gap: 14, padding: '0 20px', boxSizing: 'border-box',
      borderRadius: theme.radius.control * 2, background: lit > 0.05 ? theme.accentSoft : theme.card,
      boxShadow: `inset 0 0 0 1px ${lit > 0.3 ? theme.accent : theme.line}${lit > 0.3 ? `, 0 0 ${24 * lit}px ${theme.accentSoft}` : ''}`,
      fontFamily: theme.fontBody, fontWeight: 500, fontSize: 28, color: lit > 0.3 ? theme.text : theme.body,
    }}>
      <div style={{ width: 8, height: 8, borderRadius: 2, background: theme.accent, opacity: 0.5 + 0.5 * lit }} />
      {name}
    </div>
  );
};

const PresetCard: React.FC<{ p: (typeof PRESETS)[number]; i: number }> = ({ p, i }) => {
  const style = useEnter(26 + stagger(i, 4), { from: 'below', distance: 60, frames: 16 });
  const Icon = p.icon;
  return (
    <div style={{
      ...style, width: CHIP_W, height: 132, boxSizing: 'border-box', padding: '20px 22px', borderRadius: theme.radius.card,
      background: theme.panel, boxShadow: `inset 0 0 0 1px ${theme.line}`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
    }}>
      <Icon size={36} strokeWidth={1.5} color={theme.accent} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontFamily: theme.fontBody, fontWeight: 500, fontSize: 28, color: theme.text }}>{p.name}</span>
        <span style={{ fontFamily: theme.fontBody, fontSize: 22, color: theme.muted }}>{p.config}</span>
      </div>
    </div>
  );
};

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();
  // Mid layer drifts slowly up, front layer faster (parallax 1.8× / 2.6×).
  const mid = interpolate(frame, [0, 75], [10, -8], { ...clamp, easing: ease.gentle });
  const front = interpolate(frame, [0, 75], [14, -12], { ...clamp, easing: ease.gentle });
  const label = useEnter(30, { from: 'left', distance: 30, frames: 14 });
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: CX - 700, width: 1400, top: 96, transform: `translateY(${front * 0.5}px)` }}>
        <Reveal text="Any camera position" size={72} accent={['Any']} delay={-PRE} />
      </div>

      <div style={{ position: 'absolute', left: CX - GRID_W / 2, top: GRID_TOP, width: GRID_W, height: 4 * CHIP_H + 3 * GAP_Y, transform: `translateY(${mid}px)` }}>
        {EVENTS.map((e, i) => <EventChip key={e} name={e} i={i} />)}
      </div>

      <div style={{ position: 'absolute', left: CX - GRID_W / 2, top: 590, width: GRID_W, transform: `translateY(${front}px)` }}>
        <div style={{ ...label, fontFamily: theme.fontBody, fontWeight: 500, fontSize: 22, color: theme.muted, letterSpacing: 0, marginBottom: 14 }}>
          Same 16 events · 4 camera presets
        </div>
        <div style={{ display: 'flex', gap: GAP_X }}>
          {PRESETS.map((p, i) => <PresetCard key={p.name} p={p} i={i} />)}
        </div>
      </div>
    </AbsoluteFill>
  );
}
