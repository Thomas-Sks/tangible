// Demo slot: the user's own app recording (public/<file>) in a device frame,
// played untouched for `frames` frames from `startFrame`, first frame held
// before it and last frame held after it (transitions only cover held frames).
// When the file is missing, an animated placeholder with a 45 s progress bar
// fills the same frame. An explainer panel sits beside it, bullets landing on cues.
import React from 'react';
import { Freeze, Sequence, getStaticFiles, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Video } from '@remotion/media';
import { Play } from 'lucide-react';
import { theme } from '../theme';
import { layouts, type Rect } from '../layout';
import { ease, springs, useSpring } from '../kit';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export type Orientation = 'landscape' | 'portrait';

/** Geometry from spec.md (LAYOUT): frame right of the facecam column, panel above it. */
const geometry = (orientation: Orientation) => {
  const L = layouts.landscape;
  const right = L.safe.x + L.safe.w; // 1824
  if (orientation === 'portrait') {
    // Phone-shaped card centred at x 1160, height 920; explainer widens to x 96–760.
    const h = 920;
    const bezel = 14;
    const screenH = h - bezel * 2;
    const screenW = Math.round((screenH * 9) / 16);
    const w = screenW + bezel * 2;
    return {
      device: { x: 1160 - w / 2, y: (L.height - h) / 2, w, h } as Rect,
      screen: { x: bezel, y: bezel, w: screenW, h: screenH } as Rect,
      bar: 0,
      panel: { x: L.safe.x, y: 96, w: 760 - L.safe.x, h: 640 - 96 } as Rect,
    };
  }
  // Browser frame x 500–1824 (1324 px), 16:9 content under a 40 px bar, centred vertically.
  const x = 500;
  const w = right - x;
  const contentH = Math.round((w * 9) / 16);
  const bar = 40;
  const h = contentH + bar;
  return {
    device: { x, y: Math.round((L.height - h) / 2), w, h } as Rect,
    screen: { x: 0, y: bar, w, h: contentH } as Rect,
    bar,
    panel: { x: L.safe.x, y: 96, w: 460 - L.safe.x, h: 640 - 96 } as Rect,
  };
};

export interface DemoSlotProps {
  /** File name inside public/, e.g. 'demo-talking.mp4'. */
  file: string;
  appName: string;
  /** Scene frame where the footage starts (incoming transition length). */
  startFrame: number;
  /** Footage length in frames (1350 = 45 s). */
  frames: number;
  orientation?: Orientation;
  explainer: {
    title: string;
    points: string[];
    /** Footage-relative seconds at which each bullet lands. */
    cuesS: number[];
    /** Words rendered as event names (accent, code style). */
    events?: string[];
  };
  /** Small animated visual under the bullets (receives the scene frame). */
  visual?: React.ReactNode;
}

