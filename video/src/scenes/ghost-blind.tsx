// Scene 12 (climax): punch-in on the volume knob card. The real ghost-volume-knob fixture replays,
// the knob steps in 30° notches (+1 +1 +1 −1 −1, the scene's `check`), then "0 core changes".
// Facts: README "Known limits / Ghost history" (written blind by an independent agent, passed without
// any change); fixtures/scenes/ghost-volume-knob.ts (30° step threshold, expected steps and timings).
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { Check } from 'lucide-react';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { layouts } from '../layout';
import { ease, LightSweep, Reveal, springs, useEnter, useSpring } from '../kit';
import { FixtureView, fitBox, markerCenter, type ViewBox } from '../components/FixtureView';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const FIXTURE = 'volume-knob';
// Fixture clock: 1.5x, fixture 1.0 s at scene frame 12.
const T0_MS = 1000;
const T0_F = 12;
const MS_PER_F = 50;
const msAt = (f: number) => Math.min(9500, Math.max(0, T0_MS + (f - T0_F) * MS_PER_F));
const fOf = (ms: number) => T0_F + (ms - T0_MS) / MS_PER_F;
// Expected steps (ghost-volume-knob `expect`): one per 30° turn.
const STEPS = [{ ms: 2000, d: 1 }, { ms: 3000, d: 1 }, { ms: 4000, d: 1 }, { ms: 5800, d: -1 }, { ms: 6100, d: -1 }];
const PASS = 120; // 4.0 s: "passed" (ding cue in the storyboard)

// Geometry (16:9): text column left above the facecam zone, knob card right.
const CARD = { x: 820, y: 150, w: 1004 };
const PAD = 18;
const VIEW_W = CARD.w - PAD * 2;
const VIEW_H = Math.round((VIEW_W * 9) / 16);
const CROP: ViewBox = { x: 467, y: 253, w: 380, h: 214 };

const lerpBox = (a: ViewBox, b: ViewBox, t: number): ViewBox => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t });

