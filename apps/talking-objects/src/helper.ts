// Helper desk: create products, generate their voice (ElevenLabs via the backend), print stickers, pair the phone once by QR.
// After pairing, every save or delete updates the phone's list (silent sync).
import QRCode from "qrcode"
import { createSession, deleteList, generateVoice, LIST_ID, pushList, voiceStatus, type Session } from "./api.js"
import { kv } from "./db.js"
import { allocate, DEFAULT_STICKER, layout, newProductId, productSchema, stickerCount, type Container, type Kit, type Product } from "./model.js"
import { PHRASES } from "./phrases.js"
import { printStickers } from "./print.js"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const products = kv<Product>("talking-objects-helper-products")
const audioDb = kv<string>("talking-objects-helper-audio")
// This desk's session (list id + write key) and whether its QR code was shown. Other visitors never share them.
const SESSION_KEY = "talking-objects-helper-session", PAIRED_KEY = "talking-objects-helper-paired"
let list: Product[] = []
let editing: Product | null = null
const say = (t: string) => { $("editor-status").textContent = t }

async function load(): Promise<void> {
  const ids = JSON.parse(localStorage.getItem("talking-objects-helper-ids") ?? "[]") as string[]
  list = (await Promise.all(ids.map((id) => products.get(id)))).filter((p): p is Product => !!p && productSchema.safeParse(p).success)
  render()
}
const saveIds = () => localStorage.setItem("talking-objects-helper-ids", JSON.stringify(list.map((p) => p.id)))

function render(): void {
  const ul = $("product-list")
  ul.replaceChildren()
  if (!list.length) { ul.append(Object.assign(document.createElement("li"), { className: "empty", textContent: "No products yet. Create the first one." })); return }
  for (const p of list) {
    const li = document.createElement("li")
    const b = document.createElement("button")
    b.type = "button"
    const name = Object.assign(document.createElement("span"), { textContent: p.name })
    const meta = Object.assign(document.createElement("span"), { className: "meta", textContent: `${p.container === "box" ? "Box" : p.container === "bottle" ? "Bottle" : "Small item"} · ${p.stickerMm} mm · ${p.markers.length} sticker${p.markers.length > 1 ? "s" : ""}` })
    b.append(name, meta)
    b.addEventListener("click", () => open(p))
    li.append(b)
    ul.append(li)
  }
}

const container = (): Container => (document.querySelector<HTMLInputElement>('input[name="container"]:checked')!.value as Container)

function open(p: Product | null): void {
  editing = p
  $("editor").hidden = false; $("pair").hidden = true
  $<HTMLInputElement>("f-name").value = p?.name ?? ""
  $<HTMLInputElement>("f-note").value = p?.note ?? ""
  document.querySelector<HTMLInputElement>(`input[name="container"][value="${p?.container ?? "box"}"]`)!.checked = true
  $<HTMLSelectElement>("f-size").value = String(p?.stickerMm ?? 25)
  $<HTMLInputElement>("f-diameter").value = String(p?.diameterMm ?? 50)
  $("btn-delete").hidden = !p
  say("")
  update()
  $("f-name").focus()
}

