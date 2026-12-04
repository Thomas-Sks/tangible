// Scene 10: the real devtools page replaying the ghost-chess fixture, no camera.
// Scripted focus zooms follow the story: p1 changes square, p2 is lifted and
// placed, the log shows the rows, then pull back as p3 leaves the board.
// All times below are capture seconds (screen.events.json clock).
import React, { useMemo } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraOff } from 'lucide-react';
import type { SceneProps } from '../types';
import { layouts } from '../layout';
import { Chip, LeaderLine, ProductShot, type Callout, type Focus, type Spotlight } from '../kit';
import { cameraAt, cameraTransform, zoomRegions } from '../lib/camera';
import { captureTime } from '../lib/timeline';

// One zoom level for the whole move so the three targets merge into pans.
// On-screen magnification = 2.6 × 1354 / 1920 ≈ 1.83×.
const Z = 2.6;
const FOCUS: Focus[] = [
  { atS: 6.95, durationS: 0.6, x: 0.25, y: 0.4, scale: Z }, // p1 leaves s1, enters s2 (6.9–7.5)
  { atS: 9.1, durationS: 1.4, x: 0.46, y: 0.4, scale: Z }, // p2 lifted (9.11) and carried to s4
  { atS: 11.4, durationS: 0.8, x: 0.83, y: 0.86, scale: Z }, // log: placedOn on top, liftedFrom below, disappear lands 12.12
];

const SPOTLIGHTS: Spotlight[] = [
  { atS: 6.95, durationS: 1.1, rect: { x: 0.195, y: 0.225, w: 0.165, h: 0.31 } }, // p1 path s1 → s2
  { atS: 9.15, durationS: 1.6, rect: { x: 0.4, y: 0.225, w: 0.235, h: 0.31 } }, // p2 path s3 → s4 (p3 kept whole)
];

// p3's square (it vanishes around 11.8 s; the disappear row lands at 12.12 s).
const P3 = { x: 0.535, y: 0.39 };
// Right end of the newest log row "7.50s disappear p3 93%".
const ROW = { x: 0.8, y: 0.79 };

const CALLOUTS: Callout[] = [
  { atS: 12.7, durationS: 2.55, text: 'disappear: captured', target: P3, side: 'left' },
];

const LINE_AT_S = 13.1; // camera is back at full view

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

  // Recording point (normalized) → scene px, same camera math as ProductShot (tilt ignored, kept small).
  const toScreen = (p: { x: number; y: number }) => {
    const t = from + frame / fps;
    const cam = cameraAt(t, regions);
    const base = Math.min(rect.w / cap.width, rect.h / cap.height);
    const cw = cap.width * base;
    const ch = cap.height * base;
    const tr = cameraTransform({ vw: rect.w, vh: rect.h, cw, ch, scale: cam.scale, focus: cam.focus });
    const m = /translate\(([-\d.e]+)px, ([-\d.e]+)px\)/.exec(tr.transform)!;
    return { x: rect.x + Number(m[1]) + p.x * cw * cam.scale, y: rect.y + Number(m[2]) + p.y * ch * cam.scale };
  };

  const lineFrame = frameAt(LINE_AT_S);
  const lineEnd = frameAt(15.25);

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
      {frame >= lineFrame && frame < lineEnd && (
        <LeaderLine from={toScreen(P3)} to={toScreen(ROW)} delay={lineFrame} />
      )}
      <div style={{ position: 'absolute', left: rect.x, top: 84 }}>
        <Chip icon={CameraOff} text="No camera · deterministic replay" tone="accent" size={28} delay={4} />
      </div>
    </>
  );
}