const StepPill: React.FC<{ label: string; at: number }> = ({ label, at }) => {
  const frame = useCurrentFrame();
  const on = frame >= at;
  const pop = interpolate(frame - at, [0, 4, 12], [1, 1.14, 1], clamp);
  return (
    <div style={{
      height: 52, minWidth: 68, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 12px',
      borderRadius: theme.radius.control * 2, fontFamily: theme.fontBody, fontSize: 28, fontWeight: 500, fontVariantNumeric: 'tabular-nums',
      background: on ? theme.accentSoft : theme.panel, color: on ? theme.text : theme.faint,
      boxShadow: `inset 0 0 0 1px ${on ? theme.accent : theme.line}`, transform: `scale(${pop})`,
    }}>{label}</div>
  );
};

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();
  const L = layouts.landscape;
  const t = msAt(frame);

  // Hero: punch-in from the rail's framing to the knob (dramatic, 26 frames).
  const punch = interpolate(frame, [0, 26], [0, 1], { ...clamp, easing: ease.dramatic });
  const vb = lerpBox(fitBox(FIXTURE), CROP, punch);
  const card = useSpring(0, springs.heavy);
  const tiltX = 3 + Math.sin((frame / 240) * Math.PI * 2) * 3;
  const tiltY = -6 + Math.cos((frame / 240) * Math.PI * 2) * 4;

  // Notch dial: level = sum of the steps already fired; pointer springs to each notch.
  let angle = 0;
  let level = 0;
  STEPS.forEach((s) => {
    const at = fOf(s.ms);
    if (frame >= at) level += s.d;
    angle += s.d * 30 * interpolate(frame - at, [0, 8], [0, 1], { ...clamp, easing: ease.expoOut });
  });
  const c = markerCenter(FIXTURE, t, 1) ?? { x: 733, y: 385 };
  const cx = ((c.x - vb.x) / vb.w) * VIEW_W;
  const cy = ((c.y - vb.y) / vb.h) * VIEW_H;
  const ringR = (72 / vb.w) * VIEW_W;
  const ringO = interpolate(frame, [18, 32], [0, 1], clamp);

  // Climax: "0" core changes, hero overshoot, the scene's one pumpkin element.
  const zero = useSpring(PASS + 2, springs.hero);
  const zeroO = interpolate(frame - PASS - 2, [0, 5], [0, 1], clamp);
  const label = useEnter(PASS + 8, { from: 'left', distance: 24 });
  const sub = useEnter(22, { from: 'below', distance: 24 });
  const src = useEnter(PASS + 22, { from: 'below', distance: 16 });
  const passed = useEnter(PASS, { from: 'scale', frames: 14 });
  const ringFlash = interpolate(frame - PASS, [0, 6, 30], [0, 1, 0], clamp);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {/* Front: headline, counter, source */}
      <div style={{ position: 'absolute', left: L.safe.x, top: 150, width: 680 }}>
        <Reveal text="Written blind." size={72} align="left" delay={4} />
        <div style={{ height: 8 }} />
        <Reveal text="Passed unchanged." size={72} accent={['Passed']} align="left" delay={PASS - 4} />
        <div style={{ ...sub, position: 'absolute', top: 186, fontFamily: theme.fontBody, fontSize: 28, color: theme.muted, opacity: (sub.opacity as number) * (frame < PASS - 6 ? 1 : 0) }}>
          {frame < PASS - 6 ? 'By a separate agent, from the public docs' : ''}
        </div>
        <div style={{ marginTop: 40, display: 'flex', alignItems: 'center', gap: 28, height: 200 }}>
          <LightSweep delay={PASS + 22} frames={21}>
            <div style={{
              fontFamily: theme.fontDisplay, fontWeight: 600, fontSize: 180, lineHeight: 1, letterSpacing: theme.tracking(180), color: theme.pumpkin,
              fontVariantNumeric: 'tabular-nums', opacity: zeroO, transform: `scale(${0.6 + 0.4 * zero})`, filter: `blur(${(1 - Math.min(1, zero)) * 8}px)`,
              padding: '0 12px',
            }}>0</div>
          </LightSweep>
          <div style={{ ...label, fontFamily: theme.fontDisplay, fontWeight: 500, fontSize: 44, lineHeight: 1.1, letterSpacing: theme.tracking(44), color: theme.text }}>
            core<br />changes
          </div>
        </div>
        <div style={{ ...src, marginTop: 34, fontFamily: theme.fontBody, fontSize: 22, color: theme.faint }}>README · Known limits · ghost-volume-knob</div>
      </div>

      {/* Mid: the volume knob card */}
      <div style={{ position: 'absolute', inset: 0, perspective: 2000, perspectiveOrigin: '70% 45%' }}>
        <div style={{
          position: 'absolute', left: CARD.x, top: CARD.y, width: CARD.w, padding: PAD, boxSizing: 'border-box',
          background: theme.panel, borderRadius: theme.radius.card, boxShadow: `inset 0 0 0 1px ${theme.line}, 0 40px 80px rgba(0,0,0,0.4)`,
          transform: `rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale(${0.9 + 0.1 * card})`, transformOrigin: '50% 50%',
          opacity: interpolate(frame, [0, 4], [0.6, 1], clamp),
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, height: 44, marginBottom: 14 }}>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 600, fontSize: 32, letterSpacing: theme.tracking(32), color: theme.text }}>Volume knob</div>
            <div style={{ fontFamily: theme.fontBody, fontSize: 22, color: theme.muted }}>front · 45° to the side</div>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
              {frame < PASS ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontFamily: theme.fontBody, fontSize: 22, color: theme.muted }}>
                  <span style={{ width: 10, height: 10, borderRadius: 10, background: theme.accent, opacity: 0.4 + 0.6 * Math.abs(Math.sin(frame / 6)) }} />
                  replay test
                </div>
              ) : (
                <div style={{
                  ...passed, display: 'flex', alignItems: 'center', gap: 8, height: 44, padding: '0 14px', borderRadius: theme.radius.control * 2,
                  background: theme.accentSoft, boxShadow: `inset 0 0 0 1px ${theme.accent}, 0 0 ${24 * ringFlash}px ${theme.accent}`,
                  fontFamily: theme.fontBody, fontSize: 26, fontWeight: 500, color: theme.text,
                }}>
                  <Check size={24} strokeWidth={2} color={theme.accent} /> passed
                </div>
              )}
            </div>
          </div>
          <FixtureView name={FIXTURE} tMs={t} width={VIEW_W} height={VIEW_H} references={[10]} highlight={[1]} viewBox={vb}>
            <svg width={VIEW_W} height={VIEW_H} style={{ position: 'absolute', inset: 0, opacity: ringO }}>
              <circle cx={cx} cy={cy} r={ringR} fill="none" stroke={theme.line} strokeWidth={2} />
              {Array.from({ length: 12 }, (_, k) => {
                const a = ((k * 30 - 90) * Math.PI) / 180;
                const lit = k >= 1 && k <= level;
                return (
                  <line key={k} x1={cx + Math.cos(a) * (ringR - 10)} y1={cy + Math.sin(a) * (ringR - 10)} x2={cx + Math.cos(a) * (ringR + 14)} y2={cy + Math.sin(a) * (ringR + 14)}
                    stroke={lit ? theme.accent : k === 0 ? theme.body : theme.faint} strokeWidth={lit ? 5 : 3} strokeLinecap="round" />
                );
              })}
              {(() => {
                const a = ((angle - 90) * Math.PI) / 180;
                return (
                  <g>
                    <line x1={cx} y1={cy} x2={cx + Math.cos(a) * (ringR + 30)} y2={cy + Math.sin(a) * (ringR + 30)} stroke={theme.accent} strokeWidth={3} strokeLinecap="round" />
                    <circle cx={cx + Math.cos(a) * (ringR + 30)} cy={cy + Math.sin(a) * (ringR + 30)} r={8} fill={theme.accent} />
                  </g>
                );
              })()}
            </svg>
            <div style={{ position: 'absolute', left: 16, bottom: 12, fontFamily: theme.fontBody, fontSize: 22, color: theme.faint, fontVariantNumeric: 'tabular-nums' }}>
              {`replay ${(t / 1000).toFixed(1)} s`}
            </div>
            <div style={{ position: 'absolute', right: 16, bottom: 12, fontFamily: theme.fontBody, fontSize: 22, color: theme.muted }}>one step = 30°</div>
          </FixtureView>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 16 }}>
            <div style={{ fontFamily: theme.fontBody, fontSize: 28, fontWeight: 500, color: theme.text, marginRight: 8 }}>rotated</div>
            {STEPS.map((s, k) => <StepPill key={k} label={s.d > 0 ? '+1' : '−1'} at={fOf(s.ms)} />)}
          </div>
        </div>
      </div>
    </div>
  );
}
