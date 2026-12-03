import { EVENT_NAMES, vec3, type DetectionFrame, type DetectionInput, type PoseSnapshot, type Tangible, type TangibleEvent } from "@tangible/core"
import { toJsonl, type Fixture } from "@tangible/core/testing"

export interface DebugPanelOptions {
  /** Toggle key (default "t"). */
  readonly key?: string
  /** Extra app-specific lines appended to the panel. */
  readonly extra?: () => readonly string[]
  /** Detection statistics, for example from browserCamera's onStats. */
  readonly stats?: () => { readonly fps: number; readonly detectMs: number }
}

/**
 * Live tracking panel for any Tangible app: per-object visibility, face, confidence and time since last seen,
 * distances between visible objects, frame and absolute-event state, and the last core events. Hidden by default.
 */
export function debugPanel(t: Tangible, opts: DebugPanelOptions = {}): { readonly element: HTMLElement; dispose(): void } {
  const el = document.createElement("pre")
  el.setAttribute("aria-label", "Tracking debug")
  el.hidden = true
  Object.assign(el.style, { position: "fixed", left: "1vw", bottom: "1vh", margin: "0", padding: "0.6rem 0.8rem", maxWidth: "48rem", background: "rgba(0,0,0,0.8)", color: "#b9ffb0", font: "12px/1.45 ui-monospace, Menlo, monospace", borderRadius: "8px", whiteSpace: "pre", pointerEvents: "none", zIndex: "40" })
  document.body.append(el)
  const recent: string[] = []
  let snap: PoseSnapshot | null = null
  const offs = [
    ...EVENT_NAMES.map((n) => t.on(n, (e) => {
      const ev = e as TangibleEvent
      const who = "object" in ev ? ev.object : "a" in ev ? `${ev.a}/${ev.b}` : "objects" in ev ? ev.objects.join(",") : ""
      recent.unshift(`${(ev.t / 1000).toFixed(1)}s ${ev.name} ${who} ${Math.round(ev.confidence * 100)}%`)
      recent.length = Math.min(recent.length, 8)
    })),
    t.poses.subscribe((s) => { snap = s; if (!el.hidden) render() }),
  ]
  const render = () => {
    if (!snap) return
    const s = snap
    const st = opts.stats?.()
    const lines = [
      st ? `detection ${st.fps.toFixed(0)} fps · ${st.detectMs.toFixed(0)} ms` : "",
      `frame ${s.frame} · absolute events ${s.absoluteEvents ? "on" : "off"}`,
      ...s.objects.map((o) => `${o.id}: ${o.visible ? "seen" : o.present ? `held ${o.lastSeenT !== null ? Math.round(s.t - o.lastSeenT) : "?"} ms` : "absent"} · face ${o.face ?? "-"} · ${Math.round(o.confidence * 100)}%`),
    ]
    const vis = s.objects.filter((o) => o.cameraPose)
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      lines.push(`${vis[i]!.id} ↔ ${vis[j]!.id}: ${(vec3.distance(vis[i]!.cameraPose!.position, vis[j]!.cameraPose!.position) * 100).toFixed(1)} cm`)
    }
    el.textContent = [...lines.filter(Boolean), ...(opts.extra?.() ?? []), "", ...recent].join("\n")
  }
  const key = (opts.key ?? "t").toLowerCase()
  const onKey = (e: KeyboardEvent) => { if (e.key.toLowerCase() === key && !(e.target instanceof HTMLInputElement)) { el.hidden = !el.hidden; render() } }
  window.addEventListener("keydown", onKey)
  return { element: el, dispose() { offs.forEach((o) => o()); window.removeEventListener("keydown", onKey); el.remove() } }
}

export interface RecorderOptions {
  /** Toggle key (default "r"). */
  readonly key?: string
  readonly onChange?: (recording: boolean, savedFrames?: number) => void
}

/**
 * Session recorder for any DetectionInput: press the key to start, again to download a JSONL fixture that
 * `pnpm replay` and the test helpers can replay without a camera.
 */
export function sessionRecorder(source: DetectionInput, header: () => Fixture["header"], opts: RecorderOptions = {}): { readonly input: DetectionInput; toggle(): void; dispose(): void } {
  let rec: { frames: Fixture["frames"][number][]; header: Fixture["header"] } | null = null
  const input: DetectionInput = {
    subscribe: (cb) => source.subscribe((f: DetectionFrame) => {
      if (rec) rec.frames.push({ t: Math.round(f.t), markers: f.markers, ...(f.motion ? { motion: f.motion } : {}) })
      cb(f)
    }),
    start: () => source.start(),
    stop: () => source.stop(),
  }
  const toggle = () => {
    if (!rec) { rec = { frames: [], header: header() }; opts.onChange?.(true); return }
    const t0 = rec.frames[0]?.t ?? 0
    const fixture: Fixture = { header: rec.header, frames: rec.frames.map((f) => ({ ...f, t: f.t - t0 })) }
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([toJsonl(fixture)], { type: "application/x-ndjson" })), download: `${rec.header.name}.jsonl` })
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    rec = null
    opts.onChange?.(false, fixture.frames.length)
  }
  const key = (opts.key ?? "r").toLowerCase()
  const onKey = (e: KeyboardEvent) => { if (e.key.toLowerCase() === key && !(e.target instanceof HTMLInputElement)) toggle() }
  window.addEventListener("keydown", onKey)
  return { input, toggle, dispose: () => window.removeEventListener("keydown", onKey) }
}
