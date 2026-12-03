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
        out.push({ id: ids.data32S[i]!, corners: [[d[0]!, d[1]!], [d[2]!, d[3]!], [d[4]!, d[5]!], [d[6]!, d[7]!]] as [Pt, Pt, Pt, Pt] })
        c.delete()
      }
      return out.sort((a, b) => a.id - b.id)
    } finally {
      corners.delete(); ids.delete(); rejected.delete()
    }
  }
}
export type MarkerDetector = ReturnType<typeof createMarkerDetector>
