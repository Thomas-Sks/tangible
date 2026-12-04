// Scene 14: Talking Objects demo slot. Plays public/demo-talking.mp4 (45 s, 1350 frames)
// from scene frame 14; placeholder until the file exists. Portrait phone footage:
// set ORIENTATION to 'portrait'.
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { Package, Smartphone } from 'lucide-react';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { ease } from '../kit';
import { DemoSlot, EventChip, type Orientation } from '../components/DemoSlot';

const ORIENTATION: Orientation = 'landscape';
const START = 14; // incoming zoom-through
const FRAMES = 1350; // 45.0 s

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** An object comes within arm's reach of the phone: `focus` lights up, then it leaves. */
const FocusVisual: React.FC = () => {
  const frame = useCurrentFrame();
  const f = frame % 150;
  const toward = interpolate(f, [10, 46], [0, 1], { ...clamp, easing: ease.expoOut });
  const away = interpolate(f, [100, 130], [0, 1], { ...clamp, easing: ease.gentle });
  const pos = toward - away; // 1 = in hand, 0 = on the shelf
  const trackW = 190;
  const reach = 92; // px from the phone that stands for 0.45 m
  const objX = 48 + (1 - pos) * (trackW - 36 - 48); // in hand at 48, on the shelf at the far end
  const inside = objX < reach;
  const lit = interpolate(f, [40, 49, 100, 109], [0, 1, 1, 0], { ...clamp, easing: ease.smooth });
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '18px 18px', borderRadius: theme.radius.card, background: theme.panel, boxShadow: `inset 0 0 0 1px ${theme.line}` }}>
      <div style={{ position: 'relative', width: trackW, height: 64 }}>
        <div style={{ position: 'absolute', left: 0, top: 14 }}>
          <Smartphone size={36} strokeWidth={1.5} color={theme.body} />
        </div>
        {/* reach boundary */}
        <div style={{ position: 'absolute', left: reach, top: 4, width: 0, height: 44, borderLeft: `2px dashed ${inside ? theme.accent : theme.line}` }} />
        <div style={{ position: 'absolute', left: 0, width: reach + 30, top: 46, textAlign: 'center', fontFamily: theme.fontBody, fontSize: 18, color: theme.faint, fontVariantNumeric: 'tabular-nums' }}>0.45 m</div>
        <div style={{ position: 'absolute', left: 18, top: 30, width: reach - 18, height: 2, background: theme.accent, opacity: 0.25 + 0.5 * lit, transformOrigin: 'left', transform: `scaleX(${lit})` }} />
        <div style={{ position: 'absolute', left: objX, top: 12 }}>
          <Package size={36} strokeWidth={1.5} color={lit > 0.5 ? theme.accent : theme.muted} />
        </div>
      </div>
      <EventChip name="focus" lit={lit} />
    </div>
  );
};

export default function Scene(_: SceneProps) {
  return (
    <DemoSlot
      file="demo-talking.mp4"
      appName="Talking Objects"
      startFrame={START}
      frames={FRAMES}
      orientation={ORIENTATION}
      explainer={{
        title: 'Talking Objects',
        points: [
          'Helper prints stickers, pairs the phone once\u00a0(QR)',
          'Phone on a head or chest strap',
          'Speaks only the object in hand: focus within 0.45\u00a0m',
        ],
        cuesS: [2, 12, 26],
        events: ['focus'],
      }}
      visual={<FocusVisual />}
    />
  );
}
