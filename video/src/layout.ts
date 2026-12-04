// Geometry per format: safe areas, product placement, split layouts, facecam,
// captions, type scale. Values: EBU R95 title-safe (16:9) and the strictest
// 9:16 platform overlays (TikTok); see references/layout.md.
import type { Format } from './types';

export interface Rect { x: number; y: number; w: number; h: number }

export interface Layout {
  width: number;
  height: number;
  safe: Rect;
  /** Full product shot (content area), leaving room for an optional headline. */
  product: (o: { headline: boolean; facecam: boolean }) => Rect;
  productFit: 'contain' | 'cover';
  split: (o: { side: 'left' | 'right'; ratio: number; facecam: boolean }) => { productRect: Rect; panelRect: Rect };
  headlineY: number;
  facecam: { d: number; x: number; y: number; shrink: number };
  captions: (o: { facecam: boolean }) => { centerX: number; bottom: number; maxWidth: number; fontSize: number; maxChars: number; highlightWord: boolean };
  type: { hero: number; headline: number; title: number; body: number; label: number; stat: number };
}

const fit169 = (x: number, y: number, maxW: number, maxH: number): Rect => {
  let w = maxW;
  let h = (w * 9) / 16;
  if (h > maxH) { h = maxH; w = (h * 16) / 9; }
  return { x: x + (maxW - w) / 2, y: y + (maxH - h) / 2, w, h };
};

const landscape: Layout = {
  width: 1920,
  height: 1080,
  safe: { x: 96, y: 54, w: 1728, h: 972 },
  product: ({ headline, facecam }) => {
    const left = facecam ? 470 : 140;
    const top = headline ? 200 : 110;
    return fit169(left, top + 38, 1920 - left - (facecam ? 96 : 140), 1080 - 70 - top - 38);
  },
  productFit: 'contain',
  split: ({ side, ratio, facecam }) => {
    const gap = 70;
    const pw = Math.round(1728 * ratio);
    const productLeft = side === 'left' ? 96 : 96 + 1728 - pw;
    const productRect = fit169(productLeft, 130 + 38, pw, 1080 - 130 - 38 - (facecam ? 120 : 90));
    const panelX = side === 'left' ? productRect.x + productRect.w + gap : 96;
    const panelW = side === 'left' ? 1824 - panelX : productRect.x - gap - 96;
    return { productRect, panelRect: { x: panelX, y: 140, w: panelW, h: 800 } };
  },
  headlineY: 84,
  facecam: { d: 346, x: 96, y: 1080 - 54 - 346, shrink: 0.62 },
  captions: ({ facecam }) => ({ centerX: facecam ? 1150 : 960, bottom: 70, maxWidth: 1180, fontSize: 42, maxChars: 42, highlightWord: false }),
  type: { hero: 132, headline: 64, title: 48, body: 30, label: 26, stat: 220 },
};

const vertical: Layout = {
  width: 1080,
  height: 1920,
  safe: { x: 120, y: 250, w: 840, h: 1010 },
  product: () => ({ x: 40, y: 470, w: 1000, h: 780 }),
  productFit: 'cover',
  split: () => ({ productRect: { x: 40, y: 560, w: 1000, h: 690 }, panelRect: { x: 120, y: 260, w: 840, h: 240 } }),
  headlineY: 280,
  facecam: { d: 280, x: 70, y: 1250 - 280 - 30, shrink: 0.6 },
  captions: () => ({ centerX: 540, bottom: 460, maxWidth: 840, fontSize: 60, maxChars: 26, highlightWord: true }),
  type: { hero: 116, headline: 64, title: 52, body: 34, label: 30, stat: 200 },
};

export const layouts: Record<Format, Layout> = { landscape, vertical };
