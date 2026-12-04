// User app: paired once with the helper desk (QR link), then keeps the helper's list in sync silently;
// the head camera (glasses or phone strap) and the voice say what is in the hand.
import { createTangible, type Tangible, type TangibleEvent } from "@tangible/core"
import { browserCamera, registerOffline, systemClock, type CameraStatus } from "@tangible/source-browser"
import { Announcer } from "./announcer.js"
import { fetchList, LIST_ID } from "./api.js"
import { kv } from "./db.js"
import { buildRegistry, cameraConfig, coreThresholds, DICTIONARY, kitSchema, productDataSchema, REACH_M, type Kit } from "./model.js"
import { PHRASES } from "./phrases.js"
import { Voice } from "./voice.js"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const voice = new Voice($("live"), $("last"))
void voice.loadPhraseClips()
const store = kv<Kit>("talking-objects-user")
const SEEN = "talking-objects-disclaimer-seen"
const PAIR = "talking-objects-user-list", ETAG = "talking-objects-user-etag"
const SYNC_MS = 30_000
let kit: Kit | null = null
let tangible: Tangible | null = null
let listening = false

const announcer = new Announcer((id) => kit?.products.find((p) => p.id === id) ?? null, voice, { reachM: REACH_M + 0.1 })

function show(id: "first-run" | "home"): void {
  $("first-run").hidden = id !== "first-run"; $("home").hidden = id !== "home"
  ;($(id).querySelector("h2") ?? $("btn-listen")).focus()
}

/** Only marker layouts need a new session; names and notes are read from `kit` at announcement time. */
const layoutKey = (k: Kit | null) => JSON.stringify(k ? buildRegistry(k.products).objects.map((o) => [o.id, o.markers]) : [])

function useKit(k: Kit | null): void {
  const relayout = layoutKey(k) !== layoutKey(kit)
  kit = k
  voice.setClips(k?.audio ?? {})
  const n = k?.products.length ?? 0
  $("product-count").textContent = localStorage.getItem(PAIR) ? `${n} product${n === 1 ? "" : "s"}` : "Not paired"
  $("list-items").replaceChildren(...(k?.products ?? []).map((p) => Object.assign(document.createElement("li"), { textContent: `${p.name}${p.note ? `: ${p.note}` : ""}` })))
  if (!relayout) return
  tangible?.dispose(); tangible = null
  if (listening) { if (n) void start().catch(() => stopListening()); else stopListening() } // keep listening across updates
}

const CAMERA_TEXT: Partial<Record<CameraStatus, string>> = { recovering: PHRASES.cameraLost, failed: PHRASES.cameraStopped, running: "Listening", paused: PHRASES.background }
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

function stopListening(): void {
  listening = false
  document.body.classList.remove("listening")
  const btn = $("btn-listen")
  btn.setAttribute("aria-pressed", "false"); btn.textContent = "Start listening"
}

async function toggle(): Promise<void> {
  voice.unlock()
  const btn = $("btn-listen")
  if (!kit?.products.length) { voice.say(PHRASES.noKit); return }
  if (listening) { stopListening(); voice.say(PHRASES.paused); return }
  // Show the video before the camera starts: a hidden video is not rendered, and some browsers then stop its frames.
  document.body.classList.add("listening")
  try { await start() } catch { document.body.classList.remove("listening"); return }
  listening = true; btn.setAttribute("aria-pressed", "true"); btn.textContent = "Pause"
  voice.say(PHRASES.started)
}

/** Fetches the helper's list. New products are applied silently (K4). Offline: keep the last list (K6). */
let syncing: Promise<"ok" | "gone" | "offline"> | null = null
function sync(): Promise<"ok" | "gone" | "offline"> {
  const id = localStorage.getItem(PAIR)
  if (!id) return Promise.resolve("gone")
  syncing ??= (async () => {
    try {
      const r = await fetchList(id, (kit && localStorage.getItem(ETAG)) || undefined)
      if (r.kind === "gone") {
        localStorage.removeItem(PAIR); localStorage.removeItem(ETAG)
        await store.del("kit").catch(() => undefined)
        useKit(null)
        return "gone" as const
      }
      if (r.kind === "list") { await store.set("kit", r.kit).catch(() => undefined); localStorage.setItem(ETAG, r.etag); useKit(r.kit) }
      return "ok" as const
    } catch { return "offline" as const } finally { syncing = null }
  })()
  return syncing
}

async function pair(id: string): Promise<void> {
  history.replaceState(null, "", location.pathname) // the id is a secret: do not keep it in the address bar
  if (!LIST_ID.test(id)) { voice.say(PHRASES.pairFailed); return }
  const before = localStorage.getItem(PAIR)
  localStorage.setItem(PAIR, id)
  if (before !== id) localStorage.removeItem(ETAG)
  const r = await sync()
  voice.say(r === "ok" ? PHRASES.paired : r === "gone" ? PHRASES.pairFailed : PHRASES.offline)
}

async function poll(): Promise<void> {
  const wasPaired = !!localStorage.getItem(PAIR)
  if (wasPaired && (await sync()) === "gone") { voice.say(PHRASES.unpaired); voice.earcon("lost") }
}
if (import.meta.env.VITE_E2E === "1") (window as unknown as { __talking: object }).__talking = { kit: () => kit, sync: poll }

$("disclaimer-text").textContent = PHRASES.disclaimer
$("btn-understand").addEventListener("click", () => { localStorage.setItem(SEEN, "1"); voice.unlock(); show("home") })
$("btn-listen").addEventListener("click", () => void toggle())
$("btn-test-sound").addEventListener("click", () => {
  voice.unlock()
  const first = kit?.products[0]
  voice.say(first ? PHRASES.announce(first.name, first.note) : PHRASES.soundCheck, first ? { audioFor: first.id } : {})
})
$("rate").addEventListener("input", (e) => { voice.rate = Number((e.target as HTMLInputElement).value) })
$("mute").addEventListener("change", (e) => { voice.muted = (e.target as HTMLInputElement).checked })

void (async () => {
  try { const saved = kitSchema.safeParse(await store.get("kit")); if (saved.success) useKit(saved.data) } catch { /* private mode */ }
  if (import.meta.env.PROD) void registerOffline()
  show(localStorage.getItem(SEEN) ? "home" : "first-run")
  useKit(kit)
  const id = new URLSearchParams(location.search).get("pair")
  if (id) await pair(id); else void poll()
  setInterval(() => { if (document.visibilityState === "visible") void poll() }, SYNC_MS)
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void poll() })
  addEventListener("online", () => void poll())
})()
