// Scene 9 · contains-stack: four layer cards exploded on Z; the camera travels layer to layer on the cues.
import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import type { SceneProps } from '../types';
import { theme } from '../theme';
import { layouts } from '../layout';
import { Counter, ease, LightSweep, Reveal, stagger, useEnter } from '../kit';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const MONO = 'ui-monospace, "DejaVu Sans Mono", "Liberation Mono", monospace';

// Cue frames (scene-relative, aligned with the storyboard whooshes at 3.4 / 6.9 / 9.9 s): 9a 0 · 9b 3.5 s · 9c 7.0 s · 9d 10.0 s.
const CUES = [0, 105, 210, 300];
const MOVE = 24; // dramatic camera move per layer
const DZ = 600; // Z travel per layer
const DY = 250; // layers climb as they recede, so the next one peeks above

/** Camera position in layer units (0 = core in front, 3 = Kiro). */
function useCamera() {
  const frame = useCurrentFrame();
  const intro = interpolate(frame, [0, 30], [-0.45, 0], { ...clamp, easing: ease.expoOut });
  let cam = intro;
  let bump = 0;
  for (let i = 1; i < CUES.length; i++) {
    const p = interpolate(frame, [CUES[i], CUES[i] + MOVE], [0, 1], { ...clamp, easing: ease.dramatic });
    cam += p;
    bump += Math.sin(p * Math.PI);
  }
  return { cam, rx: 6 + 8 * bump, frame };
}

export default function Scene({ format }: SceneProps) {
  const L = layouts[format];
  const { cam, rx, frame } = useCamera();
  const left = 470; // right of the facecam column
  const right = L.safe.x + L.safe.w;
  const w = 1240, h = 560; // card height = tallest layer content + padding
  const x = (left + right) / 2 - w / 2;
  const y = 530 - h / 2; // same visual center as before
  const ph = (frame / 240) * Math.PI * 2;
  const ry = Math.sin(ph) * 4;
  const tiltX = Math.cos(ph) * 1.5;

  const layers = [Core, Bricks, Mcp, Kiro];

  return (
    <AbsoluteFill style={{ perspective: 2000, perspectiveOrigin: `${x + w / 2}px ${y + h / 2}px` }}>
      <div style={{
        position: 'absolute', left: x, top: y, width: w, height: h, transformStyle: 'preserve-3d',
        transform: `rotateX(${rx + tiltX}deg) rotateY(${ry}deg) translate3d(0, ${DY * cam}px, ${DZ * cam}px)`,
      }}>
        {layers.map((Layer, k) => {
          const rel = cam - k; // > 0: the camera has passed it; < 0: it waits deeper
          const passed = Math.max(0, rel);
          const depth = Math.max(0, -rel);
          const opacity = interpolate(passed, [0, 0.45], [1, 0], clamp) * interpolate(depth, [0, 3], [1, 0.55], clamp);
          const blur = passed * 22 + Math.max(0, depth - 1) * 2;
          const bright = interpolate(depth, [0, 1, 3], [1, 0.62, 0.4], clamp);
          return (
            <div key={k} style={{
              position: 'absolute', inset: 0, opacity,
              transform: `translate3d(0, ${-DY * k}px, ${-DZ * k}px)`,
              filter: `brightness(${bright}) blur(${blur}px)`,
            }}>
              <Card focus={1 - Math.min(1, Math.abs(rel))}><Layer cue={CUES[k]} /></Card>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

const Card: React.FC<{ focus: number; children: React.ReactNode }> = ({ focus, children }) => (
  <div style={{
    position: 'absolute', inset: 0, borderRadius: theme.radius.card, background: theme.panel,
    border: `1px solid ${theme.line}`, boxShadow: '0 50px 120px rgba(0,0,0,0.55)', overflow: 'hidden',
  }}>
    {/* accent edge on the focused layer */}
    <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: theme.accent, opacity: focus }} />
    <div style={{ position: 'absolute', inset: 0, padding: '40px 56px' }}>{children}</div>
  </div>
);

const Path: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ fontFamily: MONO, fontSize: 22, color: theme.muted, letterSpacing: '-0.01em', marginBottom: 14 }}>{text}</div>
);

const Title: React.FC<{ text: string; cue: number; accent?: string[] }> = ({ text, cue, accent }) => (
  <Reveal text={text} size={56} align="left" delay={Math.max(2, cue - 40)} accent={accent} />
);

const tag = (accent: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 12, padding: '10px 18px', borderRadius: theme.radius.control * 2,
  background: accent ? theme.accentSoft : theme.card, border: `1px solid ${accent ? theme.accent : theme.line}`,
  color: accent ? theme.text : theme.body, fontFamily: theme.fontBody, fontWeight: 500, fontSize: 28, whiteSpace: 'nowrap',
});

