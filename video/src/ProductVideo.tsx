// Assembles a format: continuous backdrop, scenes with their transitions,
// sound cues, then facecam and captions on top.
import React, { useMemo } from 'react';
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig, interpolate } from 'remotion';
import { Audio } from '@remotion/media';
import { TransitionSeries, linearTiming } from '@remotion/transitions';
import { whoosh, whip, mouseClick, uiSwitch, ding } from '@remotion/sfx';
import type { Format, SfxKind, Storyboard } from './types';
import { theme } from './theme';
import { placeScenes, captureTime, type Placed } from './lib/timeline';
import { cameraAt, zoomRegions } from './lib/camera';
import { paginate, scriptCaptions } from './lib/captions';
import { layouts } from './layout';
import { Backdrop } from './kit/Backdrop';
import { makeTransition } from './kit/transitions';
import { scenes as registry } from './scenes';
import { Captions, FaceCam, SafeZones } from './components/Overlays';

export type ProductVideoProps = { storyboard: Storyboard; format: Format; debug?: boolean };

const SFX: Record<SfxKind, string> = { whoosh, whip, click: mouseClick, switch: uiSwitch, ding };

export const ProductVideo: React.FC<ProductVideoProps> = ({ storyboard, format, debug = false }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const specs = storyboard.scenes[format];
  const { placed } = useMemo(() => placeScenes(specs, fps), [specs, fps]);
  const facecam = storyboard.facecam.reserve || !!storyboard.facecam.src;
  const pages = useMemo(() => {
    const L = layouts[format].captions({ facecam });
    if (storyboard.captions === 'none') return [];
    const shift = (storyboard.facecam.offsetS ?? 0) * 1000;
    const words = storyboard.captions === 'script'
      ? scriptCaptions(placed, fps)
      : storyboard.captions.transcript.map((c) => ({ ...c, startMs: c.startMs - shift, endMs: c.endMs - shift }));
    return paginate(words, L.maxChars);
  }, [storyboard.captions, storyboard.facecam.offsetS, placed, fps, format, facecam]);
  const cues = useMemo(() => soundCues(placed, storyboard, fps), [placed, storyboard, fps]);

  return (
    <AbsoluteFill style={{ background: theme.canvas }}>
      <Backdrop />
      <TransitionSeries>
        {placed.map((p, i) => {
          const Scene = registry[p.spec.id] ?? Missing(p.spec.id);
          return (
            <React.Fragment key={p.spec.id}>
              {i > 0 && p.inFrames > 0 && (
                <TransitionSeries.Transition presentation={makeTransition(p.spec.transition, width, height)} timing={linearTiming({ durationInFrames: p.inFrames })} />
              )}
              <TransitionSeries.Sequence durationInFrames={p.frames}>
                <Scene spec={p.spec} format={format} facecam={facecam} />
              </TransitionSeries.Sequence>
            </React.Fragment>
          );
        })}
      </TransitionSeries>
      {cues.map((c, i) => (
        <Sequence key={i} from={Math.max(0, c.frame)} durationInFrames={fps * 2} layout="none">
          <Audio src={c.src} volume={c.volume} />
        </Sequence>
      ))}
      {storyboard.music && (
        <Audio src={staticFile(storyboard.music.src)} volume={(f) => (storyboard.music!.volume ?? 0.12) * interpolate(f, [0, fps], [0, 1], { extrapolateRight: 'clamp' })} />
      )}
      {(storyboard.facecam.src || debug) && facecam && (
        <FaceCam format={format} src={storyboard.facecam.src} offsetS={storyboard.facecam.offsetS ?? 0} zoom={zoomAt(frame, placed, fps)} />
      )}
      <Captions pages={pages} format={format} facecam={facecam} />
      {debug && <SafeZones format={format} />}
    </AbsoluteFill>
  );
};

/** Whoosh into each transition, click on each product click, plus per-scene cues. */
function soundCues(placed: Placed[], sb: Storyboard, fps: number) {
  const out: { frame: number; src: string; volume: number }[] = [];
  const v = sb.sound.volume;
  placed.forEach((p, i) => {
    const name = p.spec.transition?.name;
    if (sb.sound.transitions && i > 0 && name && name !== 'fade') {
      out.push({ frame: p.start - 3, src: name === 'whip-pan' ? whip : whoosh, volume: v * 0.8 });
    }
    if (sb.sound.clicks && p.spec.capture) {
      const c = p.spec.capture;
      const a = captureTime(c.data, c.from);
      const b = captureTime(c.data, c.to);
      for (const e of c.data.events) {
        if (e.type === 'click' && e.t >= a && e.t <= b) out.push({ frame: p.start + Math.round(((e.t - a) / (c.rate ?? 1)) * fps), src: mouseClick, volume: v * 0.6 });
      }
    }
    for (const s of p.spec.sfx ?? []) out.push({ frame: p.start + Math.round(s.atS * fps), src: SFX[s.kind], volume: (s.volume ?? 1) * v });
  });
  return out;
}

function zoomAt(frame: number, placed: Placed[], fps: number): number {
  const p = placed.find((x) => frame >= x.start && frame < x.start + x.frames && x.spec.capture);
  if (!p?.spec.capture) return 1;
  const c = p.spec.capture;
  const a = captureTime(c.data, c.from);
  const t = a + ((frame - p.start) / fps) * (c.rate ?? 1);
  return cameraAt(t, zoomRegions(c.data.events, { from: a, to: captureTime(c.data, c.to) })).scale;
}

const Missing = (id: string) => () => (
  <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', color: theme.muted, fontFamily: theme.fontBody, fontSize: 36 }}>
    scene “{id}” not built yet
  </AbsoluteFill>
);
