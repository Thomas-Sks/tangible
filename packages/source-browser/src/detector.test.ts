import { describe, expect, it } from "vitest"
import { intrinsicsFromFov, markerCorners, markerPoseCandidates, pose, project, quat, vec3, type Pose, type Pt } from "@tangible/core"
import { createMarkerDetector } from "./detector.js"
import { loadOpenCvNode as loadOpenCv } from "./opencv-node.js"

/**
 * Integration of the real OpenCV.js detector with the core: render a marker at a known pose
 * (perspective warp), detect it with ArucoDetector, then compute its pose with the core IPPE.
 * This checks corner order and pixel conventions end to end.
 */
describe("OpenCV.js ArucoDetector + core pose", async () => {
  const cv = (await loadOpenCv()).cv as any
  const k = { ...intrinsicsFromFov(1280, 720, 70), source: "calibrated" as const }
  const SIDE = 0.06
  const M = 120, PAD = 20, S = M + 2 * PAD

  function render(id: number, truth: Pose) {
    const dict = cv.getPredefinedDictionary(cv.DICT_4X4_50)
    const marker = new cv.Mat()
    dict.generateImageMarker(id, M, marker, 1)
    const src = new cv.Mat(S, S, cv.CV_8UC1, new cv.Scalar(255))
    const roi = src.roi(new cv.Rect(PAD, PAD, M, M)); marker.copyTo(roi); roi.delete()
    const a = PAD - 0.5, b = PAD + M - 0.5
    const srcPts = cv.matFromArray(4, 1, cv.CV_32FC2, [a, a, b, a, b, b, a, b])
    const truthPx = markerCorners(SIDE).map((c) => project(k, pose.apply(truth, c))!) as Pt[]
    const dstPts = cv.matFromArray(4, 1, cv.CV_32FC2, truthPx.flat())
    const H = cv.getPerspectiveTransform(srcPts, dstPts)
    const out = new cv.Mat()
    cv.warpPerspective(src, out, H, new cv.Size(k.width, k.height), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(255))
    for (const m of [marker, src, srcPts, dstPts, H]) m.delete()
    return { image: out, truthPx }
  }

  const facing = quat.fromAxisAngle([1, 0, 0], Math.PI)
  const cases: Array<[string, Pose]> = [
    ["frontal", { position: [0.02, -0.01, 0.5], rotation: quat.mul(facing, quat.fromAxisAngle([0, 0, 1], 0.4)) }],
    ["tilted 45 degrees", { position: [-0.05, 0.03, 0.45], rotation: quat.mul(quat.fromAxisAngle([1, 0.3, 0], 0.8), facing) }],
    ["tilted 60 degrees, rotated", { position: [0.08, 0.02, 0.6], rotation: quat.mul(quat.fromAxisAngle([0.2, 1, 0], 1.05), quat.mul(facing, quat.fromAxisAngle([0, 0, 1], 2))) }],
  ]
  const detector = createMarkerDetector(cv)

  for (const [name, truth] of cases) {
    it(`${name}: id, corner order and position match`, () => {
      const { image, truthPx } = render(7, truth)
      const dets = detector.detectGray(image)
      image.delete()
      expect(dets.map((d) => d.id)).toEqual([7])
      const err = Math.max(...dets[0]!.corners.map((c, i) => Math.hypot(c[0] - truthPx[i]![0], c[1] - truthPx[i]![1])))
      expect(err).toBeLessThan(0.6)
      const best = markerPoseCandidates(dets[0]!.corners, SIDE, k)[0]!
      expect(vec3.distance(best.pose.position, truth.position)).toBeLessThan(0.01)
      if (name !== "frontal") expect(quat.angle(quat.mul(quat.conjugate(best.pose.rotation), truth.rotation))).toBeLessThan((6 * Math.PI) / 180)
    })
  }

  it("reports blur: low for a sharp marker, high for a defocused one (R8)", () => {
    const { image } = render(5, cases[1]![1])
    const sharp = detector.detectGray(image)[0]!.blur!
    const soft = new cv.Mat()
    cv.GaussianBlur(image, soft, new cv.Size(0, 0), 2.5)
    const blurred = detector.detectGray(soft)[0]?.blur
    image.delete(); soft.delete()
    expect(sharp).toBeLessThan(0.5)
    expect(blurred).toBeDefined()
    expect(blurred!).toBeGreaterThan(sharp + 0.2)
  })

  it("detects from RGBA image data as delivered by a canvas", () => {
    const { image } = render(3, cases[0]![1])
    const rgba = new cv.Mat()
    cv.cvtColor(image, rgba, cv.COLOR_GRAY2RGBA)
    const data = new Uint8ClampedArray(rgba.data)
    const dets = detector.detect({ data, width: k.width, height: k.height })
    image.delete(); rgba.delete()
    expect(dets.map((d) => d.id)).toEqual([3])
  })
})
