// Layers above the scenes: captions, presenter facecam, safe-zone guides.
import React from 'react';
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Video } from '@remotion/media';
import type { Format } from '../types';
import { layouts } from '../layout';
import { theme } from '../theme';
import type { CaptionPage } from '../lib/captions';

export const Captions: React.FC<{ pages: CaptionPage[]; format: Format; facecam: boolean }> = ({ pages, format, facecam }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ms = (frame / fps) * 1000;
  const page = pages.find((p) => ms >= p.startMs && ms < p.endMs);
  if (!page) return null;
  const c = layouts[format].captions({ facecam });
  const fade = Math.min(1, (ms - page.startMs) / 120);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', bottom: c.bottom, left: c.centerX - c.maxWidth / 2, width: c.maxWidth, display: 'flex', justifyContent: 'center' }}>
        <div style={{
          maxWidth: c.maxWidth, padding: c.highlightWord ? '14px 26px' : '12px 26px', borderRadius: theme.radius.card, background: theme.captionBg,
          fontFamily: theme.fontBody, fontWeight: c.highlightWord ? theme.maxWeight : 500, fontSize: c.fontSize, lineHeight: 1.25,
          color: theme.captionText, textAlign: 'center', opacity: fade,
          transform: `translateY(${(1 - fade) * 8}px)`,
        }}>
          {page.tokens.map((tk, i) => {
            const on = c.highlightWord && ms >= tk.fromMs && ms < tk.toMs;
            return <span key={i} style={{ color: on ? theme.accent : undefined }}>{(i ? ' ' : '') + tk.text}</span>;
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Presenter webcam in a circle; shrinks while the product is zoomed. */
export const FaceCam: React.FC<{ format: Format; src?: string; offsetS: number; zoom: number }> = ({ format, src, offsetS, zoom }) => {
  const { fps } = useVideoConfig();
  const f = layouts[format].facecam;
  const k = interpolate(zoom, [1, 1.4], [1, f.shrink], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const d = f.d * k;
  return (
    <div style={{
      position: 'absolute', left: f.x, top: f.y + (f.d - d), width: d, height: d, borderRadius: '50%', overflow: 'hidden',
      boxShadow: `0 16px 50px rgba(0,0,0,0.45), 0 0 0 4px ${theme.card}`, background: theme.card,
    }}>
      {src ? (
        <Video src={staticFile(src)} trimBefore={Math.max(0, Math.round(offsetS * fps))} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: theme.muted, fontFamily: theme.fontBody, fontSize: 22, border: `3px dashed ${theme.line}`, borderRadius: '50%', boxSizing: 'border-box' }}>
          presenter
        </div>
      )}
    </div>
  );
};

/** Debug only: draws the safe area (render with props {"debug": true}). */
export const SafeZones: React.FC<{ format: Format }> = ({ format }) => {
  const s = layouts[format].safe;
  return <div style={{ position: 'absolute', left: s.x, top: s.y, width: s.w, height: s.h, outline: '3px dashed rgba(255,80,80,0.9)' }} />;
};
