import { z } from "zod"
import { intrinsicsFromFov, type Intrinsics } from "../domain/camera/camera.js"
import * as quat from "../domain/math/quat.js"
import type { Pose, Vec3 } from "../domain/math/types.js"
import { keyframes, lookAt, type PoseFn } from "./paths.js"
import type { Scene } from "./scene.js"

const num = z.number().finite()
const v3 = z.tuple([num, num, num])

/**
 * Declarative scene, so an agent can create a replay fixture without code or camera.
 * World frame is free (no "up" assumption): give positions in metres and an `up` per camera key.
 */
export const sceneJsonSchema = z.strictObject({
  name: z.string().regex(/^[a-z0-9-]+$/, "kebab-case"),
  description: z.string().optional(),
  camera: z.strictObject({ mobility: z.enum(["fixed", "mobile"]), reference: z.enum(["none", "marker", "gravity"]) }),
  intrinsics: z.union([
    z.strictObject({ width: z.number().int().positive(), height: z.number().int().positive(), hfovDeg: num.positive() }),
    z.strictObject({ fx: num, fy: num, cx: num, cy: num, width: z.number().int(), height: z.number().int(), dist: z.array(num), source: z.enum(["calibrated", "estimated"]) }),
  ]).default({ width: 1280, height: 720, hfovDeg: 70 }),
  fps: z.number().int().positive().default(30),
  durationMs: z.number().int().positive(),
  noisePx: num.nonnegative().default(0.3),
  seed: z.number().int().default(1),
  gravityWorld: v3.optional(),
  cameraPath: z.array(z.strictObject({ t: num, eye: v3, target: v3, up: v3 })).min(1),
  things: z.record(z.string(), z.strictObject({
    keyframes: z.array(z.strictObject({ t: num, position: v3, axis: v3.optional(), angleDeg: num.optional() })).min(1),
    /** Time windows [from, to) during which the thing is in the scene. Default: always. */
    present: z.array(z.tuple([num, num])).optional(),
  })),
  realism: z.strictObject({ handTurnDegPerSec: num.positive().optional(), blurPxPerFrame: num.positive().optional() }).optional(),
  occlusions: z.array(z.strictObject({ marker: z.number().int().optional(), thing: z.string().optional(), fromMs: num, toMs: num })).optional(),
})
export type SceneJson = z.input<typeof sceneJsonSchema>

export function sceneFromJson(input: unknown): Scene {
  const s = sceneJsonSchema.parse(input)
  const k: Intrinsics = "hfovDeg" in s.intrinsics
    ? { ...intrinsicsFromFov(s.intrinsics.width, s.intrinsics.height, s.intrinsics.hfovDeg), source: "calibrated" }
    : s.intrinsics
  const cameraPose = keyframes(s.cameraPath.map((c) => ({ t: c.t, pose: lookAt(c.eye as Vec3, c.target as Vec3, c.up as Vec3) })))
  const things: Record<string, PoseFn> = {}
  for (const [id, th] of Object.entries(s.things)) {
    const path = keyframes(th.keyframes.map((kf) => ({
      t: kf.t,
      pose: { position: kf.position as Vec3, rotation: quat.fromAxisAngle((kf.axis ?? [0, 0, 1]) as Vec3, ((kf.angleDeg ?? 0) * Math.PI) / 180) } as Pose,
    })))
    const windows = th.present
    things[id] = windows ? (t) => (windows.some(([a, b]) => t >= a && t < b) ? path(t) : null) : path
  }
  return {
    name: s.name, ...(s.description ? { description: s.description } : {}), intrinsics: k, camera: s.camera, fps: s.fps,
    durationMs: s.durationMs, cameraPose, things, noisePx: s.noisePx, seed: s.seed,
    ...(s.gravityWorld ? { gravityWorld: s.gravityWorld as Vec3 } : {}),
    ...(s.realism ? { realism: Object.fromEntries(Object.entries(s.realism).filter(([, v]) => v !== undefined)) } : {}),
    ...(s.occlusions ? { occlusions: s.occlusions.map((o) => ({ fromMs: o.fromMs, toMs: o.toMs, ...(o.marker !== undefined ? { marker: o.marker } : {}), ...(o.thing ? { thing: o.thing } : {}) })) } : {}),
  }
}
