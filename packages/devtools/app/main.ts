import {
  createRegistry, createTangible, EVENT_NAMES, preset,
  type DetectionFrame, type DetectionInput, type PresetName, type Registry, type Tangible, type TangibleEvent,
} from "@tangible/core"
import { browserCamera, systemClock, type BrowserCamera } from "@tangible/source-browser"
import { parseJsonl, replaySource, toJsonl, VirtualClock, type Fixture } from "@tangible/source-replay"
import { drawOverlay } from "../src/overlay.js"
import { markerSheet } from "../src/sheet.js"
import sample from "./sample-registry.json"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const status = $("status"), log = $<HTMLOListElement>("log"), regText = $<HTMLTextAreaElement>("registry"), regErr = $("registry-errors")
const video = $<HTMLVideoElement>("video"), canvas = $<HTMLCanvasElement>("overlay"), ctx = canvas.getContext("2d")!
const btn = { start: $<HTMLButtonElement>("start"), stop: $<HTMLButtonElement>("stop"), record: $<HTMLButtonElement>("record") }

regText.value = new URLSearchParams(location.search).get("registry") ?? JSON.stringify(sample, null, 2)
const params = new URLSearchParams(location.search)
if (params.get("preset")) $<HTMLSelectElement>("preset").value = params.get("preset")!

let tangible: Tangible | null = null
let camera: BrowserCamera | null = null
let lastFrame: DetectionFrame | null = null
const allEvents: TangibleEvent[] = []
;(window as unknown as { __tangible: unknown }).__tangible = { events: allEvents }

const say = (s: string) => { status.textContent = s }

function readRegistry(): Registry | null {
  let raw: unknown
  try { raw = JSON.parse(regText.value) } catch (e) {
    regErr.className = "errors"; regErr.textContent = `JSON syntax error: ${(e as Error).message}`; return null
  }
  const r = createRegistry(raw)
  if (!r.ok) {
    regErr.className = "errors"
    regErr.textContent = r.errors.map((e) => `${e.path}: expected ${e.expected}, received ${e.received}\n  → ${e.hint}`).join("\n")
    return null
  }
  regErr.className = "errors ok"
  regErr.textContent = `Valid: ${r.registry.objects.size} objects, ${r.registry.references.size} references, ${r.registry.markers.size} markers (${r.registry.dictionary}).`
  return r.registry
}

function logEvent(e: TangibleEvent) {
  allEvents.push(e)
  const li = document.createElement("li")
  const { name, t, confidence, ...rest } = e
  const who = "object" in rest ? rest.object : "a" in rest ? `${rest.a} ↔ ${rest.b}` : "objects" in rest ? rest.objects.join(", ") : ""
  const extra = Object.entries(rest).filter(([k]) => !["object", "a", "b", "objects"].includes(k))
    .map(([k, v]) => `${k}=${typeof v === "number" ? v.toFixed(2) : Array.isArray(v) ? v.map((x) => (typeof x === "number" ? x.toFixed(2) : x)).join(",") : v}`).join(" ")
  // Build with text nodes only: object ids come from the registry, which can come from the URL (no HTML injection).
  const span = (cls: string, text: string) => Object.assign(document.createElement("span"), { className: cls, textContent: text })
  li.append(span("t", `${(t / 1000).toFixed(2)}s`), " ", span(name === "uncertain" || name === "ambiguous" ? "u" : "n", name), ` ${who} `, span("t", `${Math.round(confidence * 100)}% ${extra}`))
  log.prepend(li)
  while (log.children.length > 60) log.lastChild!.remove()
}

function wire(t: Tangible, registry: Registry, mirrored: boolean) {
  for (const n of EVENT_NAMES) t.on(n, (e) => logEvent(e as TangibleEvent))
  t.poses.subscribe((snap) => {
    $("stat-frame").textContent = snap.frame
    $("stat-abs").textContent = snap.absoluteEvents ? "on" : "off (mobile camera, no reference)"
    drawOverlay(ctx, { frame: lastFrame, snapshot: snap, registry, mirrored })
  })
}

function sizeCanvas(w: number, h: number) { canvas.width = w; canvas.height = h }

async function startCamera() {
  const registry = readRegistry()
  if (!registry) { say("Fix the registry first."); return }
  const facing = $<HTMLSelectElement>("facing").value as "environment" | "user"
  say("Starting camera and loading OpenCV.js…")
  btn.start.disabled = true
  try {
    camera = browserCamera({
      onStatus: (st, detail) => {
        ;((window as unknown as { __tangible: { statuses?: string[] } }).__tangible.statuses ??= []).push(st)
        if (st !== "running") say(`Camera ${st}${detail ? `: ${detail}` : ""}`)
      },
      video, facingMode: facing, dictionary: registry.dictionary, hfovDeg: Number($<HTMLInputElement>("fov").value) || 65,
      onStats: (s) => { $("stat-fps").textContent = `${s.fps.toFixed(0)} fps · ${s.detectMs.toFixed(1)} ms` },
    })
    video.parentElement!.classList.toggle("mirrored", camera.mirrored)
    const tap: DetectionInput = {
      subscribe: (cb) => camera!.subscribe((f) => {
        lastFrame = f
        const g = window as unknown as { __tangible: { frames?: number } }
        g.__tangible.frames = (g.__tangible.frames ?? 0) + 1
        cb(f)
      }),
      start: () => camera!.start(),
      stop: () => camera!.stop(),
    }
    ;(window as unknown as { __tangible: Record<string, unknown> }).__tangible.camera = camera
    tangible = await createTangible({ registry, camera: preset($<HTMLSelectElement>("preset").value as PresetName), source: wrapForRecording(tap), clock: systemClock(), autoStart: false })
    wire(tangible, registry, camera.mirrored)
    await tangible.start()
    const k = camera.intrinsics()!
    sizeCanvas(k.width, k.height)
    $("stat-k").textContent = `${k.width}×${k.height} · ${k.source}`
    say(`Camera running (${k.width}×${k.height}). Show a marker.`)
    btn.stop.disabled = false; btn.record.disabled = false
  } catch (e) {
    say(`Camera failed: ${(e as Error).message}`)
    btn.start.disabled = false
  }
}

