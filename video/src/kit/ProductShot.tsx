// The real product: the screen recording in a browser frame (or a bare window),
// zoom-on-click camera, cursor, click ripples, ambient tilt, spotlights, callouts.
import React, { useMemo } from 'react';
import { AbsoluteFill, Easing, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Video } from '@remotion/media';
import type { CaptureEvent, CaptureRange } from '../types';
import type { Rect } from '../layout';
import { theme } from '../theme';
import { cameraAt, cameraTransform, cursorAt, zoomRegions, type Focus } from '../lib/camera';
import { captureTime } from '../lib/timeline';
import { ease, springs, useSpring } from './motion';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export interface Spotlight { atS: number; durationS?: number; rect: { x: number; y: number; w: number; h: number } }
export interface Callout { atS: number; durationS?: number; text: string; target: { x: number; y: number }; side?: 'left' | 'right' }

export const ProductShot: React.FC<{
  capture: CaptureRange;
  rect: Rect; // where the recording sits (content area, excluding the browser bar)
  frame?: boolean; // browser frame with bar (default true)
  fit?: 'contain' | 'cover';
  tilt?: number; // max ambient tilt in degrees (0 = flat)
  zoom?: boolean; // zoom-on-click camera (default true)
  enter?: boolean; // entrance animation (default true)
  spotlights?: Spotlight[];
  callouts?: Callout[];
  radius?: number;
  /** Per-click hold overrides for this scene, keyed by click time in capture seconds (e.g. { 23.36: 0.4 }). */
  holds?: Record<number, number>;
  /** Scripted zooms without a click (e.g. on the sentence the voice talks about). */
  focus?: Focus[];
}> = ({ capture, rect, frame: withFrame = true, fit = 'contain', tilt = 3, zoom = true, enter = true, spotlights = [], callouts = [], radius = theme.radius.card, holds, focus }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cap = capture.data;
  const from = captureTime(cap, capture.from);
  const to = captureTime(cap, capture.to);
  const rate = capture.rate ?? 1;
  const t = from + (f / fps) * rate;
  const events = useMemo(() => (holds ? cap.events.map((e) => {
    if (e.type !== 'click') return e;
    const k = Object.keys(holds).find((h) => Math.abs(Number(h) - e.t) < 0.05);
    return k ? { ...e, hold: holds[Number(k)] } : e;
  }) : cap.events), [cap.events, holds]);
  const regions = useMemo(() => zoomRegions(events, { from, to }, undefined, focus), [events, from, to, focus]);
  const cam = zoom ? cameraAt(t, regions) : { scale: 1, focus: { x: 0.5, y: 0.5 } };

  const bar = withFrame ? 38 : 0;
  const base = fit === 'cover' ? Math.max(rect.w / cap.width, rect.h / cap.height) : Math.min(rect.w / cap.width, rect.h / cap.height);
  const cw = cap.width * base;
  const ch = cap.height * base;
  const tr = cameraTransform({ vw: rect.w, vh: rect.h, cw, ch, scale: cam.scale, focus: cam.focus });

  const sp = useSpring(0, springs.heavy, Math.round(fps * 1.1));
  const inP = enter ? sp : 1;
  // Ambient drift: slow, never fully still; flattens while zoomed so the action reads.
  const flat = interpolate(cam.scale, [1, 1.2], [1, 0.15], clamp);
  const rx = (Math.sin(f / 70) * tilt * 0.6 + (1 - inP) * 12) * flat;
  const ry = Math.cos(f / 90) * tilt * flat;

  const spot = spotlights.find((s) => t >= s.atS && t < s.atS + (s.durationS ?? 1.6));
  const spotK = spot ? Math.min(1, (t - spot.atS) / 0.3, (spot.atS + (spot.durationS ?? 1.6) - t) / 0.3) : 0;

  const video = (
    <Video src={staticFile(`${capture.dir}/${cap.video}`)} trimBefore={Math.round(from * fps)} playbackRate={rate} muted style={{ width: '100%', height: '100%', display: 'block' }} />
  );

  return (
    <div style={{ position: 'absolute', left: rect.x, top: rect.y - bar, width: rect.w, height: rect.h + bar, perspective: 2200 }}>
      <div style={{
        width: '100%', height: '100%', transformStyle: 'preserve-3d',
        transform: `translateY(${(1 - inP) * 80}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${0.94 + 0.06 * inP})`,
        opacity: interpolate(inP, [0, 0.35], [0, 1], clamp), filter: `blur(${(1 - Math.min(1, inP * 1.6)) * 8}px)`,
        borderRadius: radius, overflow: 'hidden', background: theme.card,
        boxShadow: `0 50px 120px rgba(0,0,0,0.55), 0 0 0 1px ${theme.line}`,
      }}>
        {withFrame && (
          <div style={{ height: bar, display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', background: theme.panel, borderBottom: `1px solid ${theme.line}` }}>
            {[0, 1, 2].map((i) => <div key={i} style={{ width: 11, height: 11, borderRadius: 6, background: theme.elevated }} />)}
          </div>
        )}
        <div style={{ position: 'relative', width: rect.w, height: rect.h, overflow: 'hidden', background: theme.card }}>
          <div style={{ position: 'absolute', width: cw, height: ch, left: 0, top: 0, ...tr }}>
            {video}
            <Pointer t={t} events={cap.events} scale={cam.scale} />
            {spot && <SpotOverlay rect={spot.rect} k={spotK} />}
            {callouts.map((c) => <CalloutPin key={c.text} c={c} t={t} scale={cam.scale} />)}
          </div>
        </div>
      </div>
    </div>
  );
};

/** Cursor and click ripple in recording coordinates (they zoom with the product). */
const Pointer: React.FC<{ t: number; events: CaptureEvent[]; scale: number }> = ({ t, events, scale }) => {
  const c = cursorAt(t, events);
  const clicks = events.filter((e) => e.type === 'click' && t >= e.t && t - e.t < 0.6) as { t: number; x: number; y: number }[];
  const pressed = events.some((e) => e.type === 'click' && t >= e.t - 0.05 && t - e.t < 0.12);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {clicks.map((e) => {
        const k = (t - e.t) / 0.6;
        return (
          <div key={e.t} style={{
            position: 'absolute', left: `${e.x * 100}%`, top: `${e.y * 100}%`, width: 64, height: 64, marginLeft: -32, marginTop: -32,
            borderRadius: '50%', border: `3px solid ${theme.accent}`, background: theme.accentSoft,
            transform: `scale(${(0.3 + Easing.out(Easing.cubic)(k)) / scale})`, opacity: 1 - k,
          }} />
        );
      })}
      <svg width="30" height="30" viewBox="0 0 24 24" style={{ position: 'absolute', left: `${c.x * 100}%`, top: `${c.y * 100}%`, marginLeft: -5, marginTop: -3, transform: `scale(${(pressed ? 0.85 : 1) / scale})`, transformOrigin: '5px 3px', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.4))' }}>
        <path d="M5 3l14 8-6.5 1.5L9.5 19z" fill="#0d0d12" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </AbsoluteFill>
  );
};

/** Dims everything except a region, which is outlined in the accent. */
const SpotOverlay: React.FC<{ rect: Spotlight['rect']; k: number }> = ({ rect, k }) => {
  const e = ease.expoOut(Math.max(0, k));
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div style={{
        position: 'absolute', left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%`,
        borderRadius: 8, boxShadow: `0 0 0 9999px rgba(8,8,10,${0.62 * e}), 0 0 0 ${3 * e}px ${theme.accent}`,
        transform: `scale(${1 + 0.02 * e})`,
      }} />
    </AbsoluteFill>
  );
};

/** A label pinned to a point of the recording, with a short leader. */
const CalloutPin: React.FC<{ c: Callout; t: number; scale: number }> = ({ c, t, scale }) => {
  const dur = c.durationS ?? 2.4;
  if (t < c.atS || t > c.atS + dur) return null;
  const local = t - c.atS;
  const k = Math.min(1, local / 0.35, (dur - local) / 0.3);
  const e = ease.expoOut(Math.max(0, k));
  const left = c.side ? c.side === 'left' : c.target.x > 0.6; // label on the side with more room unless set
  return (
    <div style={{ position: 'absolute', left: `${c.target.x * 100}%`, top: `${c.target.y * 100}%`, pointerEvents: 'none', transform: `scale(${1 / scale})`, transformOrigin: '0 0' }}>
      <div style={{ position: 'absolute', width: 14, height: 14, marginLeft: -7, marginTop: -7, borderRadius: 7, background: theme.accent, boxShadow: `0 0 0 ${8 * e}px ${theme.accentSoft}` }} />
      <div style={{ position: 'absolute', top: -1, [left ? 'right' : 'left']: 14, width: 60 * e, height: 2, background: theme.accent } as React.CSSProperties} />
      <div style={{
        position: 'absolute', top: -26, [left ? 'right' : 'left']: 80, whiteSpace: 'nowrap', opacity: e, filter: `blur(${(1 - e) * 6}px)`,
        transform: `translateX(${(1 - e) * (left ? 16 : -16)}px)`, padding: '12px 20px', borderRadius: theme.radius.card, background: theme.panel,
        boxShadow: `inset 0 0 0 1px ${theme.accent}, 0 20px 50px rgba(0,0,0,0.5)`, fontFamily: theme.fontBody, fontWeight: 500, fontSize: 28, color: theme.text,
      } as React.CSSProperties}>{c.text}</div>
    </div>
  );
};
