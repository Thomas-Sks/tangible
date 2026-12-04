// Archetype: kinetic headline + supporting chips. Replace the copy per project.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Sparkles, Zap } from 'lucide-react';
import type { SceneProps } from '../types';
import { layouts } from '../layout';
import { Chip, Reveal, useExit } from '../kit';

export default function Intro({ format }: SceneProps) {
  const L = layouts[format];
  const exit = useExit(120);
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', ...exit }}>
      <div style={{ width: L.safe.w, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 44 }}>
        <Reveal text="Your product, in one clear sentence" accent={['clear']} size={L.type.hero * 0.8} maxWidth={L.safe.w} />
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Chip icon={Zap} text="First benefit" delay={22} tone="accent" size={L.type.label} />
          <Chip icon={Sparkles} text="Second benefit" delay={27} size={L.type.label} />
        </div>
      </div>
    </AbsoluteFill>
  );
}
