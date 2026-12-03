import type { MarkerDetection } from "@tangible/core"

export type ToWorker =
  | { readonly type: "init"; readonly dictionary: string }
  | { readonly type: "frame"; readonly seq: number; readonly width: number; readonly height: number; readonly buffer: ArrayBuffer }

export type FromWorker =
  | { readonly type: "ready" }
  | { readonly type: "error"; readonly message: string }
  | { readonly type: "detections"; readonly seq: number; readonly markers: MarkerDetection[]; readonly ms: number }
