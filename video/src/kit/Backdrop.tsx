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
