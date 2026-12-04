// Two compositions from one storyboard: 16:9 and 9:16.
import React from 'react';
import { Composition } from 'remotion';
import { ProductVideo } from './ProductVideo';
import { storyboard } from './storyboard';
import { placeScenes } from './lib/timeline';
import { layouts } from './layout';
import type { Format } from './types';

export const COMPOSITION_IDS: Record<Format, string> = { landscape: 'Video-16x9', vertical: 'Video-9x16' };

export const Root: React.FC = () => (
  <>
    {(Object.keys(COMPOSITION_IDS) as Format[]).map((format) => (
      <Composition
        key={format}
        id={COMPOSITION_IDS[format]}
        component={ProductVideo}
        width={layouts[format].width}
        height={layouts[format].height}
        fps={storyboard.fps}
        durationInFrames={placeScenes(storyboard.scenes[format], storyboard.fps).total}
        defaultProps={{ storyboard, format, debug: false }}
      />
    ))}
  </>
);
