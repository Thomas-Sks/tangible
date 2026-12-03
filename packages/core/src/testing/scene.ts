import { project, type Intrinsics } from "../domain/camera/camera.js"
import type { CameraConfig } from "../domain/config.js"
import * as pose from "../domain/math/pose.js"
import * as quat from "../domain/math/quat.js"
import { createPrng, gaussian } from "../domain/math/prng.js"
import * as vec3 from "../domain/math/vec3.js"
import type { Pt, Vec3 } from "../domain/math/types.js"
import { markerCorners } from "../domain/pose/ippe.js"
import type { Registry } from "../domain/registry/registry.js"
import type { Fixture, FixtureFrame, FixtureMarker } from "./fixture.js"
import type { PoseFn } from "./paths.js"

export interface Occlusion { readonly marker?: number; readonly thing?: string; readonly fromMs: number; readonly toMs: number }

/** A scene in an arbitrary world frame. No assumption about which axis is up. */
export interface Scene {
  readonly name: string
  readonly description?: string
  readonly intrinsics: Intrinsics
  readonly camera: CameraConfig
  readonly fps: number
  readonly durationMs: number
  /** Camera pose in the world over time. */
  readonly cameraPose: PoseFn
  /** World pose of each object or reference by registry id; `null` at a given time = absent. */
  readonly things: Readonly<Record<string, PoseFn>>
  readonly noisePx?: number
  readonly seed?: number
  /** Markers seen more obliquely than this are not detected. Default 80. */
  readonly maxGrazingDeg?: number
  readonly minSidePx?: number
  readonly occlusions?: readonly Occlusion[]
  /** Gravity direction in the world frame; when set, each frame carries a motion sample in the camera frame. */
  readonly gravityWorld?: Vec3
  /** Blur value reported for every detection (default none). */
  readonly blur?: number
  /**
   * Real-world detection losses (default off). A real hand covers an object while turning it, and fast moves blur
   * markers so the detector misses them. Turn this on to test that an app survives real-world capture conditions.
   */
  readonly realism?: Realism
}

export interface Realism {
  /** Hide a thing entirely while it turns faster than this (a hand covers it), degrees per second. Default 120. */
  readonly handTurnDegPerSec?: number
  /** Drop a marker whose corners move more than this between frames (motion blur), pixels. Default 18. */
  readonly blurPxPerFrame?: number
}

/** Project a scene into detection frames, as a perfect-ish detector would (optionally noisy and occluded). */
export function synthesize(scene: Scene, registry: Registry): Fixture {
  const rand = createPrng(scene.seed ?? 1)
  const k = scene.intrinsics
  const maxCos = Math.cos(((scene.maxGrazingDeg ?? 80) * Math.PI) / 180)
  const minSide = scene.minSidePx ?? 12
  const ids = [...registry.markers.keys()].sort((a, b) => a - b)
  const n = Math.floor((scene.durationMs / 1000) * scene.fps)
  const frames: FixtureFrame[] = []
  const realism = scene.realism
  const turnMax = ((realism?.handTurnDegPerSec ?? 120) * Math.PI) / 180
  const blurMax = realism?.blurPxPerFrame ?? 18
  const prevCorners = new Map<number, Pt[]>()
  const dtSec = 1 / scene.fps
  const turning = (thing: string, t: number): boolean => {
    if (!realism) return false
    const a = scene.things[thing]?.(t - dtSec * 1000), b = scene.things[thing]?.(t)
    if (!a || !b) return false
    return quat.angle(quat.mul(quat.conjugate(a.rotation), b.rotation)) / dtSec > turnMax
  }

  for (let i = 0; i <= n; i++) {
    const t = Math.round((i * 1000) / scene.fps)
    const cam = scene.cameraPose(t)
    if (!cam) continue
    const worldToCam = pose.invert(cam)
    const markers: FixtureMarker[] = []
    const hidden = new Set(Object.keys(scene.things).filter((th) => turning(th, t)))
    for (const id of ids) {
      const ref = registry.markers.get(id)!
      if (scene.occlusions?.some((o) => t >= o.fromMs && t < o.toMs && (o.marker === id || o.thing === ref.owner))) continue
      if (hidden.has(ref.owner)) { prevCorners.delete(id); continue }
      const owner = scene.things[ref.owner]?.(t)
      if (!owner) continue
      const m = pose.compose(worldToCam, pose.compose(owner, ref.pose))
      const normal = quat.rotate(m.rotation, [0, 0, 1])
      const cosG = -vec3.dot(normal, vec3.normalize(m.position))
      if (m.position[2] <= 0.05 || cosG < maxCos || cosG <= 0) continue
      const px = markerCorners(ref.size).map((c) => project(k, pose.apply(m, c)))
      if (px.some((p) => p === null)) continue
      const pts = (px as Pt[]).map((p) => [p[0] + (scene.noisePx ?? 0) * gaussian(rand), p[1] + (scene.noisePx ?? 0) * gaussian(rand)] as Pt)
      if (pts.some((p) => p[0] < 0 || p[1] < 0 || p[0] > k.width || p[1] > k.height)) continue
      const side = Math.hypot(pts[1]![0] - pts[0]![0], pts[1]![1] - pts[0]![1])
      if (side < minSide) continue
      const before = prevCorners.get(id)
      prevCorners.set(id, pts)
      if (realism && before && Math.max(...pts.map((p, k) => Math.hypot(p[0] - before[k]![0], p[1] - before[k]![1]))) > blurMax) continue
      markers.push({ id, corners: pts as unknown as FixtureMarker["corners"], ...(scene.blur !== undefined ? { blur: scene.blur } : {}) })
    }
    const frame: FixtureFrame = scene.gravityWorld
      ? { t, markers, motion: { gravity: quat.rotate(worldToCam.rotation, vec3.normalize(scene.gravityWorld)) } }
      : { t, markers }
    frames.push(frame)
  }
  return {
    header: { type: "header", version: 1, name: scene.name, ...(scene.description ? { description: scene.description } : {}), intrinsics: k, camera: scene.camera },
    frames,
  }
}
