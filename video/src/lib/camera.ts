// Zoom-on-click camera. Pure function of time: same input, same frame.
// Rules (references/motion.md): 1.8x, ease-out in, pan between close clicks,
// never across a scene cut, zoom out right after a click that changes page.
import { Easing } from 'remotion';
import type { CaptureEvent } from '../types';

export interface CameraOptions {
  scale: number;
  inS: number;
  holdS: number;
  navHoldS: number; // hold after a click that navigates (page changes under the camera)
  outS: number;
  mergeGapS: number;
  panS: number;
}

export const defaultCamera: CameraOptions = { scale: 1.8, inS: 0.9, holdS: 1.8, navHoldS: 0.35, outS: 0.9, mergeGapS: 1.5, panS: 0.8 };

const zoomIn = Easing.bezier(0.16, 1, 0.3, 1);
const smooth = Easing.bezier(0.65, 0, 0.35, 1);

interface Target { t: number; x: number; y: number }
export interface Region { start: number; end: number; targets: Target[]; nav: boolean; scale?: number }

/** A scripted zoom with no click: reach `scale` on (x, y) at `atS` (capture seconds), hold `durationS`. */
export interface Focus { atS: number; durationS: number; x: number; y: number; scale?: number }

/** Zoom regions for the clicks inside [from, to] (capture seconds). */
export function zoomRegions(events: CaptureEvent[], window: { from: number; to: number }, o: CameraOptions = defaultCamera, focus: Focus[] = []): Region[] {
  type Click = Extract<CaptureEvent, { type: 'click' }> & { scale?: number };
  const scripted: Click[] = focus.map((f) => ({ t: f.atS, type: 'click', x: f.x, y: f.y, zoom: true, hold: f.durationS, scale: f.scale }));
  const clicks = [...events.filter((e): e is Click => e.type === 'click' && !!e.zoom), ...scripted]
    .filter((e) => e.t >= window.from + o.inS * 0.5 && e.t <= window.to)
    .sort((a, b) => a.t - b.t);
  const regions: Region[] = [];
  for (const c of clicks) {
    const start = Math.max(window.from, c.t - o.inS);
    const end = Math.min(window.to - o.outS, c.t + (c.hold ?? (c.nav ? o.navHoldS : o.holdS)));
    const last = regions.at(-1);
    if (last && !last.nav && start - last.end <= o.mergeGapS && (last.scale ?? o.scale) === (c.scale ?? o.scale)) {
      last.end = Math.max(last.end, end);
      last.targets.push({ t: c.t, x: c.x, y: c.y });
      last.nav = !!c.nav;
    } else {
      regions.push({ start, end: Math.max(start + 0.1, end), targets: [{ t: c.t, x: c.x, y: c.y }], nav: !!c.nav, scale: c.scale });
    }
  }
  return regions;
}

export function cameraAt(t: number, regions: Region[], o: CameraOptions = defaultCamera, rest = { x: 0.5, y: 0.5 }) {
  let lastTarget: Target | null = null;
  for (const r of regions) {
    if (t < r.start) break;
    lastTarget = r.targets.at(-1)!;
  }
  for (const r of regions) {
    if (t < r.start - 0.001 || t > r.end + o.outS) continue;
    const s = r.scale ?? o.scale;
    const inDur = Math.max(0.2, r.targets[0].t - r.start);
    let scale: number;
    if (t < r.targets[0].t) scale = 1 + (s - 1) * zoomIn(clamp01((t - r.start) / inDur));
    else if (t <= r.end) scale = s;
    else scale = s - (s - 1) * smooth(clamp01((t - r.end) / o.outS));
    return { scale, focus: focusInRegion(t, r, o) };
  }
  return { scale: 1, focus: lastTarget ? { x: lastTarget.x, y: lastTarget.y } : rest };
}

function focusInRegion(t: number, r: Region, o: CameraOptions) {
  let p = { x: r.targets[0].x, y: r.targets[0].y };
  for (let i = 1; i < r.targets.length; i++) {
    const b = r.targets[i];
    const k = smooth(clamp01((t - (b.t - o.panS)) / o.panS));
    if (k <= 0) break;
    p = { x: p.x + (b.x - p.x) * k, y: p.y + (b.y - p.y) * k };
  }
  return p;
}

/** CSS transform showing content (cw×ch) in a viewport (vw×vh) at `scale`, centered on `focus`, never revealing outside. */
export function cameraTransform(o: { vw: number; vh: number; cw: number; ch: number; scale: number; focus: { x: number; y: number } }) {
  const k = o.scale;
  const fx = clampFocus(o.focus.x, o.vw / (k * o.cw));
  const fy = clampFocus(o.focus.y, o.vh / (k * o.ch));
  const tx = o.vw / 2 - fx * o.cw * k;
  const ty = o.vh / 2 - fy * o.ch * k;
  return { transform: `translate(${tx}px, ${ty}px) scale(${k})`, transformOrigin: '0 0' };
}

function clampFocus(f: number, visibleFraction: number) {
  if (visibleFraction >= 1) return 0.5;
  const half = visibleFraction / 2;
  return Math.min(1 - half, Math.max(half, f));
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function cursorAt(t: number, events: CaptureEvent[]) {
  let prev: { t: number; x: number; y: number } | null = null;
  for (const e of events) {
    if (e.type === 'mark') continue;
    if (e.t > t) {
      if (!prev) return { x: e.x, y: e.y };
      const k = (t - prev.t) / Math.max(1e-6, e.t - prev.t);
      return { x: prev.x + (e.x - prev.x) * k, y: prev.y + (e.y - prev.y) * k };
    }
    prev = e;
  }
  return prev ? { x: prev.x, y: prev.y } : { x: 0.5, y: 0.5 };
}
