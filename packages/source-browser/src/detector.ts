import type { MarkerDetection, Pt } from "@tangible/core"
import type { CV, CvMat } from "./opencv.js"

export interface DetectorOptions {
  /** OpenCV dictionary name, default DICT_4X4_50. */
  readonly dictionary?: string
  /** Subpixel corner refinement (R2.1). Default true. */
  readonly subpixel?: boolean
}

export interface RgbaImage { readonly data: Uint8ClampedArray; readonly width: number; readonly height: number }

/**
 * ArUco detection with OpenCV.js. Returns corners in pixels, ArucoDetector order
 * (top-left, top-right, bottom-right, bottom-left). Poses are computed by the core, not here.
 */
export function createMarkerDetector(cv: CV, opts: DetectorOptions = {}) {
  const dictName = opts.dictionary ?? "DICT_4X4_50"
  const dictId = cv[dictName]
  if (typeof dictId !== "number") throw new Error(`Unknown ArUco dictionary ${dictName}`)
  const dictionary = cv.getPredefinedDictionary(dictId)
  const params = new cv.aruco_DetectorParameters()
  if (opts.subpixel !== false) params.cornerRefinementMethod = cv.CORNER_REFINE_SUBPIX
  const refine = new cv.aruco_RefineParameters(10, 3, true)
  const detector = new cv.aruco_ArucoDetector(dictionary, params, refine)
  let gray: CvMat | null = null

  return {
    detect(image: RgbaImage): MarkerDetection[] {
      const rgba = cv.matFromImageData(image as { data: Uint8ClampedArray; width: number; height: number })
      gray ??= new cv.Mat()
      cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY)
      rgba.delete()
      return detectGray(gray)
    },
    /** Detect on an 8-bit single-channel Mat (used by tests and calibration tools). */
    detectGray,
    dispose() {
      detector.delete()
      gray?.delete()
      ;(params as { delete?: () => void }).delete?.()
      ;(refine as { delete?: () => void }).delete?.()
      dictionary.delete?.()
    },
  }

  /**
   * Blur estimate for R8 in [0, 1] (0 = sharp): edge sharpness inside the marker = Laplacian standard deviation
   * divided by the black/white contrast, so it does not depend on lighting. A sharp synthetic marker scores 0; a 2.5 px Gaussian blur scores about 0.7.
   */
  function blurOf(img: CvMat, q: readonly Pt[]): number {
    const xs = q.map((p) => p[0]), ys = q.map((p) => p[1])
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)))
    const x1 = Math.min(img.cols, Math.ceil(Math.max(...xs))), y1 = Math.min(img.rows, Math.ceil(Math.max(...ys)))
    if (x1 - x0 < 8 || y1 - y0 < 8) return 0
    const c = cv as unknown as Record<string, any>
    const roi = (img as unknown as { roi(r: unknown): CvMat }).roi(new c.Rect(x0, y0, x1 - x0, y1 - y0))
    const lap = new c.Mat(), mean = new c.Mat(), std = new c.Mat(), m2 = new c.Mat(), s2 = new c.Mat()
    try {
      c.Laplacian(roi, lap, c.CV_32F, 3)
      c.meanStdDev(lap, mean, std)
      c.meanStdDev(roi, m2, s2)
      const contrast = Math.max(1, (s2.data64F as Float64Array)[0]! * 2)
      const sharpness = (std.data64F as Float64Array)[0]! / contrast
      return Math.round(Math.min(1, Math.max(0, 1 - sharpness / 0.35)) * 1000) / 1000
    } finally {
      for (const m of [roi, lap, mean, std, m2, s2]) m.delete()
    }
  }

  function detectGray(img: CvMat): MarkerDetection[] {
    const corners = new cv.MatVector()
    const ids = new cv.Mat()
    const rejected = new cv.MatVector()
    try {
      detector.detectMarkers(img, corners, ids, rejected)
      const out: MarkerDetection[] = []
      for (let i = 0; i < corners.size(); i++) {
        const c = corners.get(i)
        const d = c.data32F
        const quad = [[d[0]!, d[1]!], [d[2]!, d[3]!], [d[4]!, d[5]!], [d[6]!, d[7]!]] as [Pt, Pt, Pt, Pt]
        out.push({ id: ids.data32S[i]!, corners: quad, blur: blurOf(img, quad) })
        c.delete()
      }
      return out.sort((a, b) => a.id - b.id)
    } finally {
      corners.delete(); ids.delete(); rejected.delete()
    }
  }
}
export type MarkerDetector = ReturnType<typeof createMarkerDetector>
