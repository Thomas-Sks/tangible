// Iris for transparent scenes: the incoming scene opens in a circle AND the
// outgoing scene is cut out of that same circle, so the two never overlap
// (Remotion's iris leaves the outgoing scene whole, which reads as a double
// exposure when scenes share one backdrop). A thin accent ring marks the edge.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { TransitionPresentation, TransitionPresentationComponentProps } from '@remotion/transitions';
import { theme } from '../theme';

type Props = { width: number; height: number; x?: number; y?: number };

const IrisMask: React.FC<TransitionPresentationComponentProps<Props>> = ({ children, presentationDirection, presentationProgress, passedProps }) => {
  const { width, height, x = 0.5, y = 0.5 } = passedProps;
  const cx = x * width, cy = y * height;
  // Radius that reaches the farthest corner from the centre point.
  const max = Math.max(...[[0, 0], [width, 0], [0, height], [width, height]].map(([px, py]) => Math.hypot(px - cx, py - cy)));
  const r = max * presentationProgress;
  if (presentationDirection === 'exiting') {
    const mask = `radial-gradient(circle ${r}px at ${cx}px ${cy}px, transparent ${Math.max(0, r - 1)}px, black ${r}px)`;
    return <AbsoluteFill style={{ WebkitMaskImage: mask, maskImage: mask }}>{children}</AbsoluteFill>;
  }
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `circle(${r}px at ${cx}px ${cy}px)` }}>{children}</AbsoluteFill>
      {presentationProgress < 1 && (
        <div style={{
          position: 'absolute', left: cx - r, top: cy - r, width: r * 2, height: r * 2, borderRadius: '50%',
          boxShadow: `0 0 0 2px ${theme.accent}, 0 0 40px 6px ${theme.accentSoft}`, opacity: 1 - presentationProgress * 0.6, pointerEvents: 'none',
        }} />
      )}
    </AbsoluteFill>
  );
};

export const irisMask = (props: Props): TransitionPresentation<Props> => ({ component: IrisMask, props });
