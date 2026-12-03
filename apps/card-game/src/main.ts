// Composition root: camera -> Tangible core -> input interpreter -> game reducer -> Three.js stage, HUD and sound.
import "@fontsource/creepster"
import "./style.css"
import { createTangible, type Pose } from "@tangible/core"
import { browserCamera, systemClock } from "@tangible/source-browser"
import { CARD_OBJECT_ID, PLAYERS, cameraConfig, cardDataSchema, cardRegistry, type Player } from "./cards.js"
import { initialState, step, type Effect, type GameInput, type GameState } from "./game.js"
import { Hud } from "./hud.js"
import { connect, InputInterpreter } from "./input.js"
import { printCards } from "./print.js"
import { Stage } from "./render/scene.js"
import { CAPTIONS, Sfx, type Sound } from "./sfx.js"

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const stageEl = $("stage"), video = $<HTMLVideoElement>("video"), floaters = $("floaters")
const hud = new Hud()
const sfx = new Sfx()
const stage = new Stage($<HTMLCanvasElement>("gl"))
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches

let state: GameState = initialState()
let started = false
let cards: [Pose | null, Pose | null] = [null, null]
;(window as unknown as { __game: () => GameState }).__game = () => state

hud.showScreen("screen-start")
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
      if (e.phase === "countdown") sound("tick")
      if (e.phase === "fight") { sound("go"); hud.say("FIGHT!", "info"); PLAYERS.forEach((p) => stage.play(p, "revive")) }
      if (e.phase === "round-over") sound("ko")
      break
    case "select": sound("blip"); break
    case "lock": sound(e.locked ? "lock" : "blip"); break
    case "pip": if (e.pips === 3) sound("pip"); break
    case "strike":
      sound("strike")
      stage.play(e.from, "strike")
      setTimeout(() => {
        stage.play(e.to, "hit")
        stage.burst(e.to, e.shielded ? 0x9be7ff : 0xff7a1a)
        sound("hit")
        floater(e.to, e.damage > 0 ? `-${e.damage}` : "0", e.damage > 0 ? "dmg" : "zero")
      }, 180)
      hud.say(e.clash ? "CLASH!" : e.shielded ? "BLOCKED!" : "STRIKE!", e.shielded ? "shield" : "strike")
      break
    case "too-weak": sound("weak"); hud.say("Too weak!", "info"); break
    case "shield": if (e.up) { sound("shield"); hud.say("SHIELD!", "shield") } break
    case "heal": sound("heal"); floater(e.player, `+${e.amount}`, "heal"); break
    case "hex": sound("hex"); hud.say("HEXED!", "info"); break
    case "ko": stage.play(e.player, "ko"); stage.burst(e.player, 0xb48cff); hud.say("K.O.!", "ko"); break
    case "match-won": sound("win"); break
    case "paused": hud.say("Paused", "info"); break
    case "round-won": case "ignored": break
  }
}

async function start(): Promise<void> {
  if (started) return
  started = true
  sfx.unlock()
  $("start-error").textContent = ""
  try {
    const camera = browserCamera({ video, width: 1280, height: 720 })
    const t = await createTangible({
      registry: cardRegistry, registryOptions: { dataSchema: cardDataSchema }, camera: cameraConfig,
      source: camera, clock: systemClock(), autoStart: false,
    })
    connect(t, new InputInterpreter(), send)
    t.poses.subscribe((s) => {
      cards = PLAYERS.map((p) => s.objects.find((o) => o.id === CARD_OBJECT_ID[p])?.cameraPose ?? null) as [Pose | null, Pose | null]
    })
    await t.start()
    const k = camera.intrinsics()!
    stageEl.style.setProperty("--aspect", `${k.width} / ${k.height}`)
    stageEl.style.setProperty("--aspect-n", String(k.width / k.height))
    stage.setIntrinsics(k)
    resize()
    hud.showScreen("screen-title")
    requestAnimationFrame(loop)
  } catch (err) {
    started = false
    $("start-error").textContent = `Camera not available: ${(err as Error).message}`
  }
}

function resize(): void {
  const r = stageEl.getBoundingClientRect()
  stage.resize(Math.round(r.width), Math.round(r.height))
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
$("btn-print").addEventListener("click", printCards)
$("btn-howto").addEventListener("click", () => toggleHowto(true))
$("btn-howto-close").addEventListener("click", () => toggleHowto(false))
window.addEventListener("resize", resize)
