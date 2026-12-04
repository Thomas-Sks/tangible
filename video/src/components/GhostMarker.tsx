// Signature motif: a real ArUco 4x4 marker (printed paper look) whose cells
// re-arrange into a pixel ghost. Shared by every scene that uses the motif.
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { theme } from '../theme';
import { ease } from '../kit/motion';

// DICT_4X4_50 inner bits (1 = white), row-major, from packages/devtools/src/dict-4x4-50.ts.
const DICT = ['1011010100110010', '0000111110011010', '0011001100101101', '1001100101000110', '0101010010011110', '0111100111001101', '1001111000101110', '1100010011110010', '1111111011011010', '1100111101010110', '1111100110010001', '0001000110100111'];

// 6x6 ghost silhouette: 1 = body, 2 = eye (hollow), 0 = empty.
const GHOST = [
  [0, 1, 1, 1, 1, 0],
  [1, 1, 1, 1, 1, 1],
  [1, 2, 1, 1, 2, 1],
  [1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1],
  [1, 0, 1, 1, 0, 1],
];

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Black cell of the marker at (r, c): the 1-cell border is black, inner bits 1 = white. */
const markerBlack = (id: number, r: number, c: number) => {
  if (r === 0 || c === 0 || r === 5 || c === 5) return true;
  return DICT[id % DICT.length][(r - 1) * 4 + (c - 1)] === '0';
};

/**
 * size: px of the full paper square (marker + white quiet zone).
 * morphAt: frame (scene-relative) where the morph starts; omit to stay a marker.
 * float: once a ghost, bob gently.
 */
export const GhostMarker: React.FC<{ id?: number; size?: number; morphAt?: number; frames?: number; float?: boolean; glow?: boolean; color?: string; style?: React.CSSProperties }> = ({
  id = 7, size = 240, morphAt, frames = 22, float = true, glow = true, color = theme.accent, style,
}) => {
  const frame = useCurrentFrame();
  const m = morphAt === undefined ? 0 : interpolate(frame - morphAt, [0, frames], [0, 1], { ...clamp, easing: ease.expoOut });
  const quiet = size * 0.125; // white margin around the marker
  const cell = (size - quiet * 2) / 6;
  const bob = float && m > 0.95 ? Math.sin((frame - (morphAt ?? 0)) / 12) * size * 0.03 : 0;
  return (
    <div style={{ position: 'relative', width: size, height: size, transform: `translateY(${bob}px)`, ...style }}>
      {/* Paper: fades and shrinks away as the ghost forms. */}
      <div style={{
        position: 'absolute', inset: 0, background: theme.text, borderRadius: 4,
        opacity: 1 - m, transform: `scale(${1 - m * 0.15}) rotate(${m * -4}deg)`,
        boxShadow: `0 ${size * 0.06}px ${size * 0.2}px rgba(0,0,0,0.45)`,
      }} />
      {glow && m > 0 && (
        <div style={{ position: 'absolute', inset: -size * 0.3, background: `radial-gradient(circle, ${theme.accentSoft} 0%, transparent 60%)`, opacity: m }} />
      )}
      {Array.from({ length: 36 }, (_, i) => {
        const r = Math.floor(i / 6), c = i % 6;
        const k = morphAt === undefined ? 0 : interpolate(frame - morphAt - ((r + c) % 6) * 1.5, [0, frames], [0, 1], { ...clamp, easing: ease.expoOut });
        const fromOn = markerBlack(id, r, c);
        const g = GHOST[r][c];
        const toOn = g === 1;
        // Marker cell: black on paper. Ghost cell: `color` (violet by default) with glow; eyes hollow.
        const on = fromOn ? 1 - k + (toOn ? k : 0) : toOn ? k : 0;
        const fill = k < 0.5 ? theme.canvas : g === 1 ? color : 'transparent';
        const lift = Math.sin(k * Math.PI) * -cell * 0.6;
        return (
          <div key={i} style={{
            position: 'absolute', left: quiet + c * cell, top: quiet + r * cell + lift, width: cell + 0.5, height: cell + 0.5,
            background: fill, opacity: on, transform: `scale(${0.85 + 0.15 * on})`,
            boxShadow: k > 0.5 && g === 1 && glow ? `0 0 ${cell * 0.5}px ${theme.accent}` : undefined,
          }} />
        );
      })}
    </div>
  );
};
