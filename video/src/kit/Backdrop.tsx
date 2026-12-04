// One continuous atmosphere under the whole video: drifting aurora shader,
// slow parallax grid, animated grain and a vignette. Never a flat background.
import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ShaderMeshGradient } from '@/components/remocn/shader-mesh-gradient';
import { theme } from '../theme';

export const Backdrop: React.FC<{ intensity?: number }> = ({ intensity = 0.55 }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const drift = frame * 0.15;
  return (
    <AbsoluteFill style={{ background: theme.canvas }}>
      <AbsoluteFill style={{ opacity: intensity }}>
        <ShaderMeshGradient colors={[...theme.aurora]} speed={0.18} distortion={0.7} swirl={0.25} />
      </AbsoluteFill>
      {/* Far layer: a faint grid drifting slower than the content (parallax). */}
      <AbsoluteFill
        style={{
          opacity: 0.07,
          backgroundImage: `linear-gradient(${theme.text} 1px, transparent 1px), linear-gradient(90deg, ${theme.text} 1px, transparent 1px)`,
          backgroundSize: '80px 80px',
          backgroundPosition: `${-drift}px ${-drift * 0.5}px`,
          maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
        }}
      />
      <Fog frame={frame} />
      <Motes frame={frame} width={width} height={height} />
      {/* Vignette keeps the eye in the center and text readable. */}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, transparent 35%, ${theme.canvas} 100%)`, opacity: 0.85 }} />
      <Grain width={width} height={height} />
    </AbsoluteFill>
  );
};

/** Film grain at ~5%, re-seeded every 2 frames so it lives without flicker. */
export const Grain: React.FC<{ width: number; height: number; opacity?: number }> = ({ width, height, opacity = 0.05 }) => {
  const frame = useCurrentFrame();
  const seed = Math.floor(frame / 2) % 50;
  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0, opacity, mixBlendMode: 'overlay', pointerEvents: 'none' }}>
      <filter id={`grain-${seed}`}>
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#grain-${seed})`} />
    </svg>
  );
};

/** Low fog: two wide soft violet banks drifting in opposite directions near the floor. */
const Fog: React.FC<{ frame: number }> = ({ frame }) => (
  <>
    {[0, 1].map((i) => {
      const dir = i ? -1 : 1;
      const x = ((frame * 0.9 * dir) % 1920) + (i ? 600 : -300);
      return (
        <div key={i} style={{
          position: 'absolute', left: x - 900, bottom: -260 + i * 90, width: 2600, height: 520,
          background: `radial-gradient(ellipse at center, ${i ? 'rgba(180, 140, 255, 0.22)' : 'rgba(200, 188, 216, 0.17)'} 0%, transparent 65%)`,
          filter: 'blur(40px)', opacity: 0.9 - i * 0.2,
        }} />
      );
    })}
  </>
);

/** Drifting embers/motes: deterministic positions, slow rise, gentle sway; a few pumpkin ones. */
const Motes: React.FC<{ frame: number; width: number; height: number }> = ({ frame, width, height }) => {
  const rnd = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {Array.from({ length: 46 }, (_, i) => {
        const speed = 0.25 + rnd(i + 1) * 0.6;
        const y = height + 40 - ((rnd(i + 7) * (height + 80) + frame * speed) % (height + 80));
        const x = rnd(i + 3) * width + Math.sin(frame / (40 + rnd(i) * 40) + i) * 18;
        const r = 1.8 + rnd(i + 11) * 2.4;
        const flicker = 0.35 + 0.35 * Math.sin(frame / 9 + i * 1.7);
        const color = i % 9 === 0 ? theme.pumpkin : theme.accent;
        return <circle key={i} cx={x} cy={y} r={r} fill={color} opacity={flicker * 0.9} />;
      })}
    </svg>
  );
};
