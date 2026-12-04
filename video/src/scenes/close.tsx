// Scene 17 (CTA): wordmark + small ArUco → pixel ghost (third use of the motif), the one-line
// promise, and the repo URL on a bone CTA plate, all clear of the facecam zone (x 96–442, y 680–1026).
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { GitFork } from 'lucide-react';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { ease, LightSweep, Reveal, springs, useSpring } from '../kit';
import { GhostMarker } from '../components/GhostMarker';

/** Public repository URL: placeholder until the real one is known. */
export const REPO_URL = 'github.com/your-org/tangible';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const WORD_AT = 4; // wordmark lands (hero overshoot) while the iris opens
const MORPH_AT = 30; // marker → ghost
const LINE_AT = 40;
const PLATE_AT = 72;

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();

  // Slow push-in on the whole group (ambient camera), gentle curve.
  const push = interpolate(frame, [0, 240], [1, 1.04], { ...clamp, easing: ease.gentle });

  const word = useSpring(WORD_AT, springs.hero);
  const wordO = interpolate(frame - WORD_AT, [0, 6], [0, 1], clamp);
  const mark = useSpring(0, springs.precise);

  const plate = useSpring(PLATE_AT, springs.heavy);
  const plateO = interpolate(frame - PLATE_AT, [0, 8], [0, 1], clamp);
  const underline = interpolate(frame - PLATE_AT - 26, [0, 20], [0, 1], { ...clamp, easing: ease.expoOut });

  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `scale(${push}) translateY(-40px)` }}>
        {/* Wordmark + ghost */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 40 }}>
          <div style={{ opacity: mark, transform: `scale(${0.8 + 0.2 * mark}) rotate(${(1 - mark) * -8}deg)`, filter: `blur(${(1 - mark) * 8}px)` }}>
            <GhostMarker id={10} size={150} morphAt={MORPH_AT} frames={24} />
          </div>
          <LightSweep delay={150} frames={24}>
            <div style={{
              fontFamily: theme.fontDisplay, fontWeight: 600, fontSize: 140, lineHeight: 1.05, letterSpacing: theme.tracking(140), color: theme.text,
              opacity: wordO, transform: `translateY(${(1 - word) * 40}px) scale(${0.92 + 0.08 * word})`, filter: `blur(${(1 - Math.min(1, word)) * 8}px)`,
              padding: '0 8px 10px',
            }}>Tangible</div>
          </LightSweep>
        </div>

        {/* One-line promise */}
        <div style={{ marginTop: 34 }}>
          <Reveal text="Paper markers in. High-level events out." size={44} accent={['High-level', 'events']} weight={500} delay={LINE_AT} />
        </div>

        {/* CTA plate */}
        <div style={{
          marginTop: 64, opacity: plateO, transform: `translateY(${(1 - plate) * 30}px) scale(${0.94 + 0.06 * plate})`, filter: `blur(${(1 - plate) * 8}px)`,
        }}>
          <LightSweep delay={PLATE_AT + 20} frames={21} radius={theme.radius.card}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 22, padding: '24px 36px', background: theme.ctaBg, borderRadius: theme.radius.card,
              boxShadow: `0 24px 60px rgba(0,0,0,0.45), 0 0 0 1px ${theme.line}`,
            }}>
              <GitFork size={36} strokeWidth={1.75} color={theme.ctaText} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontFamily: theme.fontBody, fontSize: 22, fontWeight: 500, color: theme.ctaText, opacity: 0.6 }}>Fork the skeleton</div>
                <div style={{ position: 'relative', fontFamily: theme.fontBody, fontSize: 36, fontWeight: 600, color: theme.ctaText, letterSpacing: '-0.01em' }}>
                  {REPO_URL}
                  <div style={{ position: 'absolute', left: 0, bottom: -4, height: 3, width: `${underline * 100}%`, background: theme.accentDeep, borderRadius: 2 }} />
                </div>
              </div>
            </div>
          </LightSweep>
        </div>
      </div>
    </div>
  );
}
