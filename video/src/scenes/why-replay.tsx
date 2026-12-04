// Scene 6 · why-replay: real JSONL fixture lines (fixtures/data/ghost-chess.jsonl) stream into a
// replay box; the same event list (real `pnpm replay` output) comes out twice, rows aligned.
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { Check, FileJson, RotateCw } from 'lucide-react';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { ease, LeaderLine, Reveal, stagger, useEnter, useSpring, springs } from '../kit';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// First lines of fixtures/data/ghost-chess.jsonl (numbers kept as written, lines clipped by the card).
const LINES = [
  '{"type":"header","version":1,"name":"ghost-chess"',
  '{"t":0,"markers":[{"id":1,"corners":[[395.896,420.582],[47',
  '{"t":33,"markers":[{"id":1,"corners":[[396.691,420.932],[4',
  '{"t":67,"markers":[{"id":1,"corners":[[396.512,420.736],[4',
  '{"t":100,"markers":[{"id":1,"corners":[[396.436,420.65],[4',
  '{"t":133,"markers":[{"id":1,"corners":[[396.609,420.954],[',
  '{"t":167,"markers":[{"id":1,"corners":[[395.957,420.542],[',
  '{"t":200,"markers":[{"id":1,"corners":[[395.931,420.45],[4',
  '{"t":233,"markers":[{"id":1,"corners":[[396.745,420.57],[4',
  '{"t":267,"markers":[{"id":1,"corners":[[396.429,420.854],[',
  '{"t":300,"markers":[{"id":1,"corners":[[395.714,420.748],[',
  '{"t":333,"markers":[{"id":1,"corners":[[396.568,420.757],[',
  '{"t":367,"markers":[{"id":1,"corners":[[396.121,421.306],[',
  '{"t":400,"markers":[{"id":1,"corners":[[396.507,421.474],[',
  '{"t":433,"markers":[{"id":1,"corners":[[396.361,420.949],[',
  '{"t":467,"markers":[{"id":1,"corners":[[395.879,421.106],[',
  '{"t":500,"markers":[{"id":1,"corners":[[396.254,420.783],[',
  '{"t":533,"markers":[{"id":1,"corners":[[397.151,420.919],[',
  '{"t":567,"markers":[{"id":1,"corners":[[396.571,420.85],[4',
  '{"t":600,"markers":[{"id":1,"corners":[[396.429,421.073],[',
  '{"t":633,"markers":[{"id":1,"corners":[[396.034,421.186],[',
];

// `pnpm replay fixtures/data/ghost-chess.jsonl video/capture/chess-registry.json` (8 of its 16 events).
const ROWS = [
  { t: '0.07', name: 'appear', obj: 'p1' },
  { t: '2.17', name: 'leaveZone', obj: 'p1' },
  { t: '2.47', name: 'enterZone', obj: 'p1' },
  { t: '4.50', name: 'liftedFrom', obj: 'p2' },
  { t: '4.63', name: 'leaveZone', obj: 'p2' },
  { t: '5.97', name: 'enterZone', obj: 'p2' },
  { t: '6.30', name: 'placedOn', obj: 'p2' },
  { t: '7.50', name: 'disappear', obj: 'p3' },
];

// Geometry (x 500–1824: right of the facecam column).
const CARD = { x: 500, y: 250, w: 380, h: 600 };
const BOX = { x: 930, y: 460, w: 170, h: 180 };
const COL_W = 316;
const COL1 = 1150;
const COL2 = COL1 + COL_W + 22;
const ROWS_TOP = 340;
const ROW_H = 54;
const RUN1 = 22;
const RUN2 = 48;
const DONE = 76;

const LINE_H = 40;