// 9a · packages/core (README: "Pure TS, depends only on zod … No DOM, no OpenCV, no clock.")
const Core: React.FC<{ cue: number }> = ({ cue }) => {
  const badge = useEnter(cue + 24, { from: 'scale', frames: 16 });
  const code = useEnter(cue + 34, { from: 'below', distance: 24, frames: 18 });
  const nos = ['No DOM', 'No OpenCV', 'No clock'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Path text="packages/core" />
      <Title text="A pure TypeScript core" cue={cue + 4} accent={['TypeScript']} />
      <div style={{ marginTop: 44, display: 'flex', alignItems: 'center', gap: 28 }}>
        <div style={badge}><LightSweep delay={cue + 44} frames={21} radius={6}><span style={tag(true)}>depends on: zod</span></LightSweep></div>
      </div>
      <div style={{ ...code, marginTop: 36, padding: '22px 28px', borderRadius: theme.radius.card, background: theme.canvas, border: `1px solid ${theme.line}`, fontFamily: MONO, fontSize: 26, whiteSpace: 'pre', width: 'fit-content' }}>
        <span style={{ color: theme.text }}>"dependencies"</span><span style={{ color: theme.muted }}>: {'{ '}</span>
        <span style={{ color: theme.text }}>"zod"</span><span style={{ color: theme.muted }}>: </span><span style={{ color: theme.body }}>"^4.6.7"</span>
        <span style={{ color: theme.muted }}>{' }'}</span>
      </div>
      <div style={{ marginTop: 'auto', display: 'flex', gap: 18 }}>
        {nos.map((n, i) => <div key={n} style={useEnterFixed(cue + 58 + stagger(i, 5))}><span style={tag(false)}>{n}</span></div>)}
      </div>
    </div>
  );
};

// Hooks inside .map: fixed count per render, safe.
const useEnterFixed = (delay: number) => useEnter(delay, { from: 'below', distance: 24, frames: 16 });

// 9b · the six kit packages (README layout table)
const BRICKS = [
  ['source-browser', 'OpenCV.js worker'],
  ['source-phone', 'phone camera, WebRTC'],
  ['source-replay', 'replay and record'],
  ['three', 'Three.js anchors'],
  ['motion-device', 'device motion'],
  ['devtools', 'overlay, marker sheets'],
];
const Bricks: React.FC<{ cue: number }> = ({ cue }) => (
  <div>
    <Path text="packages/*" />
    <Title text="Optional bricks" cue={cue + 4} accent={['Optional']} />
    <div style={{ marginTop: 48, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24 }}>
      {BRICKS.map(([name, role], i) => <Brick key={name} name={name} role={role} delay={cue - 30 + stagger(i, 6)} accent={name === 'devtools'} />)}
    </div>
  </div>
);
const Brick: React.FC<{ name: string; role: string; delay: number; accent: boolean }> = ({ name, role, delay, accent }) => {
  const st = useEnter(delay, { from: 'scale', frames: 16 });
  return (
    <div style={{ ...st, padding: '30px 28px', borderRadius: theme.radius.card, background: accent ? theme.accentSoft : theme.card, border: `1px solid ${accent ? theme.accent : theme.line}` }}>
      <div style={{ fontFamily: MONO, fontSize: 28, color: theme.text, letterSpacing: '-0.02em' }}>{name}</div>
      <div style={{ marginTop: 8, fontFamily: theme.fontBody, fontSize: 26, color: theme.body }}>{role}</div>
    </div>
  );
};

