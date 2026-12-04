// Replay helpers: a head-mounted camera (glasses or phone strap), products held in the hand, through the real core.
import { createTangible, loadRegistry, pose, quat, type Pose, type Vec3 } from "@tangible/core"
import { keyframes, lookAt, synthesize, type PoseFn, type Scene } from "@tangible/core/testing"
import { replaySource, VirtualClock } from "@tangible/source-replay"
import { Announcer } from "./announcer.js"
import { allocate, buildRegistry, cameraConfig, coreThresholds, DEFAULT_STICKER, productDataSchema, stickerCount, type Container, type Product } from "./model.js"

/** Glasses stream (504 x 896 portrait). The field of view is not published: ~70 degrees on the short side is assumed. */
export const GLASSES = { fx: 360, fy: 360, cx: 252, cy: 448, width: 504, height: 896, dist: [], source: "calibrated" as const }
export const PHONE = { fx: 1006, fy: 1006, cx: 640, cy: 360, width: 1280, height: 720, dist: [], source: "calibrated" as const }

export function product(name: string, container: Container, used: Set<number>, extra: Partial<Product> = {}): Product {
  const stickerMm = extra.stickerMm ?? DEFAULT_STICKER[container]
  const markers = allocate(used, stickerCount(container, stickerMm, extra.diameterMm))
  markers.forEach((m) => used.add(m))
  return { id: `p-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}`, name, container, stickerMm, markers, updatedAt: 1, ...extra }
}

/** Head looking around: sweep of yaw keyframes plus gentle sway. */
export function head(turns: Array<{ t: number; yawDeg: number }> = [{ t: 0, yawDeg: 0 }]): PoseFn {
  const base = keyframes(turns.map(({ t, yawDeg }) => {
    const a = (yawDeg * Math.PI) / 180
    return { t, pose: lookAt([0, 0, 1.6], [Math.sin(a), Math.cos(a), 1.35], [0, 0, 1]) as Pose }
  }))
  return (t) => {
    const p = base(t)!
    return { position: p.position, rotation: quat.mul(p.rotation, quat.fromAxisAngle([0.3, 1, 0.2], 0.03 * Math.sin(t / 420))) }
  }
}

/** Object held in the hand, in camera coordinates (x right, y down, z forward), its front facing the eye. */
export interface Hold { readonly t: number; readonly at: Vec3; readonly turnDeg?: number }
export function held(camera: PoseFn, keys: readonly Hold[], present?: Array<[number, number]>): PoseFn {
  // Object y (bottle axis) points up in the image (-y camera); its z (front) faces the camera (-z camera).
  const facing = quat.fromAxisAngle([1, 0, 0], Math.PI)
  const path = keyframes(keys.map((k) => ({ t: k.t, pose: { position: k.at, rotation: quat.mul(facing, quat.fromAxisAngle([0, 1, 0], ((k.turnDeg ?? 0) * Math.PI) / 180)) } })))
  return (t) => {
    if (present && !present.some(([a, b]) => t >= a && t < b)) return null
    const c = camera(t), l = path(t)
    return c && l ? pose.compose(c, l) : null
  }
}
/** Where a product rests before being picked up, in camera coordinates: on the table, low in view, ~65 cm away. */
export const TABLE: Vec3 = [0.05, 0.25, 0.6]
/** Keyframes of a pick-up: resting on the table until `t`, in the hand at `at` 700 ms later. */
export const pickUp = (t: number, at: Vec3, from: Vec3 = TABLE): Hold[] => [{ t: 0, at: from }, { t, at: from }, { t: t + 700, at }]

/** Object standing in the room, front facing -y (toward a viewer at the origin). */
export const standing = (at: Vec3): PoseFn => () => ({ position: at, rotation: quat.fromAxisAngle([1, 0, 0], Math.PI / 2) })

export interface Said { readonly t: number; readonly text: string; readonly audioFor?: string }
export async function listen(products: readonly Product[], things: Record<string, PoseFn>, camera: PoseFn, durationMs: number, opts: { realism?: boolean; intrinsics?: typeof GLASSES } = {}) {
  const registry = loadRegistry(buildRegistry(products), { dataSchema: productDataSchema })
  const scene: Scene = {
    name: "talking", intrinsics: opts.intrinsics ?? GLASSES, camera: cameraConfig, fps: 24, durationMs, cameraPose: camera, noisePx: 0.4, seed: 3,
    things, ...(opts.realism ? { realism: {} } : {}),
  }
  const fixture = synthesize(scene, registry)
  const clock = new VirtualClock()
  const t = await createTangible({ registry, camera: cameraConfig, thresholds: coreThresholds, source: replaySource(fixture, clock, 0), clock, autoStart: false })
  const said: Said[] = [], earcons: Said[] = []
  let now = 0
  const byId = new Map(products.map((p) => [p.id, p]))
  const announcer = new Announcer((id) => byId.get(id) ?? null, { say: (text, o) => said.push({ t: now, text, ...(o?.audioFor ? { audioFor: o.audioFor } : {}) }), earcon: (kind) => earcons.push({ t: now, text: kind }) })
  for (const n of ["focus", "unfocus", "uncertain", "ambiguous"] as const) t.on(n, (e) => announcer.onEvent(e as never))
  t.poses.subscribe((s) => { now = s.t; announcer.onSnapshot(s) })
  await t.start()
  return { said, earcons }
}