const FixtureCard: React.FC = () => {
  const frame = useCurrentFrame();
  const style = useEnter(0, { from: 'left', distance: 60, frames: 18 });
  const scroll = (frame * 2.4) % (LINE_H * LINES.length);
  return (
    <div style={{
      ...style, position: 'absolute', left: CARD.x, top: CARD.y, width: CARD.w, height: CARD.h, boxSizing: 'border-box',
      borderRadius: theme.radius.card, background: theme.panel, boxShadow: `inset 0 0 0 1px ${theme.line}`, overflow: 'hidden',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '18px 22px', borderBottom: `1px solid ${theme.line}`, fontFamily: theme.fontBody, fontWeight: 500, fontSize: 24, color: theme.text }}>
        <FileJson size={26} strokeWidth={1.5} color={theme.accent} />
        ghost-chess.jsonl
      </div>
      <div style={{
        position: 'absolute', top: 70, left: 0, right: 0, bottom: 0, overflow: 'hidden',
        maskImage: 'linear-gradient(90deg, black 70%, transparent 100%), linear-gradient(180deg, transparent 0%, black 12%, black 82%, transparent 100%)',
        maskComposite: 'intersect', WebkitMaskComposite: 'source-in',
      }}>
        <div style={{ transform: `translateY(${-scroll}px)`, padding: '8px 22px' }}>
          {[...LINES, ...LINES].map((l, i) => (
            <div key={i} style={{ height: LINE_H, lineHeight: `${LINE_H}px`, whiteSpace: 'nowrap', fontFamily: theme.fontBody, fontSize: 24, fontVariantNumeric: 'tabular-nums', color: i % LINES.length === 0 ? theme.body : theme.muted }}>
              {l}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const ReplayBox: React.FC = () => {
  const frame = useCurrentFrame();
  const style = useEnter(6, { from: 'scale', frames: 16 });
  const spin1 = interpolate(frame, [RUN1 - 6, RUN1 + 14], [0, 360], { ...clamp, easing: ease.expoOut });
  const spin2 = interpolate(frame, [RUN2 - 6, RUN2 + 14], [0, 360], { ...clamp, easing: ease.expoOut });
  const swap = interpolate(frame, [RUN2 - 6, RUN2 + 4], [0, 1], { ...clamp, easing: ease.expoOut });
  const pulse = Math.max(
    interpolate(frame, [RUN1 - 6, RUN1, RUN1 + 16], [0, 1, 0], clamp),
    interpolate(frame, [RUN2 - 6, RUN2, RUN2 + 16], [0, 1, 0], clamp),
  );
  return (
    <div style={{
      ...style, position: 'absolute', left: BOX.x, top: BOX.y, width: BOX.w, height: BOX.h, boxSizing: 'border-box',
      borderRadius: theme.radius.card, background: pulse > 0.1 ? theme.accentSoft : theme.card,
      boxShadow: `inset 0 0 0 1px ${pulse > 0.2 ? theme.accent : theme.line}, 0 0 ${40 * pulse}px ${theme.accentSoft}`,
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12,
    }}>
      <RotateCw size={44} strokeWidth={1.5} color={theme.accent} style={{ transform: `rotate(${spin1 + spin2}deg)` }} />
      <div style={{ fontFamily: theme.fontBody, fontWeight: 500, fontSize: 28, color: theme.text }}>replay</div>
      <div style={{ position: 'relative', height: 28, width: '100%', overflow: 'hidden', fontFamily: theme.fontBody, fontSize: 22, color: theme.muted, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
        <div style={{ position: 'absolute', inset: 0, transform: `translateY(${-swap * 100}%)`, opacity: 1 - swap }}>run 1</div>
        <div style={{ position: 'absolute', inset: 0, transform: `translateY(${(1 - swap) * 100}%)`, opacity: swap }}>run 2</div>
      </div>
    </div>
  );
};

const Row: React.FC<{ r: (typeof ROWS)[number]; delay: number }> = ({ r, delay }) => {
  const style = useEnter(delay, { from: 'left', distance: 36, frames: 14 });
  return (
    <div style={{ ...style, height: ROW_H, display: 'flex', alignItems: 'center', gap: 10, padding: '0 18px', fontFamily: theme.fontBody, fontSize: 26, fontVariantNumeric: 'tabular-nums' }}>
      <span style={{ color: theme.faint, width: 80, flex: 'none' }}>{r.t}s</span>
      <span style={{ color: theme.text, fontWeight: 500, flex: 1 }}>{r.name}</span>
      <span style={{ color: theme.muted }}>{r.obj}</span>
    </div>
  );
};

const Column: React.FC<{ x: number; label: string; start: number }> = ({ x, label, start }) => {
  const head = useEnter(start - 2, { from: 'below', distance: 20, frames: 12 });
  return (
    <div style={{ position: 'absolute', left: x, top: ROWS_TOP - 64, width: COL_W }}>
      <div style={{ ...head, height: 52, display: 'flex', alignItems: 'center', padding: '0 18px', fontFamily: theme.fontBody, fontWeight: 500, fontSize: 22, letterSpacing: '0.08em', textTransform: 'uppercase', color: theme.muted }}>
        {label}
      </div>
      <div style={{ marginTop: 12 }}>
        {ROWS.map((r, i) => <Row key={i} r={r} delay={start + stagger(i, 3)} />)}
      </div>
    </div>
  );
};

/** Alignment band behind row i: lights when its run-2 twin lands, then rests as a hairline. */
const Band: React.FC<{ i: number }> = ({ i }) => {
  const frame = useCurrentFrame();
  const d = RUN2 + stagger(i, 3) + 6;
  const lit = interpolate(frame, [d, d + 4, d + 20], [0, 1, 0.25], clamp);
  const grow = interpolate(frame - d, [0, 12], [0, 1], { ...clamp, easing: ease.expoOut });
  return (
    <div style={{
      position: 'absolute', left: COL1, top: ROWS_TOP + i * ROW_H + 3, width: COL2 + COL_W - COL1, height: ROW_H - 6,
      borderRadius: theme.radius.control * 2, background: theme.accentSoft, opacity: lit,
      boxShadow: `inset 0 0 0 1px ${theme.accent}`, transform: `scaleX(${grow})`, transformOrigin: 'left',
    }} />
  );
};

export default function Scene(_: SceneProps) {
  const frame = useCurrentFrame();
  const done = useSpring(DONE, springs.precise);
  const doneOpacity = interpolate(frame, [DONE, DONE + 5], [0, 1], clamp);
  // Ambient tilt on the whole pipeline (gentle).
  const tiltY = Math.sin((frame / 240) * Math.PI * 2) * 2;
  const drift = interpolate(frame, [0, 102], [8, -8], { ...clamp, easing: ease.gentle });
  // Packets travelling along the fixture → box connector.
  const packets = [0, 1, 2].map((k) => {
    const p = ((frame - 14 + k * 9) % 27) / 27;
    return frame < 14 ? -1 : p;
  });
  const y = BOX.y + BOX.h / 2;
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 1160 - 700, width: 1400, top: 96 }}>
        <Reveal text="Same input, same events" size={72} accent={['events']} delay={0} />
      </div>

      <AbsoluteFill style={{ perspective: 2000 }}>
        <AbsoluteFill style={{ transform: `rotateY(${tiltY}deg) translateY(${drift}px)` }}>
          <FixtureCard />
          <LeaderLine from={{ x: CARD.x + CARD.w, y }} to={{ x: BOX.x, y }} delay={8} dot={false} />
          {packets.map((p, k) => p >= 0 && (
            <div key={k} style={{
              position: 'absolute', left: CARD.x + CARD.w + p * (BOX.x - CARD.x - CARD.w) - 5, top: y - 5, width: 10, height: 10,
              borderRadius: 2, background: theme.accent, opacity: Math.sin(p * Math.PI),
            }} />
          ))}
          <ReplayBox />
          <LeaderLine from={{ x: BOX.x + BOX.w, y }} to={{ x: COL1 - 20, y: ROWS_TOP + ROW_H * 4 }} delay={RUN1 - 6} />
          {ROWS.map((_, i) => <Band key={i} i={i} />)}
          <Column x={COL1} label="Run 1" start={RUN1} />
          <Column x={COL2} label="Run 2" start={RUN2} />
          <div style={{
            position: 'absolute', left: COL1, width: COL2 + COL_W - COL1, top: ROWS_TOP + ROWS.length * ROW_H + 34,
            display: 'flex', justifyContent: 'center', opacity: doneOpacity,
            transform: `scale(${0.9 + 0.1 * done}) translateY(${(1 - done) * 16}px)`, filter: `blur(${(1 - done) * 6}px)`,
          }}>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 12, padding: '12px 22px', borderRadius: theme.radius.control * 2,
              background: theme.accentSoft, boxShadow: `inset 0 0 0 1px ${theme.accent}`,
              fontFamily: theme.fontBody, fontWeight: 500, fontSize: 28, color: theme.text,
            }}>
              <Check size={28} strokeWidth={2} color={theme.accent} />
              identical, row for row
            </div>
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
