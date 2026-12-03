import { intrinsicsFromFov, quat, type Intrinsics, type Pose, type TangibleEvent, type Vec3 } from "@tangible/core"
import { type Expectation, type Scene } from "@tangible/core/testing"
import type { DeepPartial, Thresholds } from "@tangible/core"

/** Shared test camera: 1280x720, 70 degree horizontal field of view, treated as calibrated. */
export const K: Intrinsics = { ...intrinsicsFromFov(1280, 720, 70), source: "calibrated" }

export interface SceneCase {
  readonly scene: Scene
  /** Raw registry JSON (validated by the core when loaded). */
  readonly registry: unknown
  readonly expect: readonly Expectation[]
  readonly forbid?: readonly Expectation[]
  readonly thresholds?: DeepPartial<Thresholds>
  readonly rules?: unknown
  /** Events that declarative rules must produce (checked through the public API replay). */
  readonly ruleExpect?: readonly { readonly name: string; readonly fromMs?: number; readonly toMs?: number }[]
  /**
   * Events that become physically true when `realism` is on (a hand really hides the object), and so may appear
   * in the realism run despite `forbid`. Must stay short and justified: never use it to hide a core error.
   */
  readonly realismAllows?: readonly import("@tangible/core").EventName[]
  /** Additional assertions on the replay result. Return an error message or null. */
  readonly check?: (events: readonly TangibleEvent[], final: import("@tangible/core").PoseSnapshot, absoluteAt: ReadonlyMap<number, boolean>) => string | null
}

export const marker = (id: number, size = 0.05, pose?: Pose, face?: string) => ({
  id, size, ...(pose ? { pose: { position: pose.position, rotation: pose.rotation } } : {}), ...(face ? { face } : {}),
})

/** Six markers on the faces of a cube (side `cube`), face names after the outward normal. */
export function cubeMarkers(firstId: number, cube = 0.06, size = 0.05) {
  const h = cube / 2
  const faces: Array<[string, Vec3, Pose["rotation"]]> = [
    ["+z", [0, 0, h], quat.identity],
    ["-z", [0, 0, -h], quat.fromAxisAngle([1, 0, 0], Math.PI)],
    ["+x", [h, 0, 0], quat.fromAxisAngle([0, 1, 0], Math.PI / 2)],
    ["-x", [-h, 0, 0], quat.fromAxisAngle([0, 1, 0], -Math.PI / 2)],
    ["+y", [0, h, 0], quat.fromAxisAngle([1, 0, 0], -Math.PI / 2)],
    ["-y", [0, -h, 0], quat.fromAxisAngle([1, 0, 0], Math.PI / 2)],
  ]
  return faces.map(([face, position, rotation], i) => marker(firstId + i, size, { position, rotation }, face))
}

export const deg = (d: number) => (d * Math.PI) / 180
