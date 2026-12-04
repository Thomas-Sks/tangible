// Scene 11: a rail of the 7 ghost use cases. Each card replays its fixture's real (synthetic)
// marker quads and lands its key event chip; its marker turns into a pixel ghost when it lands.
// Facts: fixtures/scenes/ghost-*.ts (`expect`, `ruleExpect`, camera presets), fixtures/data/ghost-*.jsonl.
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { layouts } from '../layout';
import { ease, Reveal, useEnter, useSpring, springs } from '../kit';
import { GhostMarker } from '../components/GhostMarker';
import { FixtureView, fitBox } from '../components/FixtureView';
import { ghostQuads } from '../data/ghost-quads';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

type Ev = { ev: string; extra: string; rule?: boolean; atMs: number };
type Card = {
  name: string; fixture: string; preset: string; refs: number[]; hot: number[]; ghostId: number;
  speed: number; keyMs: number; row1: Ev; row2?: Ev; steps?: { atMs: number; label: string }[]; hot2?: { atMs: number; ids: number[] };
};

const CARDS: Card[] = [
  { name: 'Chess', fixture: 'chess', preset: 'overhead', refs: [10], hot: [1], ghostId: 1, speed: 2, keyMs: 2500,
    row1: { ev: 'enterZone', extra: 'p1 · s2', atMs: 2500 }, row2: { ev: 'liftedFrom', extra: 'p2 · grid', atMs: 4500 } },
  { name: 'Shelf inventory', fixture: 'inventory', preset: 'front', refs: [10, 11], hot: [4], ghostId: 4, speed: 2, keyMs: 3700,
    row1: { ev: 'placedOn', extra: 'n1 · lower', atMs: 3700 }, row2: { ev: 'stock-changed', extra: 'rule', rule: true, atMs: 4200 } },
  { name: 'Escape game', fixture: 'escape', preset: 'handheld', refs: [10, 11], hot: [1], ghostId: 1, speed: 2, keyMs: 5500,
    row1: { ev: 'enterZone', extra: 'key · lock', atMs: 5500 }, row2: { ev: 'unlock', extra: 'rule', rule: true, atMs: 5900 } },
  { name: 'Museum labels', fixture: 'museum', preset: 'egocentric', refs: [], hot: [1], ghostId: 1, speed: 3, keyMs: 1500,
    row1: { ev: 'focus', extra: 'l1', atMs: 1500 }, row2: { ev: 'ambiguous', extra: 'l4 · l5', atMs: 9500 }, hot2: { atMs: 8500, ids: [4, 5] } },
  { name: 'Chemistry cubes', fixture: 'cubes', preset: 'overhead', refs: [20], hot: [1, 2, 3, 4, 5, 6], ghostId: 1, speed: 2, keyMs: 2900,
    row1: { ev: 'faceChanged', extra: 'a · +z→+y', atMs: 2900 }, row2: { ev: 'near', extra: 'b', atMs: 5000 } },
  { name: 'Dial', fixture: 'dial', preset: 'front', refs: [10], hot: [1], ghostId: 1, speed: 2, keyMs: 2000,
    row1: { ev: 'rotated', extra: 'step 90°', atMs: 2000 }, steps: [{ atMs: 2000, label: '−90°' }, { atMs: 3000, label: '−90°' }, { atMs: 5000, label: '+90°' }] },
  { name: 'Volume knob', fixture: 'volume-knob', preset: 'front · 45°', refs: [10], hot: [1], ghostId: 1, speed: 4, keyMs: 2000,
    row1: { ev: 'rotated', extra: 'step 30°', atMs: 2000 },
    steps: [{ atMs: 2000, label: '+1' }, { atMs: 3000, label: '+1' }, { atMs: 4000, label: '+1' }, { atMs: 5800, label: '−1' }, { atMs: 6100, label: '−1' }] },
];

// Rhythm: one card every 43 frames (≈ 1.4 s); its key chip lands 22 frames after the card.
const GAP = 43;
const FIRST = 2;
const LAND = 22;
const arrive = (i: number) => FIRST + i * GAP;
const LAST_ARRIVAL = arrive(CARDS.length - 1);
const SPOT = LAST_ARRIVAL + LAND + 14; // the rail settles on the volume knob card

