// Product on one side (~62% of the width), explainer panel on the other (16:9).
// In 9:16 the panel sits above the product window.
import React from 'react';
import type { Format } from '../types';
import { layouts, type Rect } from '../layout';

export const Split: React.FC<{
  format: Format;
  facecam: boolean;
  side?: 'left' | 'right'; // where the product goes
  ratio?: number;
  product: (rect: Rect) => React.ReactNode;
  panel: React.ReactNode;
}> = ({ format, facecam, side = 'left', ratio = 0.62, product, panel }) => {
  const L = layouts[format];
  const { productRect, panelRect } = L.split({ side, ratio, facecam });
  return (
    <>
      {product(productRect)}
      <div style={{ position: 'absolute', left: panelRect.x, top: panelRect.y, width: panelRect.w, height: panelRect.h, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 28 }}>
        {panel}
      </div>
    </>
  );
};