/** Recording is a pass-through around the live source so it can be toggled on and off. */
let recording: { frames: Fixture["frames"][number][]; header: Fixture["header"] } | null = null
function wrapForRecording(src: DetectionInput): DetectionInput {
  return {
    subscribe: (cb) => src.subscribe((f) => {
      if (recording) recording.frames.push({ t: Math.round(f.t), markers: f.markers, ...(f.motion ? { motion: f.motion } : {}) })
      cb(f)
    }),
    start: () => src.start(),
    stop: () => src.stop(),
  }
}

function toggleRecord() {
  if (!recording) {
    const k = camera?.intrinsics()
    if (!k) return
    recording = { frames: [], header: { type: "header", version: 1, name: `recording-${new Date().toISOString()}`, intrinsics: k, camera: preset($<HTMLSelectElement>("preset").value as PresetName) } }
    btn.record.setAttribute("aria-pressed", "true"); btn.record.textContent = "Stop recording"
    say("Recording…")
    return
  }
  const t0 = recording.frames[0]?.t ?? 0
  const fixture: Fixture = { header: recording.header, frames: recording.frames.map((f) => ({ ...f, t: f.t - t0 })) }
  download(new Blob([toJsonl(fixture)], { type: "application/x-ndjson" }), `${recording.header.name.replace(/[:.]/g, "-")}.jsonl`)
  say(`Saved ${fixture.frames.length} frames. Replay it with: pnpm replay <file> <registry.json>`)
  recording = null
  btn.record.setAttribute("aria-pressed", "false"); btn.record.textContent = "Record"
}

async function openRecording(file: File) {
  const registry = readRegistry()
  if (!registry) { say("Fix the registry first."); return }
  stop()
  const fixture = parseJsonl(await file.text())
  const k = fixture.header.intrinsics
  sizeCanvas(k.width, k.height)
  $("stat-k").textContent = `${k.width}×${k.height} · ${k.source}`
  log.replaceChildren(); allEvents.length = 0
  // Play back in real time for viewing (same events as the instant runner used by tests and the CLI).
  const clock = new VirtualClock()
  const src = replaySource(fixture, clock, 1000, { sleep: (ms) => new Promise((r) => setTimeout(r, ms)) })
  const paced: DetectionInput = {
    subscribe: (cb) => src.subscribe((f) => { lastFrame = f; cb(f) }),
    start: () => src.start(),
    stop: () => src.stop(),
  }
  tangible = await createTangible({ registry, camera: fixture.header.camera, source: paced, clock, autoStart: false })
  wire(tangible, registry, false)
  say(`Replaying ${fixture.header.name} (${fixture.frames.length} frames)…`)
  await tangible.start()
  say(`Replayed ${fixture.header.name}: ${allEvents.length} events.`)
}

function stop() {
  tangible?.dispose(); tangible = null; camera = null
  btn.start.disabled = false; btn.stop.disabled = true; btn.record.disabled = true
  say("Stopped.")
}

function parseIds(s: string): number[] {
  const out: number[] = []
  for (const part of s.split(",").map((p) => p.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/)
    if (!m) throw new Error(`Bad id list "${part}". Use for example 0-11 or 1,4,7`)
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : a
    for (let i = a; i <= b; i++) out.push(i)
  }
  return out
}

function download(blob: Blob, name: string) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

btn.start.addEventListener("click", startCamera)
btn.stop.addEventListener("click", stop)
btn.record.addEventListener("click", toggleRecord)
$("validate").addEventListener("click", () => { readRegistry() })
$<HTMLInputElement>("open").addEventListener("change", (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void openRecording(f) })
$("sheet").addEventListener("click", () => {
  try {
    const ids = parseIds($<HTMLInputElement>("sheet-ids").value)
    const sizeMm = Number($<HTMLInputElement>("sheet-size").value)
    const s = markerSheet({ markers: ids.map((id) => ({ id, sizeMm })), title: `Tangible markers DICT_4X4_50 · ${sizeMm} mm · print at 100%` })
    download(new Blob([s.pdf as BlobPart], { type: "application/pdf" }), `markers-${ids[0]}-${ids[ids.length - 1]}-${sizeMm}mm.pdf`)
    say(`Marker sheet: ${ids.length} markers, ${s.pages} page(s). Declare size ${sizeMm / 1000} in the registry.`)
  } catch (e) { say((e as Error).message) }
})
if (params.get("autostart") === "1") void startCamera()