// Geometry (16:9): 4 cards fill the title-safe width (x 96 → 1824) above the facecam zone (y < 680).
const SAFE_L = 96;
const SAFE_R = 1824;
const VISIBLE = 4;
const GUTTER = 24;
const RAIL_L = SAFE_L + 4; // room for the tilt's perspective growth on each side
const RAIL_W = SAFE_R - SAFE_L - 48;
const CARD_W = (RAIL_W - GUTTER * (VISIBLE - 1)) / VISIBLE; // 402
const PITCH = CARD_W + GUTTER;
const CARD_Y = 212;
const PAD = 18;
const VIEW_W = CARD_W - PAD * 2;
const VIEW_H = Math.round((VIEW_W * 9) / 16);
const CHIP = 28;
const LABEL = 24; // small labels: ≥ 22 px after the perspective shrink
const CHIP_H = 50;
const FADE = 120; // rail edges fade out over 120 px at each side
// Rail offset so card i is the newest: cards fill from the left edge, then the rail trucks left.
const railTarget = (i: number) => RAIL_L - Math.max(0, i - (VISIBLE - 1)) * PITCH;
// Gradient mask on the rail: opaque inside the title-safe, fading to nothing at the frame edges.
const railMask = `linear-gradient(to right, transparent ${SAFE_L + 8 - FADE}px, #000 ${SAFE_L + 8}px, #000 ${SAFE_R - 8}px, transparent ${SAFE_R - 8 + FADE}px)`;

const endMs = (card: Card) => { const f = ghostQuads[card.fixture].frames; return f[f.length - 1][0]; };
const msAt = (card: Card, local: number) => Math.min(endMs(card), Math.max(0, card.keyMs + (local - LAND) * (1000 / 30) * card.speed));
const frameOfMs = (card: Card, ms: number) => LAND + (ms - card.keyMs) / ((1000 / 30) * card.speed);

const EventChip: React.FC<{ e: Ev; at: number }> = ({ e, at }) => {
  const style = useEnter(at, { from: 'below', distance: 18, frames: 14 });
  const frame = useCurrentFrame();
  const flash = interpolate(frame - at, [0, 6, 24], [0, 1, 0], clamp);
  return (
    <div style={{
      ...style, display: 'inline-flex', alignItems: 'center', gap: 8, height: CHIP_H, padding: '0 12px',
      borderRadius: theme.radius.control * 2, background: e.rule ? theme.card : theme.accentSoft,
      boxShadow: `inset 0 0 0 1px ${e.rule ? theme.line : theme.accent}, 0 0 ${18 * flash}px ${theme.accent}`,
      fontFamily: theme.fontBody, fontSize: CHIP, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
    }}>
      {e.rule ? (
        <>
          <span style={{ color: theme.muted, fontSize: LABEL }}>rule →</span>
          <span style={{ color: theme.text, fontWeight: 500 }}>{e.ev}</span>
        </>
      ) : (
        <>
          <span style={{ width: 8, height: 8, borderRadius: 8, background: theme.accent }} />
          <span style={{ color: theme.text, fontWeight: 500 }}>{e.ev}</span>
          <span style={{ color: theme.muted }}>{e.extra}</span>
        </>
      )}
    </div>
  );
};

const StepPill: React.FC<{ label: string; at: number }> = ({ label, at }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame - at, [0, 9], [0, 1], { ...clamp, easing: ease.smooth });
  const pop = interpolate(frame - at, [0, 4, 12], [1, 1.12, 1], clamp);
  return (
    <div style={{
      height: CHIP_H, minWidth: 54, padding: '0 8px', display: 'flex', alignItems: 'center', justifyContent: 'center',
      borderRadius: theme.radius.control * 2, fontFamily: theme.fontBody, fontSize: CHIP, fontWeight: 500, fontVariantNumeric: 'tabular-nums',
      background: t > 0.5 ? theme.accentSoft : theme.panel, color: t > 0.5 ? theme.text : theme.faint,
      boxShadow: `inset 0 0 0 1px ${t > 0.5 ? theme.accent : theme.line}`, transform: `scale(${pop})`,
    }}>{label}</div>
  );
};

const tickerMask = 'linear-gradient(to right, #000 calc(100% - 120px), transparent calc(100% - 8px))';

