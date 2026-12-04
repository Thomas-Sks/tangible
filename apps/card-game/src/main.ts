// Composition root: camera -> Tangible core -> input interpreter -> game reducer -> Three.js stage, HUD and sound.
import "@fontsource/creepster"
import "./style.css"
import { createTangible, type Intrinsics, type Pose } from "@tangible/core"
import type { Fixture } from "@tangible/core/testing"
import { debugPanel, sessionRecorder } from "@tangible/devtools/debug-hud"
import { browserCamera, registerOffline, systemClock } from "@tangible/source-browser"
import { CARD_OBJECT_ID, PLAYERS, cameraConfig, cardDataSchema, cardRegistry, coreThresholds, type Player } from "./cards.js"
import { MONSTERS } from "./monsters.js"
import { initialState, step, type Effect, type GameInput, type GameState } from "./game.js"
import { Hud } from "./hud.js"
import { connect, InputInterpreter } from "./input.js"
import { printCards } from "./print.js"
import { jumpscare } from "./jumpscare.js"
import { Stage } from "./render/scene.js"
import { CAPTIONS, Sfx, type Sound } from "./sfx.js"
import QRCode from "qrcode"
import { newRoomCode, receivePhoneStream, type LinkStatus } from "@tangible/source-phone"
import { SIGNALING_URL } from "./config.js"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const stageEl = $("stage"), video = $<HTMLVideoElement>("video"), floaters = $("floaters")
const hud = new Hud()
const sfx = new Sfx()
const stage = new Stage($<HTMLCanvasElement>("gl"))
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches

let state: GameState = initialState()
let started = false
let cards: [Pose | null, Pose | null] = [null, null]
/** Monsters stay in place this long when their card is briefly missed (core keeps the last pose while present). */
const HOLD_MS = 600
let stats = { fps: 0, detectMs: 0 }
if (import.meta.env.VITE_E2E === "1") (window as unknown as { __game: () => GameState }).__game = () => state

hud.showScreen("screen-start")
if (import.meta.env.PROD) void registerOffline()
$("btn-start").focus()

function send(input: GameInput): void {
  const r = step(state, input)
  state = r.state
  r.effects.forEach(onEffect)
}

function sound(s: Sound): void {
  sfx.play(s)
  hud.captionLine(CAPTIONS[s])
}

function floater(p: Player, text: string, kind: "dmg" | "heal" | "zero"): void {
  const at = stage.headScreen(p)
  if (!at) return
  const el = document.createElement("div")
  el.className = `floater ${kind}`
  el.textContent = text
  el.style.left = `${at.x}px`
  el.style.top = `${at.y}px`
  floaters.append(el)
  setTimeout(() => el.remove(), 1200)
}

function onEffect(e: Effect): void {
  switch (e.type) {
    case "phase":
      if (e.phase === "countdown") sound("heartbeat")
      if (e.phase === "fight") { sound("go"); hud.say("FIGHT!", "info"); PLAYERS.forEach((p) => stage.play(p, "revive")) }
      if (e.phase === "round-over") sound("ko")
      break
    case "select": sound("blip"); break
    case "lock": sound(e.locked ? "lock" : "blip"); break
    case "pip": if (e.pips < 3) sound("pip"); break
    case "strike":
      sound("strike")
      stage.play(e.from, "strike")
      setTimeout(() => {
        stage.play(e.to, "hit")
        stage.burst(e.to, e.shielded ? 0x9be7ff : 0xff7a1a)
        sound("hit")
        floater(e.to, e.damage > 0 ? `-${e.damage}` : "0", e.damage > 0 ? "dmg" : "zero")
        if (e.damage > 0) splatter(e.to)
      }, 180)
      hud.say(e.clash ? "CLASH!" : e.shielded ? "BLOCKED!" : "STRIKE!", e.shielded ? "shield" : "strike")
      break
    case "too-weak": sound("weak"); hud.say("Too weak!", "info"); break
    case "shield": if (e.up) { sound("shield"); hud.say("SHIELD!", "shield") } break
    case "heal": sound("heal"); floater(e.player, `+${e.amount}`, "heal"); break
    case "hex": sound("hex"); hud.say("HEXED!", "info"); break
    case "ko": stage.play(e.player, "ko"); stage.burst(e.player, 0xb48cff); hud.say("K.O.!", "ko"); break
    case "match-won":
      // The winner screen appears behind the jumpscare; the fanfare plays once the face is gone.
      void jumpscare(sfx, reducedMotion).then(() => sound("win"))
      hud.captionLine("[horrible scream]")
      break
    case "paused": hud.say("Paused", "info"); break
    case "round-won": case "ignored": break
  }
}