export const DemoSlot: React.FC<DemoSlotProps> = ({ file, appName, startFrame, frames, orientation = 'landscape', explainer, visual }) => {
  const frame = useCurrentFrame();
  const g = geometry(orientation);
  const exists = getStaticFiles().some((f) => f.name === file);

  // Heavy spring entrance (18 frames) + reduced ambient tilt (1.5°, 240-frame period).
  const inP = useSpring(0, springs.heavy, 18);
  const phase = (frame / 240) * Math.PI * 2;
  const rx = Math.sin(phase) * 1.5;
  const ry = Math.cos(phase) * 1.5;
  const portrait = orientation === 'portrait';
  const radius = portrait ? 44 : theme.radius.card;

  const screen = exists
    ? <Footage file={file} startFrame={startFrame} frames={frames} />
    : <Placeholder file={file} appName={appName} startFrame={startFrame} frames={frames} portrait={portrait} />;

  return (
    <>
      <div style={{ position: 'absolute', left: g.device.x, top: g.device.y, width: g.device.w, height: g.device.h, perspective: 2200 }}>
        <div style={{
          width: '100%', height: '100%', position: 'relative',
          transform: `translateY(${(1 - inP) * 60}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${0.94 + 0.06 * inP})`,
          opacity: interpolate(inP, [0, 0.35], [0, 1], clamp), filter: `blur(${(1 - Math.min(1, inP * 1.6)) * 8}px)`,
          borderRadius: radius, overflow: 'hidden', background: portrait ? theme.panel : theme.card,
          boxShadow: `0 50px 120px rgba(0,0,0,0.55), 0 0 0 1px ${theme.line}`,
        }}>
          {g.bar > 0 && (
            <div style={{ height: g.bar, display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', background: theme.panel, borderBottom: `1px solid ${theme.line}` }}>
              {[0, 1, 2].map((i) => <div key={i} style={{ width: 11, height: 11, borderRadius: 6, background: theme.elevated }} />)}
              <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                <div style={{ padding: '4px 18px', borderRadius: theme.radius.control * 2, background: theme.card, fontFamily: theme.fontBody, fontSize: 16, color: theme.faint }}>{appName}</div>
              </div>
              <div style={{ width: 49 }} />
            </div>
          )}
          <div style={{
            position: 'absolute', left: g.screen.x, top: g.screen.y, width: g.screen.w, height: g.screen.h, overflow: 'hidden',
            background: theme.canvas, borderRadius: portrait ? radius - 14 : 0,
          }}>
            {screen}
          </div>
          {portrait && (
            <div style={{ position: 'absolute', top: 26, left: '50%', width: 90, height: 24, marginLeft: -45, borderRadius: 12, background: theme.panel }} />
          )}
        </div>
      </div>
      <Explainer rect={g.panel} startFrame={startFrame} {...explainer} visual={visual} />
    </>
  );
};

/** The user's clip at rate 1 with its own audio; first/last frames held (muted) around it. */
const Footage: React.FC<{ file: string; startFrame: number; frames: number }> = ({ file, startFrame, frames }) => {
  const { durationInFrames } = useVideoConfig();
  const src = staticFile(file);
  const style: React.CSSProperties = { width: '100%', height: '100%', display: 'block' };
  const tail = durationInFrames - startFrame - frames;
  return (
    <>
      {startFrame > 0 && (
        <Sequence durationInFrames={startFrame} layout="none">
          <Freeze frame={0}><Video src={src} muted objectFit="contain" style={style} /></Freeze>
        </Sequence>
      )}
      <Sequence from={startFrame} durationInFrames={frames} layout="none">
        <Video src={src} objectFit="contain" style={style} />
      </Sequence>
      {tail > 0 && (
        <Sequence from={startFrame + frames} durationInFrames={tail} layout="none">
          <Freeze frame={frames - 1}><Video src={src} muted objectFit="contain" style={style} /></Freeze>
        </Sequence>
      )}
    </>
  );
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Night card shown until public/<file> exists: shimmer, app name, file path, 45 s progress. */
const Placeholder: React.FC<{ file: string; appName: string; startFrame: number; frames: number; portrait: boolean }> = ({ file, appName, startFrame, frames, portrait }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(frame - startFrame, [0, frames], [0, 1], clamp);
  const shimmer = ((frame % 120) / 120) * 160 - 30; // diagonal band sweeping every 4 s
  const pulse = 0.5 + 0.5 * Math.sin((frame / 60) * Math.PI);
  const pad = portrait ? 36 : 64;
  return (
    <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at 50% 40%, ${theme.card} 0%, ${theme.panel} 70%)` }}>
      <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(115deg, transparent ${shimmer - 14}%, ${theme.accentSoft} ${shimmer}%, transparent ${shimmer + 14}%)`, opacity: 0.7 }} />
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: portrait ? 22 : 26, padding: pad, textAlign: 'center' }}>
        <div style={{
          width: 96, height: 96, borderRadius: 48, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: theme.accentSoft, boxShadow: `0 0 0 1px ${theme.accent}, 0 0 0 ${10 + pulse * 10}px rgba(180, 140, 255, ${0.12 * (1 - pulse)})`,
        }}>
          <Play size={40} strokeWidth={1.5} color={theme.accent} style={{ marginLeft: 6 }} />
        </div>
        <div style={{ fontFamily: theme.fontDisplay, fontWeight: 600, fontSize: portrait ? 52 : 72, letterSpacing: theme.tracking(72), color: theme.text, lineHeight: 1.05 }}>{appName}</div>
        <div style={{ fontFamily: theme.fontBody, fontSize: portrait ? 22 : 28, color: theme.muted }}>
          Demo video: <span style={{ color: theme.body, fontVariantNumeric: 'tabular-nums' }}>public/{file}</span>
        </div>
      </div>
      <div style={{ position: 'absolute', left: pad, right: pad, bottom: portrait ? 48 : 44, display: 'flex', alignItems: 'center', gap: 18, fontFamily: theme.fontBody, fontSize: 22, color: theme.muted, fontVariantNumeric: 'tabular-nums' }}>
        <span>{mmss(p * (frames / fps))}</span>
        <div style={{ flex: 1, height: 4, borderRadius: 2, background: theme.line, overflow: 'hidden' }}>
          <div style={{ width: `${p * 100}%`, height: '100%', background: theme.accent }} />
        </div>
        <span>{mmss(frames / fps)}</span>
      </div>
    </div>
  );
};

