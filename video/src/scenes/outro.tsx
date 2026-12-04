// Archetype: closing call to action.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { SceneProps } from '../types';
import { layouts } from '../layout';
import { Cta, LightSweep } from '../kit';

export default function Outro({ format }: SceneProps) {
  const L = layouts[format];
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <LightSweep delay={30}>
        <div style={{ padding: 40 }}><Cta title="Product" action="Try it today" url="example.com" size={L.type.hero} /></div>
      </LightSweep>
    </AbsoluteFill>
  );
}