/** Core bar: every key event lands in the same core log (newest first), right of the facecam column. */
const CoreBar: React.FC = () => {
  const frame = useCurrentFrame();
  const enter = useEnter(10, { from: 'below', distance: 30, frames: 20 });
  const events = CARDS.map((c, i) => ({ e: c.row1, at: arrive(i) + LAND, key: c.fixture })).filter((x) => frame >= x.at - 1).reverse();
  return (
    <div style={{
      ...enter, position: 'absolute', left: 500, top: 742, width: 1824 - 500, height: 76, boxSizing: 'border-box',
      display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', overflow: 'hidden',
      WebkitMaskImage: tickerMask, maskImage: tickerMask,
      background: theme.panel, borderRadius: theme.radius.card, boxShadow: `inset 0 0 0 1px ${theme.line}`,
    }}>
      <div style={{ flex: 'none', display: 'flex', alignItems: 'baseline', gap: 10, paddingRight: 14, marginRight: 4, borderRight: `1px solid ${theme.line}` }}>
        <span style={{ fontFamily: theme.fontDisplay, fontWeight: 600, fontSize: 28, letterSpacing: theme.tracking(28), color: theme.text }}>one core</span>
        <span style={{ fontFamily: theme.fontBody, fontSize: LABEL, color: theme.muted }}>@tangible/core</span>
      </div>
      {events.map(({ e, at, key }) => {
        const t = interpolate(frame - at, [0, 14], [0, 1], { ...clamp, easing: ease.expoOut });
        const o = interpolate(frame - at, [0, 5], [0, 1], clamp);
        const fresh = interpolate(frame - at, [0, 30], [1, 0], clamp);
        return (
          <div key={key} style={{
            flex: 'none', maxWidth: 400 * t, overflow: 'hidden', opacity: o, filter: `blur(${(1 - t) * 8}px)`,
            display: 'flex', alignItems: 'center', gap: 8, height: CHIP_H, padding: t > 0.05 ? '0 14px' : 0, borderRadius: theme.radius.control * 2,
            background: fresh > 0 ? theme.accentSoft : theme.card, boxShadow: `inset 0 0 0 1px ${fresh > 0.01 ? theme.accent : theme.line}`,
            fontFamily: theme.fontBody, fontSize: CHIP, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
          }}>
            <span style={{ color: fresh > 0.01 ? theme.text : theme.body, fontWeight: 500 }}>{e.ev}</span>
            <span style={{ color: theme.muted }}>{e.extra}</span>
          </div>
        );
      })}
    </div>
  );
};

