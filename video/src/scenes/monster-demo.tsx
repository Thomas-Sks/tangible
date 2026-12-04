// Scene 16: Monster Mash demo slot. Plays public/demo-monster.mp4 (45 s, 1350 frames)
// from scene frame 16; placeholder until the file exists. Portrait phone footage:
// set ORIENTATION to 'portrait'.
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { ease } from '../kit';
import { DemoSlot, EventChip, type Orientation } from '../components/DemoSlot';

const ORIENTATION: Orientation = 'landscape';
const START = 16; // incoming push
const FRAMES = 1350; // 45.0 s

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const Card: React.FC<{ x: number; tilt: number; strong: boolean }> = ({ x, tilt, strong }) => (
  <div style={{
    position: 'absolute', left: x, top: 6, width: 40, height: 56, borderRadius: 6, transform: `rotate(${tilt}deg)`,
    background: strong ? theme.accentSoft : theme.card, boxShadow: `inset 0 0 0 1.5px ${strong ? theme.accent : theme.line}`,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  }}>
    <div style={{ width: 16, height: 16, borderRadius: 3, boxShadow: `inset 0 0 0 1.5px ${strong ? theme.accent : theme.faint}` }} />
  </div>
);

/** Two cards approach (`near` fires), then separate (`apart` fires). */
const NearApartVisual: React.FC = () => {
  const frame = useCurrentFrame();
  const f = frame % 150;
  const close = interpolate(f, [8, 44], [0, 1], { ...clamp, easing: ease.expoOut });
  const open = interpolate(f, [88, 116], [0, 1], { ...clamp, easing: ease.expoOut });
  const k = close - open; // 1 = touching
  const w = 328; // inner width
  const gap = 6 + (1 - k) * 150;
  const leftX = w / 2 - gap / 2 - 40;
  const rightX = w / 2 + gap / 2;
  const near = interpolate(f, [42, 50, 80, 92], [0, 1, 1, 0], { ...clamp, easing: ease.smooth });
  const apart = interpolate(f, [108, 116, 136, 148], [0, 1, 1, 0], { ...clamp, easing: ease.smooth });
  return (
    <div style={{ padding: 18, borderRadius: theme.radius.card, background: theme.panel, boxShadow: `inset 0 0 0 1px ${theme.line}`, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ position: 'relative', width: w, height: 68 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 62, height: 1, background: theme.line }} />
        <Card x={leftX} tilt={-6 + 6 * k} strong={near > 0.5} />
        <Card x={rightX} tilt={6 - 6 * k} strong={near > 0.5} />
      </div>
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
        <EventChip name="near" lit={near} />
        <EventChip name="apart" lit={apart} />
      </div>
    </div>
  );
};

export default function Scene(_: SceneProps) {
  return (
    <DemoSlot
      file="demo-monster.mp4"
      appName="Monster Mash"
      startFrame={START}
      frames={FRAMES}
      orientation={ORIENTATION}
      explainer={{
        title: 'Monster Mash',
        points: [
          'Twist: choose a monster (rotated)',
          'Flip: lock or shield (faceChanged)',
          'Push together: strike (near / apart)',
        ],
        cuesS: [6, 14, 24],
        events: ['rotated', 'faceChanged', 'near', 'apart'],
      }}
      visual={<NearApartVisual />}
    />
  );
}