/** Live preview of the sticker layout (what will be printed and where it goes). */
function update(): void {
  const c = container()
  $("f-diameter-field").hidden = c !== "bottle"
  const size = Number($<HTMLSelectElement>("f-size").value), dia = Number($<HTMLInputElement>("f-diameter").value) || 50
  const n = stickerCount(c, size, dia)
  const svg = c === "box"
    ? `<svg viewBox="0 0 160 100"><rect x="30" y="15" width="70" height="70" rx="4" fill="#fff" stroke="#9aa3ad"/><rect x="100" y="15" width="18" height="70" fill="#eef1f5" stroke="#9aa3ad"/><rect x="52" y="37" width="26" height="26" fill="#111827"/><text x="65" y="95" font-size="9" text-anchor="middle" fill="#4b5563">front + back</text></svg>`
    : c === "bottle"
    ? `<svg viewBox="0 0 160 100"><rect x="55" y="8" width="50" height="86" rx="10" fill="#fff" stroke="#9aa3ad"/><rect x="55" y="40" width="50" height="22" fill="#e8efff" stroke="#1d4ed8"/>${Array.from({ length: Math.min(n, 3) }, (_, i) => `<rect x="${60 + i * 15}" y="44" width="12" height="12" fill="#111827"/>`).join("")}<text x="80" y="98" font-size="8" text-anchor="middle" fill="#4b5563">band of ${n}</text></svg>`
    : `<svg viewBox="0 0 160 100"><rect x="62" y="30" width="36" height="60" rx="6" fill="#fff" stroke="#9aa3ad"/><rect x="66" y="14" width="28" height="18" rx="3" fill="#eef1f5" stroke="#9aa3ad"/><rect x="73" y="16" width="14" height="14" fill="#111827"/></svg>`
  $("preview").innerHTML = svg // static markup only (no user text)
  $("preview-text").textContent = c === "box" ? `${n} stickers of ${size} mm: one on each large face.` : c === "bottle" ? `A band of ${n} stickers of ${size} mm wraps around the ${dia} mm bottle, so it is recognised from any side.` : `1 sticker of ${size} mm on the cap. Hold it close (about 25 cm).`
}

async function save(e: Event): Promise<void> {
  e.preventDefault()
  const c = container(), size = Number($<HTMLSelectElement>("f-size").value) as 15 | 20 | 25, dia = Number($<HTMLInputElement>("f-diameter").value) || 50
  const n = stickerCount(c, size, dia)
  const used = new Set(list.filter((p) => p.id !== editing?.id).flatMap((p) => p.markers))
  const keep = editing && editing.markers.length === n ? editing.markers : null
  let markers: number[]
  try { markers = keep ?? allocate(used, n) } catch (err) { say((err as Error).message); return }
  const note = $<HTMLInputElement>("f-note").value.trim()
  const parsed = productSchema.safeParse({
    id: editing?.id ?? newProductId(), name: $<HTMLInputElement>("f-name").value, ...(note ? { note } : {}),
    container: c, stickerMm: size, ...(c === "bottle" ? { diameterMm: dia } : {}), markers, updatedAt: Date.now(),
  })
  if (!parsed.success) { say("Please give the product a name (up to 80 characters)."); return }
  const p = parsed.data
  await products.set(p.id, p)
  list = editing ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p]
  saveIds(); render()
  editing = p
  $("btn-delete").hidden = false
  say(`Saved. ${keep ? "" : "New stickers allocated: print them before use. "}Generating voice…`)
  let r: Awaited<ReturnType<typeof generateVoice>>
  try { r = await generateVoice(PHRASES.announce(p.name, p.note), await ensureSession()) } catch { r = { error: "offline" } }
  if ("audio" in r) { await audioDb.set(p.id, r.audio); say("Saved with its voice. Press Listen to check it.") }
  else { await audioDb.del(p.id); say(r.error === "voice-not-configured" ? "Saved. The ElevenLabs voice is not configured yet: the phone will use its own voice." : r.error === "daily-limit" ? "Saved. The demo's daily voice limit is reached: the phone will use its own voice." : "Saved. Voice generation failed: the phone will use its own voice.") }
  void refreshVoiceBadge(r)
  void sync()
}

async function listen(): Promise<void> {
  if (!editing) return
  const audio = await audioDb.get(editing.id)
  if (audio) void new Audio(`data:audio/mpeg;base64,${audio}`).play()
  else { const u = new SpeechSynthesisUtterance(PHRASES.announce(editing.name, editing.note)); speechSynthesis.cancel(); speechSynthesis.speak(u) }
}

async function remove(): Promise<void> {
  if (!editing || !confirm(`Delete ${editing.name}? Its stickers will no longer be recognised.`)) return
  await products.del(editing.id); await audioDb.del(editing.id)
  list = list.filter((p) => p.id !== editing!.id)
  saveIds(); render()
  $("editor").hidden = true
  void sync()
}