const RailCard: React.FC<{ card: Card; i: number; dim: number; focus: number }> = ({ card, i, dim, focus }) => {
  const frame = useCurrentFrame();
  const a = arrive(i);
  const local = frame - a;
  const s = useSpring(a, springs.heavy);
  const o = interpolate(frame - a, [0, 8], [0, 1], clamp);
  const t = msAt(card, local);
  const hot = card.hot2 && t >= card.hot2.atMs ? card.hot2.ids : card.hot;
  const vb = React.useMemo(() => fitBox(card.fixture), [card.fixture]);
  const landed = frame >= a + LAND;
  return (
    <div style={{
      position: 'absolute', left: i * PITCH, top: 0, width: CARD_W, padding: PAD, boxSizing: 'border-box',
      background: theme.panel, borderRadius: theme.radius.card,
      boxShadow: `inset 0 0 0 1px ${theme.line}, 0 30px 60px rgba(0,0,0,0.35)`,
      opacity: o * dim, filter: `blur(${(1 - s) * 8}px)`,
      transform: `translateY(${(1 - s) * 40}px) translateZ(${(1 - s) * -260}px) scale(${(0.94 + 0.06 * s) * focus})`,
      transformOrigin: '50% 60%',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, height: 44, marginBottom: 14 }}>
        <GhostMarker id={card.ghostId} size={36} morphAt={a + LAND} frames={18} />
        <div style={{ fontFamily: theme.fontDisplay, fontWeight: 600, fontSize: 28, letterSpacing: theme.tracking(28), color: theme.text, whiteSpace: 'nowrap' }}>{card.name}</div>
        <div style={{ marginLeft: 'auto', fontFamily: theme.fontBody, fontSize: LABEL, color: theme.muted, whiteSpace: 'nowrap' }}>{card.preset}</div>
      </div>
      <FixtureView name={card.fixture} tMs={t} width={VIEW_W} height={VIEW_H} references={card.refs} highlight={landed ? hot : []} viewBox={vb}>
        <div style={{ position: 'absolute', left: 10, bottom: 8, fontFamily: theme.fontBody, fontSize: LABEL, color: theme.muted, fontVariantNumeric: 'tabular-nums' }}>
          {`replay ${(t / 1000).toFixed(1)} s`}
        </div>
      </FixtureView>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16, height: CHIP_H * 2 + 10 }}>
        <div><EventChip e={card.row1} at={a + LAND} /></div>
        {card.row2 && <div><EventChip e={card.row2} at={a + Math.round(frameOfMs(card, card.row2.atMs))} /></div>}
        {card.steps && (
          <div style={{ display: 'flex', gap: 8 }}>
            {card.steps.map((st, k) => <StepPill key={k} label={st.label} at={a + Math.round(frameOfMs(card, st.atMs))} />)}
          </div>
        )}
      </div>
    </div>
  );
};

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();
  const L = layouts.landscape;

  // Camera truck: the rail slides left as cards arrive (dramatic curve, 22 frames).
  let railX = railTarget(0);
  for (let i = 1; i < CARDS.length; i++) {
    const p = interpolate(frame - (arrive(i) - 6), [0, 22], [0, 1], { ...clamp, easing: ease.dramatic });
    railX += (railTarget(i) - railTarget(i - 1)) * p;
  }
  // Ambient tilt (3° X, 4° Y, period 240 frames).
  const tiltX = 4 + Math.sin((frame / 240) * Math.PI * 2) * 3;
  const tiltY = -2 + Math.cos((frame / 240) * Math.PI * 2) * 1.5;
  const spot = interpolate(frame - SPOT, [0, 18], [0, 1], { ...clamp, easing: ease.smooth });

  // Tally: how many key events have landed.
  const landed = CARDS.filter((_, i) => frame >= arrive(i) + LAND).length;
  const lastLand = arrive(Math.max(0, landed - 1)) + LAND;
  const roll = interpolate(frame - lastLand, [0, 10], [0, 1], { ...clamp, easing: ease.expoOut });
  const tally = useEnter(4, { from: 'below', distance: 24 });
  const sub = useEnter(14, { from: 'below', distance: 24 });

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {/* Front: headline + tally */}
      <div style={{ position: 'absolute', left: L.safe.x, top: L.headlineY, transform: `translateX(${Math.sin(frame / 90) * 4}px)` }}>
        <Reveal text="Seven ghost use cases" size={64} accent={['Seven']} align="left" delay={2} />
        <div style={{ ...sub, marginTop: 14, fontFamily: theme.fontBody, fontSize: 28, color: theme.muted }}>Replay tests on one core</div>
      </div>
      <div style={{ ...tally, position: 'absolute', right: 1920 - (L.safe.x + L.safe.w), top: L.headlineY, display: 'flex', alignItems: 'baseline', gap: 14 }}>
        <div style={{ position: 'relative', height: 72, width: 48, overflow: 'hidden' }}>
          <div style={{
            fontFamily: theme.fontDisplay, fontWeight: 600, fontSize: 64, lineHeight: '72px', letterSpacing: theme.tracking(64), color: theme.accent,
            fontVariantNumeric: 'tabular-nums', transform: `translateY(${(1 - roll) * 60}%)`, opacity: landed ? roll : 0.35, textAlign: 'right',
          }}>{landed}</div>
        </div>
        <div style={{ fontFamily: theme.fontDisplay, fontWeight: 500, fontSize: 44, letterSpacing: theme.tracking(44), color: theme.faint }}>/ 7</div>
      </div>

      <CoreBar />

      {/* Mid: the exploded rail */}
      <div style={{ position: 'absolute', inset: 0, perspective: 2000, perspectiveOrigin: '50% 40%', WebkitMaskImage: railMask, maskImage: railMask }}>
        <div style={{
          position: 'absolute', left: 0, top: CARD_Y, width: 1920, height: 460, transformStyle: 'preserve-3d',
          transform: `rotateX(${tiltX}deg) rotateY(${tiltY}deg)`,
        }}>
          <div style={{ position: 'absolute', left: railX, top: 0, transformStyle: 'preserve-3d' }}>
            {CARDS.map((c, i) => {
              const isLast = i === CARDS.length - 1;
              if (frame < arrive(i) - 2) return null;
              // A card leaving on the left fades as it crosses the safe edge (no hard cut).
              const edge = interpolate(railX + i * PITCH, [RAIL_L - PITCH * 0.7, RAIL_L - 8], [0, 1], clamp);
              if (edge <= 0) return null;
              return <RailCard key={c.fixture} card={c} i={i} dim={(isLast ? 1 : 1 - 0.65 * spot) * edge} focus={isLast ? 1 + 0.02 * spot : 1} />;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
