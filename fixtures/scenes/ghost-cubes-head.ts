import { quat, preset, type PoseSnapshot, type TangibleEvent } from "@tangible/core"
import { keyframes, lookAt, poseOf, still, type PoseFn } from "@tangible/core/testing"
import { cubeMarkers, K, type SceneCase } from "./common.js"

/**
 * Ghost use case: chemistry cubes seen by a head camera. Two cubes lie on a surface; the head looks down at them
 * about 30 degrees below horizontal, so a SIDE face is seen far better than the top one. The element is the face on
 * top: the dominant visible face (`face`, faceChanged) is the wrong answer here; `upFace` and upFaceChanged are right.
 * Cube a has "+z" up; cube b lies with "+x" up. At 4 s cube b is rolled a quarter turn so "+y" comes up.
 */
const Z = 0.03
const head = (x: number): PoseFn => still(lookAt([x, -0.5, 0.32], [0.05, 0, 0.03], [0, 0, 1]))
const camera: PoseFn = keyframes([
  { t: 0, pose: head(0)(0)! }, { t: 2500, pose: head(0)(0)! }, { t: 3500, pose: head(0.06)(0)! }, { t: 9000, pose: head(0.06)(0)! },
])
// "+x" up: rotate -90 degrees about y (the +x normal goes to +z).
const xUp = quat.fromAxisAngle([0, 1, 0], -Math.PI / 2)
// Then a quarter roll about the world x axis: the cube's +y normal (horizontal, pointing away from the head) comes up.
const yUp = quat.mul(quat.fromAxisAngle([1, 0, 0], Math.PI / 2), xUp)
const b = keyframes([
  { t: 0, pose: { position: [0.1, 0, Z], rotation: xUp } }, { t: 4000, pose: { position: [0.1, 0, Z], rotation: xUp } },
  { t: 4600, pose: { position: [0.1, 0, Z], rotation: yUp } },
])
const registry = { version: 1, objects: [{ id: "a", markers: cubeMarkers(1) }, { id: "b", markers: cubeMarkers(7) }], references: [] }
const scene = {
  intrinsics: K, fps: 30, durationMs: 7000, noisePx: 0.4, cameraPose: camera,
  things: { a: still(poseOf([0, 0, Z])), b },
}
const upAtEnd = (a: string | null, bf: string | null) => (_e: readonly TangibleEvent[], final: PoseSnapshot) => {
  const got = Object.fromEntries(final.objects.map((o) => [o.id, { up: o.upFace, face: o.face }]))
  return got.a?.up === a && got.b?.up === bf ? null : `upFace at the end: expected a=${a} b=${bf}, got ${JSON.stringify(got)}`
}

/** With gravity (phone or headset IMU): the top face is known whatever the head does. */
export const ghostCubesHead: SceneCase = {
  scene: { ...scene, name: "ghost-cubes-head", description: "Head camera 30 degrees down over two cubes, gravity known: the face on top, not the best seen face", camera: preset("handheld"), gravityWorld: [0, 0, -1], seed: 41 },
  registry,
  expect: [
    { name: "appear", object: "a" }, { name: "appear", object: "b" },
    { name: "upFaceChanged", object: "b", fromMs: 4000, toMs: 6000, where: (e) => e.name === "upFaceChanged" && e.from === "+x" && e.to === "+y" },
  ],
  forbid: [{ name: "upFaceChanged", object: "a" }, { name: "faceChanged", object: "a" }, { name: "uncertain", where: (e) => e.name === "uncertain" && e.about === "upFaceChanged" }],
  check: upAtEnd("+z", "+y"),
  realismAllows: ["disappear"],
}

/** Without gravity or reference: the top face is unknown. It is reported as unknown, and a face change is uncertain. */
export const ghostCubesHeadNoUp: SceneCase = {
  scene: { ...scene, name: "ghost-cubes-head-no-up", description: "Same cubes, head camera without gravity or reference: the top face is unknown, never guessed", camera: preset("egocentric"), seed: 42 },
  registry,
  expect: [
    { name: "appear", object: "a" }, { name: "appear", object: "b" },
    { name: "uncertain", object: "b", fromMs: 4000, toMs: 6000, where: (e) => e.name === "uncertain" && e.about === "upFaceChanged" && e.reason === "unobservable" },
  ],
  forbid: [{ name: "upFaceChanged" }],
  check: upAtEnd(null, null),
  realismAllows: ["disappear"],
}
