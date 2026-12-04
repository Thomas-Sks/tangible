// Helper desk: create products, generate their voice (ElevenLabs via the backend), print stickers, pair the phone once by QR.
// After pairing, every save or delete updates the phone's list (silent sync).
import QRCode from "qrcode"
import { createSession, deleteList, generateVoice, LIST_ID, pushList, voiceStatus, type Session } from "./api.js"
import { kv } from "./db.js"
import { allocate, DEFAULT_STICKER, layout, newProductId, productSchema, stickerCount, type Container, type Kit, type Product } from "./model.js"
import { PHRASES } from "./phrases.js"
import { illustration } from "./illustration.js"
import { printStickers } from "./print.js"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const products = kv<Product>("talking-objects-helper-products")
const audioDb = kv<string>("talking-objects-helper-audio")
// This desk's session (list id + write key) and whether its QR code was shown. Other visitors never share them.
const SESSION_KEY = "talking-objects-helper-session", PAIRED_KEY = "talking-objects-helper-paired"
const PRINTED_KEY = "talking-objects-helper-printed"
let list: Product[] = []
let editing: Product | null = null
const voiced = new Set<string>() // products with an ElevenLabs clip
const CONTAINER: Record<Container, string> = { box: "Box", bottle: "Bottle", small: "Small item" }

/** Which sticker codes were printed, per product: a product needs printing when its codes changed since. */
const printed = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(PRINTED_KEY) ?? "{}") as Record<string, string> } catch { return {} } }
const toPrint = (p: Product) => printed()[p.id] !== p.markers.join(",")
const say = (t: string) => { $("editor-status").textContent = t }

async function load(): Promise<void> {
  const ids = JSON.parse(localStorage.getItem("talking-objects-helper-ids") ?? "[]") as string[]
  list = (await Promise.all(ids.map((id) => products.get(id)))).filter((p): p is Product => !!p && productSchema.safeParse(p).success)
  for (const p of list) if (await audioDb.get(p.id)) voiced.add(p.id)
  render()
}
const saveIds = () => localStorage.setItem("talking-objects-helper-ids", JSON.stringify(list.map((p) => p.id)))

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) => {
  const e = document.createElement(tag); e.className = className
  if (text !== undefined) e.textContent = text
  return e
}

function render(): void {
  const ul = $("product-list")
  ul.replaceChildren()
  if (!list.length) {
    const li = el("li", "empty")
    li.append(el("p", "empty-title", "No products yet. Create the first one."), el("p", "hint", "Ketchup, mustard, a spice jar, a can, a medicine box: anything the person you help needs to tell apart."))
    ul.append(li)
  }
  for (const p of list) {
    const li = document.createElement("li")
    const b = el("button", "tile")
    b.type = "button"
    if (editing?.id === p.id) b.setAttribute("aria-current", "true")
    const art = el("span", "tile-art")
    art.innerHTML = illustration(p) // shapes only, no user text
    const body = el("span", "tile-body")
    body.append(el("span", "tile-name", p.name), el("span", "tile-note", p.note ?? "No spoken note"))
    const tags = el("span", "tile-tags")
    tags.append(el("span", "tag", `${CONTAINER[p.container]} · ${p.markers.length} × ${p.stickerMm} mm`))
    tags.append(voiced.has(p.id) ? el("span", "tag ok", "ElevenLabs voice") : el("span", "tag", "Device voice"))
    if (toPrint(p)) tags.append(el("span", "tag warn", "To print"))
    body.append(tags)
    b.append(art, body)
    b.addEventListener("click", () => open(p))
    li.append(b)
    ul.append(li)
  }
  renderSteps()
}

function renderSteps(): void {
  const n = list.length, pending = list.filter(toPrint).length, isPaired = paired()
  $("products-status").textContent = n ? `${n} product${n === 1 ? "" : "s"}` : "Nothing yet"
  $("print-status").textContent = !n ? "Nothing to print" : pending ? `${pending} product${pending === 1 ? "" : "s"} to print` : "All stickers printed"
  $("step-products").classList.toggle("done", n > 0)
  $("btn-new").classList.toggle("primary", n === 0)
  $("step-print").classList.toggle("done", n > 0 && pending === 0)
  $("step-phone").classList.toggle("done", isPaired)
  $("btn-print").classList.toggle("primary", pending > 0)
  $("btn-pair").classList.toggle("primary", n > 0 && pending === 0 && !isPaired)
  $("btn-pair").textContent = isPaired ? "Show the code" : "Pair the phone"
  $("btn-unpair").hidden = !isPaired
}

function showPanel(id: "editor" | "pair" | null): void {
  $("editor").hidden = id !== "editor"; $("pair").hidden = id !== "pair"
  if (id !== "editor") { editing = null; render() }
}

const container = (): Container => (document.querySelector<HTMLInputElement>('input[name="container"]:checked')!.value as Container)

