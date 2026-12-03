import type { Intrinsics } from "../../domain/camera/camera.js"
import type { Pt, Vec3 } from "../../domain/math/types.js"

export type Unsubscribe = () => void

export interface MarkerDetection {
  readonly id: number
  /** Four corners in pixels in ArucoDetector order: top-left, top-right, bottom-right, bottom-left. Distorted image coordinates, subpixel refined by the adapter. */
  readonly corners: readonly [Pt, Pt, Pt, Pt]
  /** Optional sharpness estimate from the adapter: 0 = sharp, 1 = very blurred. */
  readonly blur?: number
}

/** Direction of gravity ("down") expressed in the camera frame. The adapter does the device-to-camera rotation. */
export interface MotionSample {
  readonly gravity: Vec3
}

export interface DetectionFrame {
  /** Milliseconds on the source timeline (virtual in replay). */
  readonly t: number
  readonly intrinsics: Intrinsics
  readonly markers: readonly MarkerDetection[]
  readonly motion?: MotionSample
}

/** Input port: any source of marker detections (browser camera, replay, wearable camera, ...). */
export interface DetectionInput {
  subscribe(cb: (frame: DetectionFrame) => void): Unsubscribe
  start(): Promise<void>
  stop(): void
}

/** Optional input port: device motion (gravity). */
export interface MotionInput {
  subscribe(cb: (sample: MotionSample) => void): Unsubscribe
}
