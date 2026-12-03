// Composition root: phone camera (on a head or chest strap) -> Tangible core (egocentric) -> announcer / labelling -> voice.
import { createTangible, type Tangible, type TangibleEvent } from "@tangible/core"
import { browserCamera, registerOffline, systemClock, type BrowserCamera, type CameraStatus } from "@tangible/source-browser"
import { markerSheet } from "@tangible/devtools/sheet"
import { Announcer } from "./announcer.js"
import { buildRegistry, cameraConfig, MARKER_SIZE, SLOT_COUNT, slotDataSchema, slotOf, type SlotData } from "./data.js"
import { Labelling } from "./labelling.js"
import { PHRASES } from "./phrases.js"
import { exportJson, parseImport, store } from "./store.js"
import { Voice } from "./voice.js"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const voice = new Voice($("live"), $("last"))
const SEEN_KEY = "talking-objects-disclaimer-seen"
let labels = new Map<number, SlotData>()
let tangible: Tangible | null = null
let camera: BrowserCamera | null = null
let mode: "off" | "listen" | "label" = "off"
;(window as unknown as { __talking: unknown }).__talking = { said: [] as string[] }

const announcer = new Announcer((k) => labels.get(k) ?? null, voice)
const labelling = new Labelling(voice, (k) => labels.get(k) ?? null, (k, d) => { labels.set(k, d); void store.save(k, d); renderList() }, () => Date.now())

function show(id: "first-run" | "home" | "label" | "list" | "settings"): void {
  for (const s of ["first-run", "home", "label", "list", "settings"]) $(s).hidden = s !== id
  $(id).querySelector<HTMLElement>("h2, button")?.focus()
}

const CAMERA_TEXT: Partial<Record<CameraStatus, string>> = { recovering: PHRASES.cameraLost, failed: "Camera stopped. Press Start listening to try again.", running: "Camera on", paused: "Paused while the app is in the background" }
let wasLost = false
async function ensureCamera(): Promise<void> {
  if (tangible) return
  camera = browserCamera({
    video: $<HTMLVideoElement>("video"),
    onStatus: (st) => {
      $("camera-status").textContent = CAMERA_TEXT[st] ?? `Camera ${st}`
      // V8: never stay silent when the camera is lost.
      if (st === "recovering" || st === "failed") { wasLost = true; voice.say(CAMERA_TEXT[st]!); voice.earcon("lost") }
      if (st === "running" && wasLost) { wasLost = false; voice.say(PHRASES.cameraBack) }
    },
  })
  tangible = await createTangible({ registry: buildRegistry(labels), registryOptions: { dataSchema: slotDataSchema }, camera: cameraConfig, source: camera, clock: systemClock(), autoStart: false })
  for (const n of ["focus", "unfocus", "uncertain", "ambiguous", "faceChanged"] as const) {
    tangible.on(n, (e) => {
      const ev = e as TangibleEvent
      if (mode === "listen") announcer.onEvent(ev)
      if (mode === "label" && ev.name === "focus") { const k = slotOf(ev.object); if (k !== null) labelling.onFocus(k, ev.confidence); renderLabel() }
    })
  }
  tangible.poses.subscribe((s) => { if (mode === "listen") announcer.onSnapshot(s) })
  try {
    await tangible.start()
  } catch (e) {
    tangible = null
    voice.say(`Camera not available: ${(e as Error).message}`)
    throw e
  }
}

async function toggleListening(): Promise<void> {
  voice.unlock()
  const btn = $("btn-listen")
  if (mode === "listen") {
    mode = "off"; btn.setAttribute("aria-pressed", "false"); btn.textContent = "Start listening"
    voice.say("Paused.")
    return
  }
  try { await ensureCamera() } catch { return }
  mode = "listen"; btn.setAttribute("aria-pressed", "true"); btn.textContent = "Pause"
  voice.say(PHRASES.started)
}

function renderLabel(): void {
  const st = labelling.state
  $("label-form").hidden = st.step !== "name"
  $("label-confirm").hidden = st.step !== "confirm"
  $("label-step").textContent = st.step === "show" ? PHRASES.label.show : st.step === "name" ? (st.existing ? PHRASES.label.existing(st.existing) : PHRASES.label.askName(st.slot)) : st.step === "confirm" ? PHRASES.label.readBack(st.label, st.note) : ""
  if (st.step === "name") { $<HTMLInputElement>("label-name").value = ""; $<HTMLInputElement>("label-note").value = ""; $("label-name").focus() }
  if (st.step === "confirm") $("btn-confirm").focus()
  if (st.step === "idle" && mode === "label") { mode = "off"; show("home") }
}

