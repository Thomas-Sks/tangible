// Scene 2 · hook-event: apps want a high-level event, not a marker id.
// Hero move: one `liftedFrom` chip lands with hero overshoot, light sweep, then
// the plain sentence rises under it. Payload keys are the real ones from
// packages/core/src/domain/events/types.ts (object, reference, surface).
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { HandGrab } from 'lucide-react';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { ease, springs, stagger, useEnter, LightSweep, Reveal } from '../kit';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const CHIP_AT = 10;
const SENTENCE_AT = 40;
const KEYS_AT = 72;

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Camera: slow push-in over the shot, gentle tilt.
  const push = interpolate(frame, [0, 138], [1, 1.05], { ...clamp, easing: ease.gentle });
  const tiltX = interpolate(frame, [0, 138], [3, -1.5], { ...clamp, easing: ease.gentle });

  // Mid layer: the raw log line, already there, dims and recedes.
  const dim = interpolate(frame, [4, 30], [0.95, 0.35], { ...clamp, easing: ease.smooth });
  const recede = interpolate(frame, [4, 30], [1, 0.86], { ...clamp, easing: ease.smooth });

  // Connector from the raw line down to the event.
  const link = interpolate(frame - 4, [0, 16], [0, 1], { ...clamp, easing: ease.expoOut });

  // Hero: the chip lands with overshoot.
  const hero = spring({ frame: frame - CHIP_AT, fps, config: springs.hero });
  const heroIn = interpolate(frame - CHIP_AT, [0, 6], [0, 1], clamp);
  const heroBlur = interpolate(frame - CHIP_AT, [0, 10], [8, 0], clamp);

  return (
    <AbsoluteFill style={{ perspective: 2000 }}>
      <AbsoluteFill style={{ transform: `scale(${push}) rotateX(${tiltX}deg)`, transformOrigin: '50% 50%' }}>
        {/* Mid: raw detection, dimmed. */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 190, display: 'flex', justifyContent: 'center' }}>
          <div style={{ opacity: dim, transform: `scale(${recede})`, fontFamily: theme.fontBody, fontWeight: 500, fontSize: 48, color: theme.body, fontVariantNumeric: 'tabular-nums', whiteSpace: 'pre' }}>
            <span style={{ color: theme.faint }}>›  </span>marker 7 detected
          </div>
        </div>

        {/* Connector. */}
        <div style={{ position: 'absolute', left: 959, top: 280, width: 2, height: 96 * link, background: theme.muted, opacity: 0.6 }} />
        <div style={{ position: 'absolute', left: 952, top: 368, width: 16, height: 16, borderRadius: 8, background: theme.muted, transform: `scale(${link})`, opacity: link }} />

        {/* Front: the high-level event. */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 400, display: 'flex', justifyContent: 'center' }}>
          <div style={{ opacity: heroIn, transform: `translateY(${(1 - hero) * 60}px) scale(${0.7 + 0.3 * hero})`, filter: `blur(${heroBlur}px)` }}>
            <LightSweep delay={CHIP_AT + 14} frames={21} radius={theme.radius.control * 3}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 26, padding: '22px 44px',
                borderRadius: theme.radius.control * 3, background: theme.accentSoft, boxShadow: `inset 0 0 0 2px ${theme.accent}`,
                fontFamily: theme.fontBody, fontWeight: 500, fontSize: 72, color: theme.text, letterSpacing: '-0.02em',
              }}>
                <HandGrab size={72} strokeWidth={1.5} color={theme.accent} />
                liftedFrom
              </div>
            </LightSweep>
          </div>
        </div>

        {/* Payload keys, landing one by one under the chip. */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 564, display: 'flex', justifyContent: 'center', gap: 16 }}>
          {['object', 'reference', 'surface'].map((k, i) => <Key key={k} text={k} delay={KEYS_AT + stagger(i, 4)} />)}
        </div>

        {/* The plain sentence. */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 650, display: 'flex', justifyContent: 'center' }}>
          <Reveal text="the object was picked up" size={72} accent={['picked', 'up']} delay={SENTENCE_AT} weight={500} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

const Key: React.FC<{ text: string; delay: number }> = ({ text, delay }) => {
  const enter = useEnter(delay, { from: 'below', distance: 24, frames: 9 });
  return (
    <div style={{
      ...enter, padding: '8px 20px', borderRadius: theme.radius.control, background: theme.card, boxShadow: `inset 0 0 0 1px ${theme.line}`,
      fontFamily: theme.fontBody, fontSize: 32, color: theme.muted, fontVariantNumeric: 'tabular-nums',
    }}>{text}</div>
  );
};
