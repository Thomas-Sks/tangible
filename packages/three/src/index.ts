import type { Intrinsics, Pose, PoseSnapshot, Tangible } from "@tangible/core"
import { Matrix4, Quaternion, Vector3, type Object3D, type PerspectiveCamera } from "three"

/**
 * OpenCV camera frame: x right, y down, z forward. Three.js camera: x right, y up, looking down -z.
 * The two differ by a rotation of 180 degrees about x. This is the only place the conversion happens.
 */
const CV_TO_GL = new Matrix4().makeRotationX(Math.PI)

/** Matrix of an OpenCV camera-frame pose, expressed in the Three.js camera frame. */
export function cvPoseToThreeMatrix(p: Pose, out = new Matrix4()): Matrix4 {
  const m = new Matrix4().compose(
    new Vector3(p.position[0], p.position[1], p.position[2]),
    new Quaternion(p.rotation[0], p.rotation[1], p.rotation[2], p.rotation[3]),
    new Vector3(1, 1, 1),
  )
  return out.multiplyMatrices(CV_TO_GL, m)
}

/**
 * Make a Three.js camera match the real camera: same field of view, aspect, and principal point offset.
 * Keep the Three.js camera at the origin with identity rotation; objects are placed in its frame.
 */
export function applyIntrinsics(camera: PerspectiveCamera, k: Intrinsics, near = 0.01, far = 100): void {
  const { fx, fy, cx, cy, width: w, height: h } = k
  camera.near = near
  camera.far = far
  camera.aspect = w / h
  camera.fov = (2 * Math.atan(h / (2 * fy)) * 180) / Math.PI
  camera.updateProjectionMatrix()
  // Exact pinhole projection including the principal point (fov alone assumes cx, cy at the centre).
  const p = camera.projectionMatrix
  p.set(
    (2 * fx) / w, 0, 1 - (2 * cx) / w, 0,
    0, (2 * fy) / h, (2 * cy) / h - 1, 0,
    0, 0, -(far + near) / (far - near), (-2 * far * near) / (far - near),
    0, 0, -1, 0,
  )
  camera.projectionMatrixInverse.copy(p).invert()
  camera.position.set(0, 0, 0)
  camera.quaternion.identity()
  camera.updateMatrixWorld(true)
}

export interface AnchorOptions {
  /**
   * Keep showing an object at its last pose for this long after it was last seen (default 600 ms), so short
   * detection losses (fingers, motion blur) do not make 3D content blink. `Infinity` keeps it while present.
   */
  readonly holdMs?: number
}

/**
 * Anchor Three.js objects to tracked objects or references: each frame, the Object3D matrix is set from the
 * pose in the camera frame. Returns an unsubscribe function. The core never knows about Three.js.
 */
export function anchor(t: Tangible, anchors: Readonly<Record<string, Object3D>>, opts: AnchorOptions = {}): () => void {
  for (const o of Object.values(anchors)) { o.matrixAutoUpdate = false; o.visible = false }
  const hold = opts.holdMs ?? 600
  return t.poses.subscribe((s: PoseSnapshot) => {
    const poses = new Map<string, Pose | null>()
    for (const o of s.objects) poses.set(o.id, o.cameraPose ?? (o.lastSeenT !== null && s.t - o.lastSeenT <= hold ? o.lastCameraPose : null))
    for (const r of s.references) poses.set(r.id, r.cameraPose)
    for (const [id, obj] of Object.entries(anchors)) {
      const p = poses.get(id)
      if (p) {
        cvPoseToThreeMatrix(p, obj.matrix)
        obj.matrixWorldNeedsUpdate = true
        obj.visible = true
      } else obj.visible = false
    }
  })
}
