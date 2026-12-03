import { pose, project, type DetectionFrame, type PoseSnapshot, type Registry, type Vec3 } from "@tangible/core"

export interface OverlayOptions {
  readonly frame: DetectionFrame | null
  readonly snapshot: PoseSnapshot | null
  readonly registry: Registry
  /** Mirror the drawing horizontally (front camera display). */
  readonly mirrored?: boolean
  /** Axis length in metres. */
  readonly axis?: number
}

const COLORS = { marker: "#00e5ff", reference: "#ffd600", x: "#ff5252", y: "#69f0ae", z: "#448aff", text: "#ffffff", shadow: "#000000" }

/**
 * Debug overlay on a canvas the size of the video: detected marker outlines with ids,
 * object axes (x red, y green, z blue), owner labels with confidence.
 */
export function drawOverlay(ctx: CanvasRenderingContext2D, o: OverlayOptions): void {
  const { canvas } = ctx
  ctx.save()
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (o.mirrored) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1) }
  const k = o.frame?.intrinsics
  const sx = k ? canvas.width / k.width : 1
  const sy = k ? canvas.height / k.height : 1
  ctx.scale(sx, sy)
  ctx.lineWidth = 3 / Math.min(sx, sy)
  const label = (text: string, x: number, y: number) => {
    ctx.save()
    if (o.mirrored) { ctx.translate(x, y); ctx.scale(-1, 1); x = 0; y = 0 }
    ctx.font = `${Math.round(16 / Math.min(sx, sy))}px system-ui, sans-serif`
    ctx.lineWidth = 4 / Math.min(sx, sy)
    ctx.strokeStyle = COLORS.shadow
    ctx.strokeText(text, x, y)
    ctx.fillStyle = COLORS.text
    ctx.fillText(text, x, y)
    ctx.restore()
  }

  for (const m of o.frame?.markers ?? []) {
    const ref = o.registry.markers.get(m.id)
    ctx.strokeStyle = ref?.kind === "reference" ? COLORS.reference : COLORS.marker
    ctx.beginPath()
    m.corners.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
    ctx.closePath()
    ctx.stroke()
    ctx.fillStyle = ctx.strokeStyle
    ctx.fillRect(m.corners[0][0] - 4, m.corners[0][1] - 4, 8, 8) // top-left corner marker shows orientation
    label(`${m.id}${ref ? ` ${ref.owner}` : " ?"}`, m.corners[0][0], m.corners[0][1] - 8)
  }

  if (k && o.snapshot) {
    const len = o.axis ?? 0.03
    const draw = (p: import("@tangible/core").Pose, name: string) => {
      const origin = project(k, p.position)
      if (!origin) return
      for (const [axis, color] of [[[len, 0, 0], COLORS.x], [[0, len, 0], COLORS.y], [[0, 0, len], COLORS.z]] as Array<[Vec3, string]>) {
        const end = project(k, pose.apply(p, axis))
        if (!end) continue
        ctx.strokeStyle = color
        ctx.beginPath(); ctx.moveTo(origin[0], origin[1]); ctx.lineTo(end[0], end[1]); ctx.stroke()
      }
      label(name, origin[0] + 8, origin[1] + 20)
    }
    for (const obj of o.snapshot.objects) {
      if (!obj.cameraPose) continue
      const flags = [obj.focused ? "focus" : "", obj.face ? `face ${obj.face}` : "", ...obj.surfaces, ...obj.zones].filter(Boolean).join(" · ")
      draw(obj.cameraPose, `${obj.id} ${(obj.confidence * 100).toFixed(0)}%${flags ? ` · ${flags}` : ""}`)
    }
    for (const r of o.snapshot.references) if (r.cameraPose) draw(r.cameraPose, `${r.id} (reference)`)
  }
  ctx.restore()
}
