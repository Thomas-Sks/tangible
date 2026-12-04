// Scene 7 · why-config: the real README snippet, spotlight on the config block, then on the handlers.
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { layouts } from '../layout';
import { ease, LightSweep, Marker, Reveal, springs, stagger, useEnter, useSpring } from '../kit';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const MONO = 'ui-monospace, "DejaVu Sans Mono", "Liberation Mono", monospace';

// Verbatim from README.md ("An app is one config and a few handlers").
const CODE = [
  'import { createTangible, preset } from "@tangible/core"',
  'import { browserCamera, systemClock } from "@tangible/source-browser"',
  '',
  'const t = await createTangible({',
  '  registry,                        // objects, markers, references, surfaces, zones, data',
  '  camera: preset("egocentric"),    // or { mobility: "fixed", reference: "marker" }',
  '  source: browserCamera(),         // or replaySource(fixture)',
  '  clock: systemClock(),',
  '})',
  't.on("focus", ({ object, confidence }) => { /* app logic */ })',
  't.on("near", ({ a, b }) => { /* app logic */ })',
  't.on("uncertain", ({ object }) => { /* never guess: ask the user to retry */ })',
];
const CONFIG = [3, 8] as const;
const HANDLERS = [9, 11] as const;
const KEYWORDS = new Set(['import', 'from', 'const', 'await']);

// Timeline (frames): push-cut in 0–12, lines rise 4–30, config spotlight 24–72, handlers 64→end, push out 101–117.
const CFG_IN = 24;
const HND_IN = 64;

/** Minimal TS highlighter: colors from theme tokens only, one accent (keywords). */
function highlight(line: string, markWord?: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\/\/.*$|\/\*.*?\*\/)|("[^"]*")|([A-Za-z_$][\w$]*)|(\s+)|([^\sA-Za-z_$"]+)/g;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(line))) {
    const [tok, comment, str, word] = m;
    let color: string = theme.muted;
    if (comment) color = theme.faint;
    else if (str) color = theme.text;
    else if (word) {
      const rest = line.slice(m.index + tok.length);
      if (KEYWORDS.has(word)) color = theme.accent;
      else if (/^\s*\(/.test(rest)) color = theme.text; // calls
      else if (/^:/.test(rest)) color = theme.muted; // keys
      else color = theme.body;
    }
    out.push(word && word === markWord
      ? <Marker key={i++} delay={CFG_IN + 6} frames={14}><span style={{ color: theme.text }}>{tok}</span></Marker>
      : <span key={i++} style={{ color }}>{tok}</span>);
  }
  return out;
}

