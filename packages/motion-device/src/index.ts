import type { MotionInput, MotionSample, Unsubscribe, Vec3 } from "@tangible/core"

/**
 * Gravity ("down") in the OpenCV frame of the REAR camera, from `accelerationIncludingGravity` (W3C device frame:
 * x right, y toward the top of the screen, z out of the screen), for a given screen orientation angle.
 * At rest the accelerometer reads +g opposite to gravity, so down = -a. Rear camera: x right, y down, z out of the back.
 * Apple documents the same axes for iOS Safari; the sign convention must be checked on a real device (spike).
 */
export function gravityInCamera(acc: { x: number; y: number; z: number }, screenAngleDeg = 0, facing: "environment" | "user" = "environment"): Vec3 | null {
  const n = Math.hypot(acc.x, acc.y, acc.z)
  if (!(n > 1)) return null
  // Undo the screen rotation so x/y follow the image axes.
  const a = (screenAngleDeg * Math.PI) / 180
  const dx = -acc.x / n, dy = -acc.y / n, dz = -acc.z / n
  const ix = dx * Math.cos(a) - dy * Math.sin(a)
  const iy = dx * Math.sin(a) + dy * Math.cos(a)
  return facing === "environment" ? [ix, -iy, -dz] : [-ix, -iy, dz]
}

export interface DeviceMotionOptions {
  readonly facing?: "environment" | "user"
  /** Low-pass factor in (0, 1]; lower = smoother. */
  readonly smoothing?: number
}

/** MotionInput adapter. Call `requestPermission()` from a user gesture first on iOS. */
export function deviceMotion(opts: DeviceMotionOptions = {}): MotionInput & { requestPermission(): Promise<boolean> } {
  const alpha = opts.smoothing ?? 0.2
  return {
    async requestPermission() {
      const E = (globalThis as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent
      if (!E) return false
      if (typeof E.requestPermission === "function") return (await E.requestPermission()) === "granted"
      return true
    },
    subscribe(cb: (m: MotionSample) => void): Unsubscribe {
      let g: Vec3 | null = null
      const onMotion = (e: DeviceMotionEvent) => {
        const acc = e.accelerationIncludingGravity
        if (!acc || acc.x === null || acc.y === null || acc.z === null) return
        const angle = (screen.orientation?.angle ?? 0)
        const now = gravityInCamera({ x: acc.x, y: acc.y, z: acc.z }, angle, opts.facing ?? "environment")
        if (!now) return
        g = g ? [g[0] + alpha * (now[0] - g[0]), g[1] + alpha * (now[1] - g[1]), g[2] + alpha * (now[2] - g[2])] : now
        cb({ gravity: g })
      }
      addEventListener("devicemotion", onMotion)
      return () => removeEventListener("devicemotion", onMotion)
    },
  }
}