function session(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as Session | null
    return s && LIST_ID.test(s.id) && LIST_ID.test(s.key) ? s : null
  } catch { return null }
}
async function ensureSession(): Promise<Session> {
  const s = session() ?? (await createSession())
  localStorage.setItem(SESSION_KEY, JSON.stringify(s))
  return s
}
const paired = () => !!session() && localStorage.getItem(PAIRED_KEY) === "1"
const syncText = (t: string) => { $("sync-status").textContent = t }
const time = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })

async function currentKit(): Promise<Kit> {
  const audio: Record<string, string> = {}
  for (const p of list) { const a = await audioDb.get(p.id); if (a) audio[p.id] = a }
  return { app: "talking-objects", version: 2, createdAt: Date.now(), products: list, audio }
}

/** Sends the whole list to the paired phone. Later calls wait for the running one, then send the latest state. */
let syncing: Promise<void> | null = null, again = false
async function sync(): Promise<void> {
  const s = session()
  if (!s || !paired()) { syncText("Not paired"); return }
  if (syncing) { again = true; return syncing }
  syncing = (async () => {
    do {
      again = false
      syncText("Paired · syncing…")
      try { await pushList(s, await currentKit()); syncText(`Paired · up to date (${time()})`) }
      catch (err) { syncText(`Paired · not synced: ${(err as Error).message} It will retry on the next change.`) }
    } while (again)
  })()
  try { await syncing } finally { syncing = null }
}

async function pair(): Promise<void> {
  try {
    const { id } = await ensureSession()
    localStorage.setItem(PAIRED_KEY, "1")
    await sync()
    const url = new URL(`index.html?pair=${id}`, location.href).toString()
    $<HTMLImageElement>("qr").src = await QRCode.toDataURL(url, { margin: 1, width: 560, color: { dark: "#111827", light: "#ffffff" } })
    ;(window as unknown as { __pairUrl: string }).__pairUrl = url
    $("pair").hidden = false; $("editor").hidden = true
    $("pair-title").focus()
  } catch (err) { alert((err as Error).message) }
}

async function unpair(): Promise<void> {
  const s = session()
  if (!s || !paired() || !confirm("Unpair the phone? It will forget all products on its next update.")) return
  try { await deleteList(s); localStorage.removeItem(SESSION_KEY); localStorage.removeItem(PAIRED_KEY); $("pair").hidden = true; syncText("Not paired") }
  catch (err) { alert((err as Error).message) }
}

async function refreshVoiceBadge(last?: Awaited<ReturnType<typeof generateVoice>>): Promise<void> {
  const b = $("voice-badge")
  const st = last ? ("audio" in last ? "ready" : last.error === "voice-failed" || last.error === "bad-session" ? "voice-not-configured" : last.error) : await voiceStatus()
  b.className = `badge ${st === "ready" ? "ok" : "warn"}`
  b.textContent = st === "ready" ? "Voice: ElevenLabs" : st === "daily-limit" ? "Voice: device voice (demo daily limit reached)" : st === "offline" ? "Voice: offline" : "Voice: device voice (ElevenLabs not configured)"
}

$("btn-new").addEventListener("click", () => open(null))
$("product-form").addEventListener("submit", (e) => void save(e))
$("product-form").addEventListener("change", update)
$("btn-listen").addEventListener("click", () => void listen())
$("btn-delete").addEventListener("click", () => void remove())
$("btn-close").addEventListener("click", () => { $("editor").hidden = true })
$("btn-print").addEventListener("click", () => (list.length ? printStickers(list) : alert("Create at least one product first.")))
$("btn-pair").addEventListener("click", () => void pair())
$("btn-unpair").addEventListener("click", () => void unpair())
$("btn-pair-close").addEventListener("click", () => { $("pair").hidden = true })
addEventListener("online", () => void sync())
void load().then(() => { syncText(paired() ? "Paired" : "Not paired"); return refreshVoiceBadge() })
