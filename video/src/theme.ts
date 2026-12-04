// Tangible (Kiroween): tokens from apps/card-game/src/style.css (night, ghost, pumpkin, bone).
import { loadFont as loadDisplay } from '@remotion/google-fonts/InterTight';
import { loadFont as loadBody } from '@remotion/google-fonts/Inter';
import { loadFont as loadSpooky } from '@remotion/google-fonts/Creepster';

const display = loadDisplay('normal', { weights: ['400', '500', '600'], subsets: ['latin'] });
const spooky = loadSpooky('normal', { weights: ['400'], subsets: ['latin'] });
const body = loadBody('normal', { weights: ['400', '500', '600'], subsets: ['latin'] });

export const theme = {
  // Surfaces, darkest to lightest: depth comes from value steps, not shadows.
  canvas: '#0b0616',
  panel: '#120a22',
  card: '#1d1036',
  elevated: '#2a1a4a',
  line: '#3a2860',
  // Text
  text: '#f4ecdf', // headlines (bone)
  body: '#c8bcd8', // body (muted lilac)
  muted: '#9a8db4', // secondary
  faint: '#6a5c86', // helper
  // The single chromatic signal
  accent: '#b48cff',
  accentDeep: '#8a5cf0',
  accentSoft: 'rgba(180, 140, 255, 0.16)',
  // Halloween secondary accent: rare (one element per scene at most)
  pumpkin: '#ff8a2a',
  pumpkinSoft: 'rgba(255, 138, 42, 0.18)',
  slime: '#8dff6b',
  // Background atmosphere (shader colors, darkest first)
  aurora: ['#0b0616', '#1d1036', '#4a2a8a', '#8a5cf0'],
  // Primary action: light on dark
  ctaBg: '#f4ecdf',
  ctaText: '#120a22',
  captionBg: 'rgba(18, 10, 34, 0.82)',
  captionText: '#f2f0f5',
  radius: { card: 10, control: 3 },
  maxWeight: 600,
  fontDisplay: display.fontFamily,
  fontBody: body.fontFamily,
  // Creepster: only for the word "Kiroween" (once in the video).
  fontSpooky: spooky.fontFamily,
  // Display tracking by size (design system rule)
  tracking: (px: number) => (px >= 64 ? '-0.05em' : px >= 32 ? '-0.04em' : '-0.02em'),
} as const;

/** Extra data colors for charts, only when the story needs categories (keep the accent for the highlight). */
export const series = ['#b48cff', '#ff8a2a', '#9a8db4'] as const;
