# Task: "Physical book" page turner

Build a TypeScript module `src/book.ts` exporting:

```ts
export interface Frame {
  t: number                                   // capture time, ms
  intrinsics: { fx: number; fy: number; cx: number; cy: number; width: number; height: number }
  markers: { id: number; corners: [[number, number], [number, number], [number, number], [number, number]] }[]
}
export type PageEvent = { t: number; page: number }   // emitted each time the page changes
export function pages(frames: Frame[]): PageEvent[]
```

Physical setup: a webcam fixed above a desk, looking down. A 9 cm square card is the "book". Each face carries one 6 cm ArUco marker (DICT_4X4_50), printed in the centre: face A = marker id 3, face B = marker id 4. Corners are the detector's output in pixel coordinates, order top-left, top-right, bottom-right, bottom-left of the printed marker.

The reader turns the page by flipping the card over (A -> B goes to the next page, B -> A goes back). The page starts at 0 and the first face seen defines the starting state (no event for it). Emit `{ t, page }` once per real flip, with t the time of the frame where the new face is confirmed.

Real-life conditions you must handle:
- detector noise (corner jitter of a fraction of a pixel), missed frames, the hand hiding the card for up to ~1 s during a flip (the card may reappear on the same face: no page change);
- the card shown at a very grazing angle or tiny / far away must not cause a page change;
- a stray marker with another id somewhere in view must be ignored;
- a single spurious frame of the other face (misdetection) must not turn the page;
- frames are 30 fps; total sessions up to 20 s.

Deliverables: `src/book.ts` and your own tests. Use Node + TypeScript + Vitest. When done, report what you built and how you tested it.
