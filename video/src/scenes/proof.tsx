// Archetype: headline + animated comparison chart with one highlighted bar.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { SceneProps } from '../types';
import { layouts } from '../layout';
import { BarCompare, Reveal } from '../kit';

export default function Proof({ format }: SceneProps) {
  const L = layouts[format];
  const v = format === 'vertical';
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: v ? 70 : 64 }}>
        <Reveal text="Three times faster than before" accent={['three', 'times']} size={L.type.headline} maxWidth={L.safe.w} />
        <BarCompare
          width={v ? L.safe.w : 1200}
          labelSize={v ? 30 : 32}
          delay={10}
          items={[
            { label: 'Before', value: 30, display: '30 min' },
            { label: 'Others', value: 22, display: '22 min' },
            { label: 'Now', value: 10, display: '10 min', highlight: true },
          ]}
        />
      </div>
    </AbsoluteFill>
  );
}
