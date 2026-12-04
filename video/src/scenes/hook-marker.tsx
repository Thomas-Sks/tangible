// Scene 1 · hook-marker: what a camera actually reports, a raw marker id.
// Hero move: the log line types in, the "7" lands in accent while the real
// corner coordinates of marker 7 (fixtures/data/ghost-cubes.jsonl, first 4 frames) flicker on its quad.
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { evolvePath } from '@remotion/paths';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { ease, springs, stagger, useEnter } from '../kit';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// Real detections of marker 7 (pixel corners, 1280x720 synthetic intrinsics), t = 0, 33, 67, 100 ms.
const FRAMES: [number, number][][] = [
  [[979.422, 301.737], [1097.14, 301.58], [1097.425, 418.15], [980.007, 418.819]],
  [[979.712, 301.085], [1097.562, 301.781], [1097.006, 418.323], [980.069, 418.564]],
  [[980.113, 300.982], [1096.676, 301.758], [1096.879, 418.628], [979.96, 418.654]],
  [[979.543, 301.494], [1097.346, 300.991], [1096.329, 418.895], [979.68, 418.25]],
];

const LINE = 'marker 7 detected';
const SEVEN = LINE.indexOf('7');
const TYPE_START = 2;
const CHAR_FRAMES = 1.5;

// Quad placement on screen (right of the log line, clear of the facecam zone).
const QUAD = { cx: 1500, cy: 470, scale: 2.4 };

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Slow camera push over the whole shot (drift) + gentle tilt.
  const push = interpolate(frame, [0, 90], [1, 1.06], { ...clamp, easing: ease.gentle });
  const tilt = interpolate(frame, [0, 90], [4, -2], { ...clamp, easing: ease.gentle });

  const typed = Math.max(0, Math.min(LINE.length, Math.floor((frame - TYPE_START) / CHAR_FRAMES) + 1));
  const sevenAt = TYPE_START + SEVEN * CHAR_FRAMES;
  const sevenPop = spring({ frame: frame - sevenAt, fps, config: springs.precise });
  const caretOn = typed < LINE.length || Math.floor(frame / 8) % 2 === 0;

  const lineEnter = useEnter(0, { from: 'left', distance: 30, frames: 18 });

  // Flicker: a new real frame every 3 video frames.
  const corners = FRAMES[Math.floor(frame / 3) % FRAMES.length];
  const base = FRAMES[0];
  const mx = base.reduce((s, c) => s + c[0], 0) / 4;
  const my = base.reduce((s, c) => s + c[1], 0) / 4;
  const pts = corners.map(([x, y]) => ({ x: QUAD.cx + (x - mx) * QUAD.scale, y: QUAD.cy + (y - my) * QUAD.scale }));
  const d = `M ${pts.map((p) => `${p.x} ${p.y}`).join(' L ')} Z`;
  const draw = interpolate(frame - 10, [0, 24], [0, 1], { ...clamp, easing: ease.expoOut });
  const { strokeDasharray, strokeDashoffset } = evolvePath(draw, d);
  const quadParallax = interpolate(frame, [0, 90], [0, -24], { ...clamp, easing: ease.gentle });

  return (
    <AbsoluteFill style={{ perspective: 2000 }}>
      <AbsoluteFill style={{ transform: `scale(${push}) rotateY(${tilt}deg)`, transformOrigin: '50% 45%' }}>
        {/* Mid layer: the marker's quad with its raw corner numbers, flickering frame to frame. */}
        <AbsoluteFill style={{ transform: `translateX(${quadParallax}px)` }}>
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
            <path d={d} fill={theme.accentSoft} fillOpacity={draw * 0.6} stroke={theme.muted} strokeWidth={2} strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} />
            {pts.map((p, i) => {
              const t = interpolate(frame - 18 - stagger(i, 4), [0, 10], [0, 1], { ...clamp, easing: ease.expoOut });
              return <circle key={i} cx={p.x} cy={p.y} r={7 * t} fill={theme.text} />;
            })}
          </svg>
          {pts.map((p, i) => (
            <CornerLabel key={i} index={i} x={p.x} y={p.y} value={corners[i]} delay={22 + stagger(i, 4)} />
          ))}
        </AbsoluteFill>

        {/* Front layer: the log line typing in. */}
        <div style={{ position: 'absolute', left: 500, top: 410, ...lineEnter, display: 'flex', alignItems: 'baseline', gap: 28 }}>
          <span style={{ fontFamily: theme.fontBody, fontSize: 64, color: theme.faint, fontWeight: 400 }}>›</span>
          <span style={{ fontFamily: theme.fontBody, fontWeight: 500, fontSize: 84, letterSpacing: '-0.02em', color: theme.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'pre', position: 'relative' }}>
            {LINE.slice(0, typed).split('').map((ch, i) =>
              i === SEVEN ? (
                <span key={i} style={{ display: 'inline-block', color: theme.accent, transform: `scale(${1.5 - 0.5 * sevenPop}) translateY(${(1 - sevenPop) * -10}px)`, transformOrigin: '50% 80%' }}>{ch}</span>
              ) : (
                <span key={i}>{ch}</span>
              ),
            )}
            <span style={{ display: 'inline-block', width: 6, height: 76, marginLeft: 8, verticalAlign: '-8px', background: theme.accent, opacity: caretOn ? 0.9 : 0 }} />
          </span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

const CornerLabel: React.FC<{ index: number; x: number; y: number; value: [number, number]; delay: number }> = ({ index, x, y, value, delay }) => {
  const enter = useEnter(delay, { from: 'scale', frames: 14 });
  const right = index === 1 || index === 2;
  const below = index >= 2;
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(${right ? '18px' : 'calc(-100% - 18px)'}, ${below ? '10px' : 'calc(-100% - 10px)'})` }}>
      <div style={{
        ...enter,
        fontFamily: theme.fontBody, fontSize: 24, color: theme.body, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
        padding: '4px 10px', borderRadius: theme.radius.control, background: theme.panel, boxShadow: `inset 0 0 0 1px ${theme.line}`,
      }}>
        {value[0].toFixed(1)}, {value[1].toFixed(1)}
      </div>
    </div>
  );
};