/** Title + bullets landing on cue times (footage-relative seconds) + the small visual. */
const Explainer: React.FC<DemoSlotProps['explainer'] & { rect: Rect; startFrame: number; visual?: React.ReactNode }> = ({ rect, startFrame, title, points, cuesS, events = [], visual }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = interpolate(frame - 4, [0, 14], [0, 1], { ...clamp, easing: ease.expoOut });
  const vis = interpolate(frame - startFrame - 20, [0, 18], [0, 1], { ...clamp, easing: ease.expoOut });
  const cueFrames = cuesS.map((s) => startFrame + Math.round(s * fps));
  const active = cueFrames.filter((c) => frame >= c).length - 1;
  return (
    <div style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, display: 'flex', flexDirection: 'column', gap: 30 }}>
      <div style={{ overflow: 'hidden', paddingBottom: 6 }}>
        <div style={{
          fontFamily: theme.fontDisplay, fontWeight: 600, fontSize: 44, letterSpacing: theme.tracking(44), color: theme.text, lineHeight: 1.05,
          transform: `translateY(${(1 - t) * 105}%)`, opacity: t, filter: `blur(${(1 - t) * 6}px)`,
        }}>{title}</div>
        <div style={{ marginTop: 14, height: 2, width: 56 * t, background: theme.accent }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        {points.map((text, i) => (
          <Point key={i} text={text} at={cueFrames[i] ?? startFrame} state={i === active ? 'active' : i < active ? 'past' : 'future'} events={events} />
        ))}
      </div>
      {visual && (
        <div style={{ marginTop: 'auto', opacity: vis, transform: `translateY(${(1 - vis) * 24}px)`, filter: `blur(${(1 - vis) * 8}px)` }}>{visual}</div>
      )}
    </div>
  );
};

const Point: React.FC<{ text: string; at: number; state: 'active' | 'past' | 'future'; events: string[] }> = ({ text, at, state, events }) => {
  const frame = useCurrentFrame();
  const k = interpolate(frame - at, [0, 12], [0, 1], { ...clamp, easing: ease.expoOut });
  const o = interpolate(frame - at, [0, 4], [0, 1], clamp);
  const lit = state === 'active';
  const words = text.split(/(\s+)/);
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', opacity: o, transform: `translateX(${(1 - k) * -30}px)`, filter: `blur(${(1 - k) * 8}px)` }}>
      <div style={{ flex: 'none', marginTop: 12, width: 10, height: 10, borderRadius: 5, background: lit ? theme.accent : theme.faint, boxShadow: lit ? `0 0 0 6px ${theme.accentSoft}` : undefined }} />
      <div style={{ fontFamily: theme.fontBody, fontSize: 28, lineHeight: 1.28, color: lit ? theme.text : theme.body }}>
        {words.map((w, i) => {
          const core = w.replace(/[^\p{L}\p{N}]/gu, '');
          if (!events.includes(core)) return <React.Fragment key={i}>{w}</React.Fragment>;
          const [pre, post] = w.split(core);
          return (
            <React.Fragment key={i}>
              {pre}
              <span style={{ color: theme.accent, fontWeight: 500, background: theme.accentSoft, borderRadius: theme.radius.control, padding: '0 6px' }}>{core}</span>
              {post}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

/** Event chip that lights up (0 = idle, 1 = fired). */
export const EventChip: React.FC<{ name: string; lit: number }> = ({ name, lit }) => (
  <div style={{
    display: 'inline-flex', alignItems: 'center', gap: 10, padding: '8px 16px', borderRadius: theme.radius.control * 2,
    background: lit > 0.01 ? theme.accentSoft : theme.card,
    boxShadow: `inset 0 0 0 1px ${lit > 0.5 ? theme.accent : theme.line}, 0 0 ${lit * 28}px rgba(180, 140, 255, ${0.45 * lit})`,
    fontFamily: theme.fontBody, fontWeight: 500, fontSize: 28, color: lit > 0.5 ? theme.text : theme.muted, transform: `scale(${1 + 0.06 * lit})`,
  }}>
    <div style={{ width: 10, height: 10, borderRadius: 5, background: lit > 0.5 ? theme.accent : theme.faint }} />
    {name}
  </div>
);