export default function Scene({ format }: SceneProps) {
  const frame = useCurrentFrame();
  const L = layouts[format];
  const panelX = 470; // right of the facecam column (x 96–442)
  const panelW = L.safe.x + L.safe.w - panelX; // → 1824
  const codeSize = 23;
  const lineH = Math.round(codeSize * 1.62);

  // Frame: heavy spring + ambient tilt (3° X, 4° Y, 240-frame period, gentle).
  const s = useSpring(0, springs.heavy);
  const ph = (frame / 240) * Math.PI * 2;
  const panelIn: React.CSSProperties = {
    opacity: interpolate(frame, [0, 6], [0, 1], clamp),
    transform: `perspective(2000px) translateY(${(1 - s) * 60}px) scale(${0.94 + 0.06 * s}) rotateX(${Math.sin(ph) * 1.5 + (1 - s) * 8}deg) rotateY(${-Math.cos(ph) * 2}deg)`,
    filter: `blur(${(1 - s) * 8}px)`,
  };

  // Spotlights: rest dims to 35 %, target block scales 1.08.
  const cfg = interpolate(frame, [CFG_IN, CFG_IN + 14, HND_IN - 2, HND_IN + 8], [0, 1, 1, 0], { ...clamp, easing: ease.smooth });
  const hnd = interpolate(frame, [HND_IN, HND_IN + 14], [0, 1], { ...clamp, easing: ease.smooth });
  const anyFocus = Math.max(cfg, hnd);
  const dimFor = (i: number) => {
    const focus = i >= CONFIG[0] && i <= CONFIG[1] ? cfg : i >= HANDLERS[0] && i <= HANDLERS[1] ? hnd : 0;
    return 1 - 0.65 * anyFocus * (1 - focus);
  };

  const label = useEnter(10, { from: 'left', distance: 24, frames: 16 });
  const tag1 = useEnter(CFG_IN + 8, { from: 'right', distance: 24, frames: 16 });
  const tag2 = useEnter(HND_IN + 8, { from: 'right', distance: 24, frames: 16 });

  const block = (range: readonly [number, number], k: number, markWord?: string) => (
    <div style={{ position: 'relative', width: 'fit-content', margin: '0 -20px', padding: '4px 20px', transform: `scale(${1 + 0.08 * k})`, transformOrigin: '20px 50%', zIndex: k > 0 ? 2 : 1 }}>
      <div style={{ position: 'absolute', inset: 0, borderRadius: theme.radius.card, background: theme.elevated, opacity: 0.9 * k, boxShadow: `0 ${24 * k}px ${60 * k}px rgba(0,0,0,${0.45 * k})` }} />
      <div style={{ position: 'absolute', inset: 0, borderRadius: theme.radius.card, border: `1px solid ${theme.accent}`, opacity: 0.6 * k }} />
      <div style={{ position: 'relative' }}>
        {CODE.slice(range[0], range[1] + 1).map((ln, j) => <CodeLine key={j} i={range[0] + j} text={ln} lineH={lineH} dim={dimFor(range[0] + j)} markWord={markWord} />)}
      </div>
    </div>
  );

  const tagStyle: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 10, padding: '8px 16px', borderRadius: theme.radius.control * 2,
    background: theme.accentSoft, border: `1px solid ${theme.accent}`, color: theme.text, fontFamily: theme.fontBody, fontWeight: 500, fontSize: 26,
  };

  return (
    <AbsoluteFill>
      {/* Front: headline (masked word reveal) */}
      <div style={{ position: 'absolute', left: panelX, top: L.headlineY, width: panelW }}>
        <Reveal text="One config, a few handlers" size={L.type.headline} accent={['config', 'handlers']} align="left" delay={3} />
      </div>

      {/* Mid: code window */}
      <div style={{ position: 'absolute', left: panelX, top: 214, width: panelW, ...panelIn }}>
        <LightSweep delay={16} frames={21} radius={theme.radius.card}>
          <div style={{ background: theme.panel, borderRadius: theme.radius.card, border: `1px solid ${theme.line}` }}>
            <div style={{ height: 54, display: 'flex', alignItems: 'center', gap: 10, padding: '0 22px', borderBottom: `1px solid ${theme.line}` }}>
              {[0, 1, 2].map((d) => <div key={d} style={{ width: 12, height: 12, borderRadius: 12, background: theme.elevated }} />)}
              <div style={{ ...label, marginLeft: 16, fontFamily: theme.fontBody, fontSize: 22, color: theme.muted }}>README.md</div>
              <div style={{ flex: 1 }} />
              <div style={{ position: 'relative', height: 44, minWidth: 260 }}>
                <div style={{ position: 'absolute', right: 0, top: 0, ...tag1, opacity: (tag1.opacity as number) * (1 - hnd) }}><span style={tagStyle}>1 config</span></div>
                <div style={{ position: 'absolute', right: 0, top: 0, ...tag2 }}><span style={tagStyle}>3 handlers</span></div>
              </div>
            </div>
            <div style={{ padding: '24px 32px 28px', fontFamily: MONO, fontSize: codeSize, letterSpacing: '-0.02em', whiteSpace: 'pre' }}>
              {CODE.slice(0, 3).map((ln, i) => <CodeLine key={i} i={i} text={ln} lineH={lineH} dim={dimFor(i)} />)}
              {block(CONFIG, cfg, 'createTangible')}
              {block(HANDLERS, hnd)}
            </div>
          </div>
        </LightSweep>
      </div>
    </AbsoluteFill>
  );
}

/** One code line rising from a mask, staggered by line index. */
const CodeLine: React.FC<{ i: number; text: string; lineH: number; dim: number; markWord?: string }> = ({ i, text, lineH, dim, markWord }) => {
  const frame = useCurrentFrame();
  const d = 4 + stagger(i, 2);
  const t = interpolate(frame - d, [0, 14], [0, 1], { ...clamp, easing: ease.expoOut });
  const o = interpolate(frame - d, [0, 5], [0, 1], clamp);
  return (
    <div style={{ height: lineH, lineHeight: `${lineH}px`, overflow: 'hidden', opacity: dim }}>
      <div style={{ transform: `translateY(${(1 - t) * 100}%)`, opacity: o, filter: `blur(${(1 - t) * 4}px)` }}>
        {text ? highlight(text, markWord && text.startsWith('const') ? markWord : undefined) : ' '}
      </div>
    </div>
  );
};
