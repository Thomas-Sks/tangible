// Scene 10: the real devtools page replaying the ghost-chess fixture, no camera.
// Scripted focus zooms follow the story: the whole board while p1 changes square
// and p2 is lifted and placed, then the events log (liftedFrom, then placedOn),
// then pull back as the callout and leader tie p3's empty square to its row.
// All times below are capture seconds (screen.events.json clock).
import React, { useMemo } from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraOff } from 'lucide-react';
import type { SceneProps } from '../types';
import { layouts } from '../layout';
import { theme } from '../theme';
import { Chip, LeaderLine, ProductShot, ease, type Callout, type Focus, type Spotlight } from '../kit';
import { cameraAt, cameraTransform, zoomRegions } from '../lib/camera';
import { captureTime } from '../lib/timeline';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// Board beat. Everything drawn on the overlay (reference marker, p1 at s1/s2,
// p2 at s3/s4, p3 and the labels) fits in x 0.042–0.62, y 0.24–0.635 of the
// recording. At 1.55 on the 1354 px shot that box keeps ≥ 70 px of margin
// on the sides (≥ 100 px top and bottom), so no piece or label is cut.
const BOARD = { x: 0.331, y: 0.4, scale: 1.55 }; // y 0.4 also keeps the status cards (y ≥ 0.725) out of frame
// Log beat: only the Events list. At 3.8 the view is x 0.662–0.925, y 0.737–1.0:
// the EVENTS heading (y 0.756) and every row from its start (x 0.675, ≈ 67 px
// margin), the Marker sheet's Download PDF (bottom y 0.731) stays out. Only the
// long, dimmed "moved" rows run past the right edge; the story rows end by x 0.89.
const LOG = { x: 0.794, y: 0.87, scale: 3.8 };

// Region ends must leave the 0.9 s zoom-out before the next region starts
// (different scales never merge): board ends 10.3, log starts 12.1 − 0.9 = 11.2.
const FOCUS: Focus[] = [
  { atS: 6.95, durationS: 0.6, ...BOARD }, // p1 leaves s1, enters s2 (6.9–7.5)
  { atS: 9.1, durationS: 1.2, ...BOARD }, // p2 lifted (9.11), carried to s4; placedOn 10.91 during the pull-back
  { atS: 12.1, durationS: 1.65, ...LOG }, // log rows (50-frame hold); the disappear row lands 12.12, before the spotlight
];

const SPOTLIGHTS: Spotlight[] = [
  { atS: 6.95, durationS: 1.1, rect: { x: 0.195, y: 0.225, w: 0.165, h: 0.31 } }, // p1 path s1 → s2
  { atS: 9.15, durationS: 1.8, rect: { x: 0.4, y: 0.225, w: 0.235, h: 0.31 } }, // p2 path s3 → s4 (p3 kept whole)
];

// Log rows once the disappear row has landed (12.12): newest on top, 0.0227 apart.
const ROW_X = { x0: 0.671, x1: 0.9 }; // story rows end by x 0.89; the view ends at 0.925
const ROW_H = 0.026;
const LIFTED_Y = 0.944; // "4.50s liftedFrom p2 66% reference=board surface=grid"
const PLACED_Y = 0.813; // "6.30s placedOn p2 94% reference=board surface=grid"
const LOG_SPOT = { in: 12.18, move: 12.95, moveS: 0.35, out: 13.75, fadeS: 0.25 };

// p3's square (it vanishes around 11.8 s; the disappear row lands at 12.12 s).
const P3 = { x: 0.535, y: 0.39 };
// Right end of the newest log row "7.50s disappear p3 93%".
const ROW = { x: 0.765, y: 0.79 };

const CALLOUTS: Callout[] = [
  // Lands as the camera pulls back from the log and stays through the cut.
  { atS: 13.8, durationS: 1.8, text: 'disappear: captured', target: P3, side: 'left' },
];

const LINE_AT_S = 14.15; // drawn by 14.75; the pull-back ends 14.65, the iris out starts 14.71

export default function Scene({ spec }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = layouts.landscape;
  const rect = L.product({ headline: false, facecam: true }); // x 470, w 1354: right of the facecam column
  const capture = spec.capture!;
  const cap = capture.data;
  const from = captureTime(cap, capture.from);
  const to = captureTime(cap, capture.to);
  const regions = useMemo(() => zoomRegions(cap.events, { from, to }, undefined, FOCUS), [cap.events, from, to]);
  const frameAt = (s: number) => Math.round((s - from) * fps);
  const t = from + frame / fps;

  // Recording point (normalized) → scene px, same camera math as ProductShot (tilt ignored, kept small).
  const cam = cameraAt(t, regions);
  const base = Math.min(rect.w / cap.width, rect.h / cap.height);
  const cw = cap.width * base;
  const ch = cap.height * base;
  const tr = cameraTransform({ vw: rect.w, vh: rect.h, cw, ch, scale: cam.scale, focus: cam.focus });
  const m = /translate\(([-\d.e]+)px, ([-\d.e]+)px\)/.exec(tr.transform)!;
  const toScreen = (p: { x: number; y: number }) => ({
    x: rect.x + Number(m[1]) + p.x * cw * cam.scale,
    y: rect.y + Number(m[2]) + p.y * ch * cam.scale,
  });

  // Log spotlight: other rows dimmed to ~35 %, the hole glides from liftedFrom to placedOn.
  const S = LOG_SPOT;
  const logK = Math.min(
    interpolate(t, [S.in, S.in + S.fadeS], [0, 1], clamp),
    interpolate(t, [S.out, S.out + S.fadeS], [1, 0], clamp),
  );
  const glide = interpolate(t, [S.move, S.move + S.moveS], [0, 1], { ...clamp, easing: ease.expoOut });
  const rowY = LIFTED_Y + (PLACED_Y - LIFTED_Y) * glide;
  // Small pop each time the spotlight lands on a row.
  const pop = (at: number) => {
    const u = interpolate(t, [at, at + 0.2, at + 0.5], [0, 1, 0], clamp);
    return 0.04 * u;
  };
  const scale = 1 + pop(S.in) + pop(S.move + S.moveS * 0.6);
  const a = toScreen({ x: ROW_X.x0, y: rowY - ROW_H / 2 });
  const b = toScreen({ x: ROW_X.x1, y: rowY + ROW_H / 2 });

  const lineFrame = frameAt(LINE_AT_S);

  return (
    <>
      <ProductShot
        capture={capture}
        rect={rect}
        tilt={2}
        focus={FOCUS}
        spotlights={SPOTLIGHTS}
        callouts={CALLOUTS}
      />
      {logK > 0 && (
        <div style={{
          position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, overflow: 'hidden', pointerEvents: 'none',
          borderRadius: `0 0 ${theme.radius.card}px ${theme.radius.card}px`,
        }}>
          <div style={{
            position: 'absolute', left: a.x - rect.x, top: a.y - rect.y, width: b.x - a.x, height: b.y - a.y,
            borderRadius: 8, transform: `scale(${scale})`,
            boxShadow: `0 0 0 9999px color-mix(in srgb, ${theme.canvas} ${Math.round(65 * logK)}%, transparent), 0 0 0 ${2 * logK}px ${theme.accent}`,
          }} />
        </div>
      )}
      {frame >= lineFrame && (
        <LeaderLine from={toScreen(P3)} to={toScreen(ROW)} delay={lineFrame} />
      )}
      <div style={{ position: 'absolute', left: rect.x, top: 84 }}>
        <Chip icon={CameraOff} text="No camera · deterministic replay" tone="accent" size={28} delay={4} />
      </div>
    </>
  );
}