async function start(remote?: () => Promise<MediaStream>): Promise<void> {
  if (started) return
  started = true
  sfx.unlock()
  $("start-error").textContent = ""
  try {
    const camera = browserCamera({ video, width: 1280, height: 720, onStats: (st) => { stats = st }, onResize: applySize, ...(remote ? { stream: remote } : {}) })
    // R records a session that can be replayed later without a camera (kit brick).
    const header = (): Fixture["header"] => ({ type: "header", version: 1, name: `monster-mash-${new Date().toISOString().replace(/[:.]/g, "-")}`, intrinsics: camera.intrinsics()!, camera: cameraConfig })
    const recorder = sessionRecorder(camera, header, { onChange: (on, n) => { $("rec").hidden = !on; hud.say(on ? "Recording…" : `Saved ${n} frames`, "info") } })
    const source = recorder.input
    const t = await createTangible({
      registry: cardRegistry, registryOptions: { dataSchema: cardDataSchema }, camera: cameraConfig, thresholds: coreThresholds,
      source, clock: systemClock(), autoStart: false,
    })
    connect(t, new InputInterpreter(), send)
    // T shows the kit's tracking panel, plus the game's own state.
    debugPanel(t, { stats: () => stats, extra: () => [`game: phase ${state.phase} · cards touching ${state.near} (strike < ${coreThresholds.near.near * 100} cm, re-arm > ${coreThresholds.near.apart * 100} cm)`] })
    t.poses.subscribe((s) => {
      cards = PLAYERS.map((p) => {
        const o = s.objects.find((x) => x.id === CARD_OBJECT_ID[p])
        return o?.cameraPose ?? (o?.lastSeenT != null && s.t - o.lastSeenT < HOLD_MS ? o.lastCameraPose : null)
      }) as [Pose | null, Pose | null]
    })
    await t.start()
    applySize(camera.intrinsics()!)
    hud.showScreen("screen-title")
    requestAnimationFrame(loop)
  } catch (err) {
    started = false
    $("start-error").textContent = `Camera not available: ${(err as Error).message}`
  }
}

/** Fit the stage to the camera image, portrait or landscape, and keep the 3D camera in sync. */
function applySize(k: Intrinsics): void {
  stageEl.style.setProperty("--aspect", `${k.width} / ${k.height}`)
  stageEl.style.setProperty("--aspect-n", String(k.width / k.height))
  document.body.dataset.orientation = k.height > k.width ? "portrait" : "landscape"
  stage.setIntrinsics(k)
  requestAnimationFrame(resize)
}

function resize(): void {
  const r = stageEl.getBoundingClientRect()
  stage.resize(Math.round(r.width), Math.round(r.height))
}

/**
 * Tension, all driven by game state:
 * - low health: red pulsing edges and a heartbeat that speeds up as health drops;
 * - a drone that rises with danger (lowest health ratio, full-energy opponent);
 * - the night closes in the longer the fight lasts;
 * - the lights die for a moment now and then, more often when someone is close to death;
 * - a full-energy monster growls and the threatened opponent's panel trembles.
 */
let lastBeat = 0, fightStart = 0, nextFlicker = 0, lastWhisper = 0
const loaded: [boolean, boolean] = [false, false]
function dread(now: number): void {
  const fighting = state.phase === "fight"
  const ratios = state.players.map((p) => p.hp / MONSTERS[p.monster]!.hp)
  const worst = Math.min(...ratios)
  const low = fighting && worst > 0 && worst <= 0.3
  document.body.classList.toggle("dread", low)
  const beatEvery = 1100 - 600 * Math.max(0, (0.3 - worst) / 0.3)
  if (low && now - lastBeat > beatEvery) { lastBeat = now; sfx.play("heartbeat") }

  if (fighting && fightStart === 0) { fightStart = now; nextFlicker = now + 8000 }
  if (!fighting && state.phase !== "paused") fightStart = 0
  const elapsed = fightStart ? (now - fightStart) / 1000 : 0
  const night = fighting ? Math.min(1, Math.max(0, (elapsed - 20) / 60)) : 0
  $("night").style.setProperty("--night", night.toFixed(3))

  const anyLoaded = state.players.some((p) => p.pips >= 3)
  sfx.setDrone(fighting ? Math.min(1, 0.25 + (1 - worst) * 0.5 + (anyLoaded ? 0.2 : 0) + night * 0.2) : 0)

  PLAYERS.forEach((p) => {
    const full = fighting && state.players[p].pips >= 3
    $(`corner-${p + 1}`).classList.toggle("loaded", full)
    $(`corner-${p === 0 ? 2 : 1}`).classList.toggle("threatened", full && !reducedMotion)
    if (full && !loaded[p]) { sound("growl"); stage.play(p, "summon") }
    loaded[p] = full
  })

  if (fighting && !reducedMotion && now > nextFlicker) {
    document.body.classList.add("flicker")
    setTimeout(() => document.body.classList.remove("flicker"), 90 + Math.random() * 140)
    if (Math.random() < 0.5) setTimeout(() => { document.body.classList.add("flicker"); setTimeout(() => document.body.classList.remove("flicker"), 70) }, 260)
    nextFlicker = now + (low ? 3500 : 7000) + Math.random() * 6000
  }
  if (fighting && night > 0.4 && now - lastWhisper > 9000 + Math.random() * 6000) { lastWhisper = now; sound("whisper") }
}