function open(p: Product | null): void {
  showPanel("editor")
  editing = p
  render()
  $("editor-title").textContent = p ? "Edit product" : "New product"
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

/** Live preview: the container with the very codes that will be printed (kept, or the next free ones). */
function update(): void {
  const c = container()
  $("f-diameter-field").hidden = c !== "bottle"
  const size = Number($<HTMLSelectElement>("f-size").value) as 15 | 20 | 25, dia = Number($<HTMLInputElement>("f-diameter").value) || 50
  const n = stickerCount(c, size, dia)
  const used = new Set(list.filter((p) => p.id !== editing?.id).flatMap((p) => p.markers))
  let markers: number[]
  try { markers = editing && editing.markers.length === n ? editing.markers : allocate(used, n) } catch { markers = Array.from({ length: n }, (_, i) => i) }
  $("preview").innerHTML = illustration({ container: c, markers, stickerMm: size, diameterMm: dia }) // shapes only (no user text)
  $("preview-text").textContent = c === "box" ? `${n} stickers of ${size} mm: one on each large face.` : c === "bottle" ? `A band of ${n} stickers of ${size} mm wraps around the ${dia} mm bottle, so it is recognised from any side.` : `1 sticker of ${size} mm on the cap. Hold it close (about 25 cm).`
  $("preview-codes").textContent = `Codes ${markers.map((m) => `#${m}`).join(", ")}${editing && editing.markers.length === n ? "" : " (new: print them before use)"}`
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
  $("editor-title").textContent = "Edit product"
  update()
  say(`Saved. ${keep ? "" : "New stickers allocated: print them before use. "}Generating voice…`)
  let r: Awaited<ReturnType<typeof generateVoice>>
  try { r = await generateVoice(PHRASES.announce(p.name, p.note), await ensureSession()) } catch { r = { error: "offline" } }
  if ("audio" in r) { await audioDb.set(p.id, r.audio); voiced.add(p.id); render(); say("Saved with its voice. Press Listen to check it.") }
  else { await audioDb.del(p.id); voiced.delete(p.id); render(); say(r.error === "voice-not-configured" ? "Saved. The ElevenLabs voice is not configured yet: the phone will use its own voice." : r.error === "daily-limit" ? "Saved. The demo's daily voice limit is reached: the phone will use its own voice." : "Saved. Voice generation failed: the phone will use its own voice.") }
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
  voiced.delete(editing.id)
  saveIds()
  showPanel(null)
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
const syncText = (t: string) => { $("sync-status").textContent = t; renderSteps() }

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
      syncText("Syncing…")
      try { await pushList(s, await currentKit()); syncText("Paired · up to date") }
      catch (err) { syncText(`Not synced, retries on the next change (${(err as Error).message})`) }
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
    showPanel("pair")
    $("pair-title").focus()
  } catch (err) { alert((err as Error).message) }
}

async function unpair(): Promise<void> {
  const s = session()
  if (!s || !paired() || !confirm("Unpair the phone? It will forget all products on its next update.")) return
  try { await deleteList(s); localStorage.removeItem(SESSION_KEY); localStorage.removeItem(PAIRED_KEY); showPanel(null); syncText("Not paired") }
  catch (err) { alert((err as Error).message) }
}

async function refreshVoiceBadge(last?: Awaited<ReturnType<typeof generateVoice>>): Promise<void> {
  const b = $("voice-badge")
  const st = last ? ("audio" in last ? "ready" : last.error === "voice-failed" || last.error === "bad-session" ? "voice-not-configured" : last.error) : await voiceStatus()
  b.className = `chip ${st === "ready" ? "ok" : "warn"}`
  b.textContent = st === "ready" ? "ElevenLabs voice ready" : st === "daily-limit" ? "Voice: device voice (demo daily limit reached)" : st === "offline" ? "Voice: offline" : "Voice: device voice (ElevenLabs not configured)"
}

$("btn-new").addEventListener("click", () => open(null))
$("product-form").addEventListener("submit", (e) => void save(e))
$("product-form").addEventListener("change", (e) => {
  if ((e.target as HTMLInputElement).name === "container") $<HTMLSelectElement>("f-size").value = String(DEFAULT_STICKER[container()])
  update()
})
$("btn-listen").addEventListener("click", () => void listen())
$("btn-delete").addEventListener("click", () => void remove())
$("btn-close").addEventListener("click", () => showPanel(null))
$("btn-print").addEventListener("click", () => {
  if (!list.length) { alert("Create at least one product first."); return }
  printStickers(list)
  localStorage.setItem(PRINTED_KEY, JSON.stringify(Object.fromEntries(list.map((p) => [p.id, p.markers.join(",")]))))
  render()
})
$("btn-pair").addEventListener("click", () => void pair())
$("btn-unpair").addEventListener("click", () => void unpair())
$("btn-pair-close").addEventListener("click", () => showPanel(null))
addEventListener("online", () => void sync())
void load().then(() => { syncText(paired() ? "Paired" : "Not paired"); return refreshVoiceBadge() })
$("f-diameter").addEventListener("input", update)