// 9c · packages/mcp/src/server.ts registerTool names
const TOOLS = ['list_events', 'validate_registry', 'register_object', 'generate_marker_sheet', 'synthesize_fixture', 'run_replay', 'scaffold_app'];
const Mcp: React.FC<{ cue: number }> = ({ cue }) => (
  <div>
    <Path text="packages/mcp" />
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 22 }}>
      <Title text="An MCP server," cue={cue + 4} />
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
        <Counter value={7} size={56} delay={cue + 14} color={theme.accent} />
        <Reveal text="tools" size={56} align="left" delay={cue + 14} />
      </div>
    </div>
    <div style={{ marginTop: 44, display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 28, rowGap: 16 }}>
      {TOOLS.map((t, i) => <Tool key={t} name={t} delay={cue - 30 + stagger(i, 5)} />)}
    </div>
  </div>
);
const Tool: React.FC<{ name: string; delay: number }> = ({ name, delay }) => {
  const st = useEnter(delay, { from: 'left', distance: 30, frames: 16 });
  return (
    <div style={{ ...st, display: 'flex', alignItems: 'center', gap: 16, padding: '14px 20px', borderRadius: theme.radius.control * 2, background: theme.card, border: `1px solid ${theme.line}` }}>
      <div style={{ width: 9, height: 9, borderRadius: 9, background: theme.accent }} />
      <span style={{ fontFamily: MONO, fontSize: 28, color: theme.text, letterSpacing: '-0.02em' }}>{name}</span>
    </div>
  );
};

// 9d · .kiro/steering, .kiro/specs, .kiro/hooks, power/skills
const KIRO = [
  { n: 7, label: 'steering files', items: ['architecture', 'camera', 'events', 'pitfalls', 'product', 'structure', 'tech'] },
  { n: 3, label: 'specs', items: ['core', 'card-game', 'talking-objects'] },
  { n: 5, label: 'hooks', items: ['core-regression', 'ghost-integrity', 'guard-architecture', 'registry-check', 'task-check'] },
  { n: 3, label: 'skills', prefix: 'Power', items: ['add-detection-source', 'build-tangible-app', 'write-ghost-test'] },
];
const Kiro: React.FC<{ cue: number }> = ({ cue }) => (
  <div>
    <Path text=".kiro/  ·  power/" />
    <Title text="For Kiro" cue={cue + 4} accent={['Kiro']} />
    <div style={{ marginTop: 34, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20 }}>
      {KIRO.map((k, i) => <Stat key={k.label} {...k} delay={cue + 16 + stagger(i, 7)} />)}
    </div>
  </div>
);
const Stat: React.FC<{ n: number; label: string; prefix?: string; items: string[]; delay: number }> = ({ n, label, prefix, items, delay }) => {
  const st = useEnter(delay, { from: 'below', distance: 30, frames: 18 });
  const frame = useCurrentFrame();
  return (
    <div style={{ ...st, padding: '22px 18px 22px 22px', borderRadius: theme.radius.card, background: theme.card, border: `1px solid ${theme.line}` }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, height: 72 }}>
        {prefix && <span style={{ fontFamily: theme.fontDisplay, fontWeight: 600, fontSize: 40, color: theme.text, letterSpacing: theme.tracking(40) }}>{prefix},</span>}
        <Counter value={n} size={prefix ? 56 : 72} delay={delay + 4} color={theme.accent} />
      </div>
      <div style={{ marginTop: 6, fontFamily: theme.fontBody, fontWeight: 500, fontSize: 28, color: theme.text }}>{label}</div>
      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((it, j) => (
          <div key={it} style={{
            fontFamily: MONO, fontSize: 19, color: theme.muted, letterSpacing: '-0.03em', whiteSpace: 'nowrap',
            opacity: interpolate(frame - delay - 12 - j * 2, [0, 8], [0, 1], clamp),
          }}>{it}</div>
        ))}
      </div>
    </div>
  );
};
