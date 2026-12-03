export type Vec3 = readonly [number, number, number]
/** Unit quaternion [x, y, z, w]. */
export type Quat = readonly [number, number, number, number]
/** Row-major 3x3 matrix. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number]
/** Rigid transform. Position in metres. */
export interface Pose {
  readonly position: Vec3
  readonly rotation: Quat
}
export type Pt = readonly [number, number]
