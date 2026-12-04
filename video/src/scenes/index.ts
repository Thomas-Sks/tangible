// Scene registry: id (as in storyboard.ts) -> component. Scene builders add one line each.
import type React from 'react';
import type { SceneProps } from '../types';
import Intro from './intro';
import Proof from './proof';
import Outro from './outro';

export const scenes: Record<string, React.FC<SceneProps>> = {
  intro: Intro,
  proof: Proof,
  outro: Outro,
};
