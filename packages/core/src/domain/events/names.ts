import type { EventName } from "./types.js"

export const EVENT_NAMES = [
  "appear", "disappear", "focus", "unfocus", "moved", "rotated", "tilted", "faceChanged", "upFaceChanged",
  "liftedFrom", "placedOn", "near", "apart", "enterZone", "leaveZone", "uncertain", "ambiguous",
] as const satisfies readonly EventName[]