async function startLabelling(): Promise<void> {
  voice.unlock()
  try { await ensureCamera() } catch { return }
  mode = "label"
  $("btn-listen").setAttribute("aria-pressed", "false"); $("btn-listen").textContent = "Start listening"
  show("label")
  labelling.start()
  renderLabel()
}

function renderList(): void {
  const ul = $("list-items")
  ul.replaceChildren()
  if (labels.size === 0) { ul.append(Object.assign(document.createElement("li"), { textContent: "No labelled boxes yet." })); return }
  for (const [k, d] of [...labels].sort((a, b) => a[0] - b[0])) {
    const li = document.createElement("li")
    li.append(Object.assign(document.createElement("span"), { textContent: `Box ${k + 1}: ${d.label}${d.note ? ` (${d.note})` : ""}` }))
    const del = Object.assign(document.createElement("button"), { type: "button", textContent: "Delete" })
    del.setAttribute("aria-label", `Delete ${d.label}`)
    del.addEventListener("click", () => { labels.delete(k); void store.remove(k); voice.say(PHRASES.label.deleted(d.label!)); renderList() })
    li.append(del)
    ul.append(li)
  }
}

function download(blob: Blob, name: string): void {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

// ---- wiring ----
$("disclaimer-text").textContent = PHRASES.disclaimer
$("btn-understand").addEventListener("click", () => { localStorage.setItem(SEEN_KEY, "1"); voice.unlock(); show("home") })
$("btn-listen").addEventListener("click", () => void toggleListening())
$("btn-label").addEventListener("click", () => void startLabelling())
$("btn-list").addEventListener("click", () => { renderList(); show("list") })
$("btn-settings").addEventListener("click", () => show("settings"))
for (const b of ["btn-list-back", "btn-settings-back"]) $(b).addEventListener("click", () => show("home"))
$("label-form").addEventListener("submit", (e) => { e.preventDefault(); labelling.submit($<HTMLInputElement>("label-name").value, $<HTMLInputElement>("label-note").value); renderLabel() })
$("btn-confirm").addEventListener("click", () => { labelling.confirm(); renderLabel() })
$("btn-retry").addEventListener("click", () => { labelling.retry(); renderLabel() })
$("btn-label-cancel").addEventListener("click", () => { labelling.cancel(); mode = "off"; show("home") })
$("rate").addEventListener("input", (e) => { voice.rate = Number((e.target as HTMLInputElement).value) })
$("mute").addEventListener("change", (e) => { voice.muted = (e.target as HTMLInputElement).checked })
$("btn-export").addEventListener("click", () => download(new Blob([exportJson(labels)], { type: "application/json" }), "talking-objects-labels.json"))
$<HTMLInputElement>("import-file").addEventListener("change", async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  try {
    const imported = parseImport(await f.text())
    for (const [k, d] of imported) { labels.set(k, d); await store.save(k, d) }
    voice.say(`${imported.size} labels imported.`)
    renderList()
  } catch { voice.say("This file is not a Talking Objects export.") }
})
$("btn-print").addEventListener("click", () => {
  // Two 5 cm stickers per box: one for each side of a pack.
  const markers = Array.from({ length: SLOT_COUNT }, (_, k) => [
    { id: 2 * k, sizeMm: MARKER_SIZE * 1000, label: `Box ${k + 1} front` },
    { id: 2 * k + 1, sizeMm: MARKER_SIZE * 1000, label: `Box ${k + 1} back` },
  ]).flat()
  const s = markerSheet({ markers, title: "Talking Objects stickers. Print at 100%. Stick the front and back of each box on opposite sides." })
  download(new Blob([s.pdf as BlobPart], { type: "application/pdf" }), "talking-objects-stickers.pdf")
  voice.say(`Sticker sheet ready: ${s.pages} pages.`)
})

void (async () => {
  try { labels = await store.all() } catch { /* private mode: labels are kept for this session only */ }
  if (import.meta.env.PROD) void registerOffline()
  if (localStorage.getItem(SEEN_KEY)) show("home")
  else show("first-run")
})()
