/** Minimal typing of the parts of OpenCV.js used by this adapter (the package ships no usable types). */
export interface CvMat { data: Uint8Array; data32S: Int32Array; data32F: Float32Array; rows: number; cols: number; delete(): void }
export interface CvMatVector { size(): number; get(i: number): CvMat; delete(): void }
export interface CvDetector { detectMarkers(img: CvMat, corners: CvMatVector, ids: CvMat, rejected: CvMatVector): void; delete(): void }
export interface CV {
  Mat: new (...args: unknown[]) => CvMat
  MatVector: new () => CvMatVector
  matFromImageData(img: { data: Uint8ClampedArray; width: number; height: number }): CvMat
  cvtColor(src: CvMat, dst: CvMat, code: number): void
  COLOR_RGBA2GRAY: number
  CORNER_REFINE_SUBPIX: number
  getPredefinedDictionary(id: number): { delete?(): void }
  aruco_DetectorParameters: new () => Record<string, unknown> & { delete?(): void }
  aruco_RefineParameters: new (minRepDistance: number, errorCorrectionRate: number, checkAllOrders: boolean) => { delete?(): void }
  aruco_ArucoDetector: new (dict: unknown, params: unknown, refine: unknown) => CvDetector
  [key: string]: unknown
}

// Static import on purpose: the Emscripten module is "thenable", so a dynamic import() would try to adopt it and fail.
// Import this file only from the worker (or Node tools) so the 13 MB runtime never lands in the main bundle.
import cvModule from "@techstark/opencv-js"

let loading: Promise<{ readonly cv: CV }> | null = null

/**
 * Resolve the OpenCV.js runtime once it is initialised (worker or Node).
 * Returned inside a holder because the runtime object is "thenable": resolving a promise with it directly would hang or throw.
 */
export function loadOpenCv(): Promise<{ readonly cv: CV }> {
  loading ??= new Promise((resolve) => {
    const raw = cvModule as unknown as Record<string, unknown>
    const m = (typeof raw.Mat === "function" || typeof raw.then === "function" ? raw : (raw.default as Record<string, unknown>)) as CV & { onRuntimeInitialized?: () => void }
    if (typeof m.DICT_4X4_50 === "number") return resolve({ cv: m })
    if (m instanceof Promise) return void (m as unknown as Promise<CV>).then((cv) => resolve({ cv }))
    m.onRuntimeInitialized = () => resolve({ cv: m })
  })
  return loading
}
