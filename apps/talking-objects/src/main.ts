// User app: receives the assistant's kit (QR link), then the head camera (glasses or phone strap) and the voice.
import { createTangible, type Tangible, type TangibleEvent } from "@tangible/core"
import { browserCamera, registerOffline, systemClock, type CameraStatus } from "@tangible/source-browser"
import { Announcer } from "./announcer.js"
import { fetchKit } from "./api.js"
import { kv } from "./db.js"
import { buildRegistry, cameraConfig, coreThresholds, DICTIONARY, kitSchema, productDataSchema, REACH_M, type Kit } from "./model.js"
import { PHRASES } from "./phrases.js"
import { Voice } from "./voice.js"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const voice = new Voice($("live"), $("last"))
const store = kv<Kit>("talking-objects-user")
const SEEN = "talking-objects-disclaimer-seen"
let kit: Kit | null = null
let tangible: Tangible | null = null
let listening = false
;(window as unknown as { __talking: { kit: () => Kit | null } }).__talking = { kit: () => kit }

const announcer = new Announcer((id) => kit?.products.find((p) => p.id === id) ?? null, voice, { reachM: REACH_M + 0.1 })

function show(id: "first-run" | "home"): void {
  $("first-run").hidden = id !== "first-run"; $("home").hidden = id !== "home"
  ;($(id).querySelector("h2") ?? $("btn-listen")).focus()
}

function useKit(k: Kit): void {
  kit = k
  voice.setClips(k.audio)
  $("product-count").textContent = `${k.products.length} product${k.products.length === 1 ? "" : "s"}`
  const ul = $("list-items")
  ul.replaceChildren(...k.products.map((p) => Object.assign(document.createElement("li"), { textContent: `${p.name}${p.note ? `: ${p.note}` : ""}` })))
  // The registry depends on the products: rebuild the session on the next start.
  tangible?.dispose(); tangible = null
}

const CAMERA_TEXT: Partial<Record<CameraStatus, string>> = { recovering: PHRASES.cameraLost, failed: "Camera stopped. Press Start listening to try again.", running: "Listening", paused: "Paused while the app is in the background" }
let lost = false
async function start(): Promise<void> {
  if (tangible) return
  const camera = browserCamera({
    video: $<HTMLVideoElement>("video"), dictionary: DICTIONARY,
    onStatus: (st) => {
      $("camera-status").textContent = CAMERA_TEXT[st] ?? `Camera ${st}`
      if (st === "recovering" || st === "failed") { lost = true; voice.say(CAMERA_TEXT[st]!); voice.earcon("lost") }
      if (st === "running" && lost) { lost = false; voice.say(PHRASES.cameraBack) }
    },
  })
  tangible = await createTangible({
    registry: buildRegistry(kit!.products), registryOptions: { dataSchema: productDataSchema }, camera: cameraConfig,
    thresholds: coreThresholds, source: camera, clock: systemClock(), autoStart: false,
  })
  for (const n of ["focus", "unfocus", "uncertain", "ambiguous"] as const) tangible.on(n, (e) => { if (listening) announcer.onEvent(e as TangibleEvent) })
  tangible.poses.subscribe((s) => { if (listening) announcer.onSnapshot(s) })
  try { await tangible.start() } catch (e) { tangible = null; voice.say(`Camera not available: ${(e as Error).message}`); throw e }
}

async function toggle(): Promise<void> {
  voice.unlock()
  const btn = $("btn-listen")
  if (!kit?.products.length) { voice.say(PHRASES.noKit); return }
  if (listening) { listening = false; btn.setAttribute("aria-pressed", "false"); btn.textContent = "Start listening"; voice.say("Paused."); return }
  try { await start() } catch { return }
  listening = true; btn.setAttribute("aria-pressed", "true"); btn.textContent = "Pause"
  voice.say(PHRASES.started)
}

async function receive(id: string): Promise<void> {
  history.replaceState(null, "", location.pathname) // the link is single use: do not keep it in the address bar
  try {
    const k = await fetchKit(id)
    await store.set("kit", k)
    useKit(k)
    voice.say(PHRASES.kitReceived(k.products.length))
  } catch { voice.say(PHRASES.kitFailed) }
}

$("disclaimer-text").textContent = PHRASES.disclaimer
$("btn-understand").addEventListener("click", () => { localStorage.setItem(SEEN, "1"); voice.unlock(); show("home") })
$("btn-listen").addEventListener("click", () => void toggle())
$("rate").addEventListener("input", (e) => { voice.rate = Number((e.target as HTMLInputElement).value) })
$("mute").addEventListener("change", (e) => { voice.muted = (e.target as HTMLInputElement).checked })

void (async () => {
  try { const saved = kitSchema.safeParse(await store.get("kit")); if (saved.success) useKit(saved.data) } catch { /* private mode */ }
  if (import.meta.env.PROD) void registerOffline()
  show(localStorage.getItem(SEEN) ? "home" : "first-run")
  const id = new URLSearchParams(location.search).get("kit")
  if (id) await receive(id)
})()
