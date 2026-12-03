import type { CameraConfig } from "../domain/config.js"

/** Configuration shortcuts only. The core never branches on a preset name. */
export const presets = {
  overhead: { mobility: "fixed", reference: "marker" },
  front: { mobility: "fixed", reference: "marker" },
  egocentric: { mobility: "mobile", reference: "none" },
  handheld: { mobility: "mobile", reference: "gravity" },
} as const satisfies Record<string, CameraConfig>

export type PresetName = keyof typeof presets
export const preset = (name: PresetName): CameraConfig => presets[name]
