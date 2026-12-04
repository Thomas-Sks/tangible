// Runtime data model. storyboard.ts holds plain data (no React) so scripts can
// compute timings; scene components live in src/scenes/ and are looked up by id.
import type { Caption } from '@remotion/captions';
import type { TransitionName } from './kit/transitions';

export type CaptureEvent =
  | { t: number; type: 'move'; x: number; y: number }
  | { t: number; type: 'click'; x: number; y: number; zoom?: boolean; hold?: number; nav?: boolean; label?: string }
  | { t: number; type: 'mark'; name: string };

/** Written by capture/recorder.mjs next to the screen recording. */
export interface Capture {
  video: string;
  width: number;
  height: number;
  scale: number;
  fps: number;
  duration: number;
  events: CaptureEvent[];
}

export interface CaptureRange {
  dir: string; // folder in public/
  data: Capture;
  from: number | string; // seconds or mark name
  to: number | string;
  rate?: number; // playback speed, ≤ 2
}

export type SfxKind = 'whoosh' | 'whip' | 'click' | 'switch' | 'ding';

export interface SceneSpec {
  id: string; // matches src/scenes/<id>.tsx and plan/storyboard.json
  durationS?: number; // motion scenes; product scenes take their length from `capture`
  capture?: CaptureRange;
  /** How this scene enters (ignored on the first scene). */
  transition?: { name: TransitionName; frames?: number };
  say?: string; // spoken line, also the script captions
  sfx?: { atS: number; kind: SfxKind; volume?: number }[]; // extra cues, scene-relative
}

export type Format = 'landscape' | 'vertical';

export interface Storyboard {
  fps: number;
  targetS: Record<Format, number>; // requested by the user
  facecam: { reserve: boolean; src?: string; offsetS?: number };
  captions: 'script' | 'none' | { transcript: Caption[] };
  sound: { transitions: boolean; clicks: boolean; volume: number };
  music?: { src: string; volume?: number };
  scenes: Record<Format, SceneSpec[]>;
}

export interface SceneProps {
  spec: SceneSpec;
  format: Format;
  facecam: boolean;
}
