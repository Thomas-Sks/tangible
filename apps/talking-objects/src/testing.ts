// Replay helpers: a head-mounted camera, boxes held in front of it, through the real core and the announcer.
import { createTangible, loadRegistry, pose, quat, type Pose, type Vec3 } from "@tangible/core"
import { keyframes, lookAt, synthesize, type PoseFn, type Scene } from "@tangible/core/testing"
import { replaySource, VirtualClock } from "@tangible/source-replay"
import { Announcer, type AnnouncerOptions } from "./announcer.js"
import { buildRegistry, cameraConfig, slotDataSchema, slotId, type SlotData } from "./data.js"

const K = { fx: 1006, fy: 1006, cx: 640, cy: 360, width: 1280, height: 720, dist: [], source: "calibrated" as const } // phone, ~65° hfov

/** Head looking around a room: gentle sway plus optional turns. */
export function head(turns: Array<{ t: number; yawDeg: number }> = [{ t: 0, yawDeg: 0 }]): PoseFn {
  const base = keyframes(turns.map(({ t, yawDeg }) => {
    const a = (yawDeg * Math.PI) / 180
    return { t, pose: lookAt([0, 0, 1.6], [Math.sin(a), Math.cos(a), 1.45], [0, 0, 1]) as Pose }
  }))
  return (t) => {
    const p = base(t)!
    const sway = quat.fromAxisAngle([0.3, 1, 0.2], 0.03 * Math.sin(t / 420))
    return { position: p.position, rotation: quat.mul(p.rotation, sway) }
  }
}

/** A box held in the hand, in camera coordinates (x right, y down, z forward, metres), front sticker facing the eye. */
export interface Hold { readonly t: number; readonly at: Vec3; readonly flip?: number; readonly spinDeg?: number }
export function held(camera: PoseFn, keys: readonly Hold[], present?: Array<[number, number]>): PoseFn {
  const facing = quat.fromAxisAngle([1, 0, 0], Math.PI) // sticker normal toward the camera
  const path = keyframes(keys.map((k) => ({ t: k.t, pose: { position: k.at, rotation: quat.mul(quat.mul(facing, quat.fromAxisAngle([0, 1, 0], (k.flip ?? 0) * Math.PI)), quat.fromAxisAngle([0, 0, 1], ((k.spinDeg ?? 0) * Math.PI) / 180)) } })))
  return (t) => {
    if (present && !present.some(([a, b]) => t >= a && t < b)) return null
    const c = camera(t)
    const l = path(t)
    return c && l ? pose.compose(c, l) : null
  }
}

/** A box lying still somewhere in the room (world coordinates, sticker facing up). */
export const lying = (at: Vec3): PoseFn => () => ({ position: at, rotation: quat.identity })

export interface Said { readonly t: number; readonly text: string }
export async function listen(things: Record<number, PoseFn>, camera: PoseFn, durationMs: number, labels: Map<number, SlotData>, opts: { realism?: boolean; announcer?: AnnouncerOptions } = {}) {
  const registry = loadRegistry(buildRegistry(labels), { dataSchema: slotDataSchema })
  const scene: Scene = {
    name: "talking", intrinsics: K, camera: cameraConfig, fps: 30, durationMs, cameraPose: camera, noisePx: 0.4, seed: 3,
    things: Object.fromEntries(Object.entries(things).map(([k, f]) => [slotId(Number(k)), f])),
    ...(opts.realism ? { realism: {} } : {}),
  }
  const fixture = synthesize(scene, registry)
  const clock = new VirtualClock()
  const t = await createTangible({ registry, camera: cameraConfig, source: replaySource(fixture, clock, 0), clock, autoStart: false })
  const said: Said[] = [], earcons: Said[] = []
  let now = 0
  const announcer = new Announcer((k) => labels.get(k) ?? null, { say: (text) => said.push({ t: now, text }), earcon: (kind) => earcons.push({ t: now, text: kind }) }, opts.announcer)
  for (const n of ["focus", "unfocus", "uncertain", "ambiguous", "faceChanged"] as const) t.on(n, (e) => announcer.onEvent(e as never))
  t.poses.subscribe((s) => { now = s.t; announcer.onSnapshot(s) })
  await t.start()
  return { said, earcons }
}

export const label = (name: string, note?: string): SlotData => ({ label: name, ...(note ? { note } : {}), createdAt: 1 })
