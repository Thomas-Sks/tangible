// Scene 3 · hook-pains: the three costs every marker project pays again.
// Hero move: three cards land 2 s apart, staggered on Z, while the camera drifts across them.
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { LucideIcon } from 'lucide-react';
import { Axis3d, Table2, Webcam } from 'lucide-react';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { ease, springs } from '../kit';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

type Pain = { title: string; icon: LucideIcon; art: React.FC<{ t: number }> };

const CARD_W = 400;
const CARD_H = 430;
const GAP = 62;
const LEFT = 500; // right of the facecam column
const TOP = 250;
const LAND = [4, 64, 124]; // 2 s apart

const PAINS: Pain[] = [
  { title: 'Pose maths, again', icon: Axis3d, art: PoseArt },
  { title: 'Assumes a table', icon: Table2, art: TableArt },
  { title: 'Testable only with a camera plugged in', icon: Webcam, art: CableArt },
];

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();

  // Camera drifts across the three cards.
  const pan = interpolate(frame, [0, 196], [24, -40], { ...clamp, easing: ease.gentle });
  const rotY = interpolate(frame, [0, 196], [7, -4], { ...clamp, easing: ease.gentle });
  const rotX = interpolate(frame, [0, 196], [4, 2], { ...clamp, easing: ease.gentle });

  // The card in focus is the latest one landed.
  const active = LAND.reduce((a, at, i) => (frame >= at + 6 ? i : a), 0);

  return (
    <AbsoluteFill style={{ perspective: 2000, perspectiveOrigin: '60% 45%' }}>
      <AbsoluteFill style={{ transformStyle: 'preserve-3d', transform: `translateX(${pan}px) rotateX(${rotX}deg) rotateY(${rotY}deg)`, transformOrigin: '1160px 470px' }}>
        {PAINS.map((p, i) => (
          <Card key={p.title} pain={p} index={i} landAt={LAND[i]} focus={i === active} />
        ))}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

function Card({ pain, index, landAt, focus }: { pain: Pain; index: number; landAt: number; focus: boolean }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - landAt, fps, config: springs.heavy });
  const o = interpolate(frame - landAt, [0, 7], [0, 1], clamp);
  const blur = interpolate(s, [0, 1], [8, 0]);
  // Staggered on Z: each card sits deeper and a little lower; flies in from the front.
  const z = -index * 90;
  const y = index * 28;
  const fromZ = 520;
  const dimmed = !focus && frame > landAt + 6;
  const float = Math.sin((frame + index * 40) / 38) * 6;
  const Art = pain.art;
  const Icon = pain.icon;
  return (
    <div style={{
      position: 'absolute', left: LEFT + index * (CARD_W + GAP), top: TOP + y, width: CARD_W, height: CARD_H,
      transform: `translate3d(0, ${(1 - s) * 40 + float}px, ${z + (1 - s) * fromZ}px)`,
      opacity: o * (dimmed ? 0.5 : 1), filter: `blur(${blur}px)`,
      borderRadius: theme.radius.card, background: theme.card,
      boxShadow: `inset 0 0 0 ${focus ? 2 : 1}px ${focus ? theme.accent : theme.line}`,
      padding: 36, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxSizing: 'border-box', overflow: 'hidden',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ width: 72, height: 72, borderRadius: theme.radius.card, background: theme.elevated, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={40} strokeWidth={1.5} color={focus ? theme.accent : theme.muted} />
        </div>
        <div style={{ width: 230, height: 200, marginTop: -6, marginRight: -10 }}>
          <Art t={frame - landAt} />
        </div>
      </div>
      <div style={{ fontFamily: theme.fontDisplay, fontWeight: 600, fontSize: 44, lineHeight: 1.08, letterSpacing: theme.tracking(44), color: theme.text, textWrap: 'balance' }}>
        {pain.title}
      </div>
    </div>
  );
}

// Small living illustrations, one per card.

/** Corners → axes, redrawn in a loop ("again"). */
function PoseArt({ t }: { t: number }) {
  const loop = (Math.max(0, t) % 45) / 45;
  const k = interpolate(loop, [0, 0.6, 1], [0, 1, 1], { ...clamp, easing: ease.expoOut });
  const fade = interpolate(loop, [0.8, 1], [1, 0], clamp);
  return (
    <svg width="100%" height="100%" viewBox="0 0 150 130">
      <polygon points="30,100 110,104 118,40 40,34" fill="none" stroke={theme.line} strokeWidth={2} />
      {[[30, 100], [110, 104], [118, 40], [40, 34]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4} fill={theme.muted} />)}
      <g opacity={fade} stroke={theme.accent} strokeWidth={3} strokeLinecap="round">
        <line x1={75} y1={70} x2={75 + 45 * k} y2={70} />
        <line x1={75} y1={70} x2={75} y2={70 - 50 * k} />
        <line x1={75} y1={70} x2={75 - 28 * k} y2={70 + 26 * k} />
      </g>
    </svg>
  );
}

/** A flat surface with the camera fixed above it. */
function TableArt({ t }: { t: number }) {
  const sway = Math.sin(Math.max(0, t) / 20) * 6;
  return (
    <svg width="100%" height="100%" viewBox="0 0 150 130">
      <g transform={`translate(75 30) rotate(${sway})`}>
        <rect x={-14} y={-10} width={28} height={18} rx={3} fill="none" stroke={theme.muted} strokeWidth={2} />
        <circle cx={0} cy={-1} r={5} fill={theme.accent} />
      </g>
      <line x1={75} y1={44} x2={75} y2={86} stroke={theme.line} strokeWidth={2} strokeDasharray="4 5" />
      <polygon points="20,112 130,112 112,88 38,88" fill={theme.elevated} stroke={theme.line} strokeWidth={2} />
    </svg>
  );
}

/** A camera on a cable, a pulse running along it. */
function CableArt({ t }: { t: number }) {
  const p = (Math.max(0, t) % 30) / 30;
  // Point on the cubic bezier M20,110 C60,110 50,50 100,50.
  const b = (a: number, c1: number, c2: number, d: number) => (1 - p) ** 3 * a + 3 * (1 - p) ** 2 * p * c1 + 3 * (1 - p) * p * p * c2 + p ** 3 * d;
  return (
    <svg width="100%" height="100%" viewBox="0 0 150 130">
      <path d="M 20 110 C 60 110, 50 50, 100 50" fill="none" stroke={theme.line} strokeWidth={3} />
      <circle cx={b(20, 60, 50, 100)} cy={b(110, 110, 50, 50)} r={5} fill={theme.accent} opacity={1 - p * 0.5} />
      <rect x={100} y={36} width={34} height={28} rx={5} fill="none" stroke={theme.muted} strokeWidth={2} />
      <circle cx={117} cy={50} r={7} fill="none" stroke={theme.muted} strokeWidth={2} />
    </svg>
  );
}