function splatter(p: Player): void {
  const el = $("splatter")
  el.className = `splatter p${p + 1}`
  void el.offsetWidth
  el.classList.add("show")
}

let last = performance.now()
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  const showMonsters = state.phase !== "title"
  PLAYERS.forEach((p) => {
    stage.setMonster(p, showMonsters ? state.players[p].monster : null)
    stage.monster(p)?.shield(state.phase === "fight" && state.players[p].face === "back")
    stage.monster(p)?.doubt(state.players[p].doubtUntil > state.t)
  })
  stage.setCards(cards)
  stage.frame(dt, reducedMotion)
  hud.render(state)
  dread(now)
  requestAnimationFrame(loop)
}

// ---- Keyboard: menus and a full fallback for selection (accessibility) ----
const KEYS: Record<string, { key: "ArrowLeft" | "ArrowRight" | "Space" | "Enter" | "Escape"; player?: Player }> = {
  a: { key: "ArrowLeft", player: 0 }, d: { key: "ArrowRight", player: 0 }, s: { key: "Space", player: 0 },
  ArrowLeft: { key: "ArrowLeft", player: 1 }, ArrowRight: { key: "ArrowRight", player: 1 }, ArrowDown: { key: "Space", player: 1 },
  Enter: { key: "Enter" }, Escape: { key: "Escape" },
}
window.addEventListener("keydown", (ev) => {
  if (ev.target instanceof HTMLButtonElement && (ev.key === "Enter" || ev.key === " ")) return
  if (ev.key === "h" || ev.key === "H") { toggleHowto(); return }
  if (ev.key === "m" || ev.key === "M") { stageEl.classList.toggle("mirrored"); return }
  if ("tTrR".includes(ev.key)) return // handled by the kit's debug panel and recorder
  if (!started) { if (ev.key === "Enter") void start(); return }
  if (ev.key === "Escape" && !$("screen-howto").hidden) { toggleHowto(false); return }
  const k = KEYS[ev.key]
  if (!k) return
  ev.preventDefault()
  send({ type: "key", t: state.t, key: k.key, ...(k.player !== undefined ? { player: k.player } : {}) })
})

function toggleHowto(show = $("screen-howto").hidden): void {
  $("screen-howto").hidden = !show
  if (show) $("howto-title").focus()
}

$("btn-start").addEventListener("click", () => void start())

const PAIR_TEXT: Record<LinkStatus, string> = {
  connecting: "Connecting to the pairing service…", "waiting-for-peer": "Waiting for your phone…", negotiating: "Phone found, connecting…",
  connected: "Phone connected!", disconnected: "Phone disconnected.", "room-full": "Room busy, reload the page.", failed: "Connection failed: are both devices on the same Wi-Fi?",
}
$("btn-phone").addEventListener("click", async () => {
  if (started) return
  sfx.unlock()
  const room = newRoomCode()
  const url = `${location.origin}${location.pathname.replace(/[^/]*$/, "")}phone.html?room=${room}`
  $<HTMLImageElement>("pair-qr").src = await QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: "#120a22", light: "#ffffff" } })
  $("pair-room").textContent = room
  $<HTMLAnchorElement>("pair-link").href = url
  $("pair").hidden = false
  const link = receivePhoneStream({
    signalingUrl: SIGNALING_URL, room, onStatus: (s) => { $("pair-status").textContent = PAIR_TEXT[s] },
    // A front (selfie) camera is shown mirrored, like a mirror; detection always uses the raw image.
    onInfo: (i) => stageEl.classList.toggle("mirrored", i.facing === "user"),
  })
  if (import.meta.env.VITE_E2E === "1") (window as unknown as { __pairUrl: string }).__pairUrl = url
  await start(() => link.stream)
})
$("btn-print").addEventListener("click", printCards)
$("btn-howto").addEventListener("click", () => toggleHowto(true))
$("btn-howto-close").addEventListener("click", () => toggleHowto(false))
window.addEventListener("resize", resize)
// Test hook: preview the jumpscare without playing a whole match.
document.addEventListener("debug-jumpscare", () => void jumpscare(sfx, reducedMotion))
