import { PLAYERS, type Player } from "./cards.js"
import { TIMING, type GameState } from "./game.js"
import { MAX_PIPS, MONSTERS, ROUNDS_TO_WIN } from "./monsters.js"
import { PLAYER_STYLE } from "./print.js"

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T

const SCREEN_OF: Record<GameState["phase"], string> = {
  title: "screen-title", select: "screen-select", countdown: "screen-countdown", fight: "hud", paused: "screen-paused", "round-over": "screen-round", "match-over": "screen-winner",
}

/** DOM screens and fight HUD, driven entirely by the game state. */
export class Hud {
  private current = ""
  private readonly live = $("#announcer")
  private readonly caption = $("#caption")
  private captionTimer = 0

  showScreen(id: string): void {
    if (id === this.current) return
    this.current = id
    document.querySelectorAll<HTMLElement>("[data-screen]").forEach((el) => { el.hidden = el.id !== id })
    const heading = document.getElementById(id)?.querySelector<HTMLElement>("h1, h2")
    heading?.focus({ preventScroll: true })
  }

  /** Big centre message, also read by screen readers. */
  say(text: string, kind: "strike" | "shield" | "ko" | "info" = "info"): void {
    const el = $("#banner")
    el.textContent = text
    el.className = `banner banner-${kind}`
    void el.offsetWidth
    el.classList.add("show")
    this.live.textContent = text
  }

  captionLine(text: string): void {
    this.caption.textContent = text
    window.clearTimeout(this.captionTimer)
    this.captionTimer = window.setTimeout(() => { this.caption.textContent = "" }, 1800)
  }

  render(s: GameState): void {
    this.showScreen(SCREEN_OF[s.phase])
    document.body.dataset.phase = s.phase
    if (s.phase === "title") {
      PLAYERS.forEach((p) => {
        const pl = s.players[p]
        const el = $(`#title-card-${p + 1}`)
        const ok = pl.visible && pl.face === "front"
        el.classList.toggle("ok", ok)
        el.querySelector(".state")!.textContent = ok ? "Ready" : pl.visible ? "Show the front side" : "Card not seen"
      })
    }
    if (s.phase === "select") PLAYERS.forEach((p) => this.renderSelect(p, s))
    if (s.phase === "countdown") {
      const left = Math.max(1, Math.ceil((TIMING.countdownMs - (s.t - s.phaseT)) / 1000))
      $("#countdown-number").textContent = String(left)
      $("#countdown-round").textContent = s.after === "resume" ? "Resume" : ROUNDS_TO_WIN > 1 ? `Round ${s.round}` : "Fight to the death"
    }
    if (s.phase === "fight" || s.phase === "round-over" || s.phase === "paused" || s.phase === "countdown") PLAYERS.forEach((p) => this.renderCorner(p, s))
    if (s.phase === "fight") {
      // Energy only fills while the cards are apart: say so when they are still touching.
      const help = $(".hud-help")
      help.classList.toggle("warn", s.near)
      help.textContent = s.near ? "Pull your cards apart to charge!" : "Apart: charge · Push: strike · Flip: shield"
    }
    if (s.phase === "paused" && s.lostPlayer !== null) $("#paused-who").textContent = `Show your card, ${PLAYER_STYLE[s.lostPlayer].name}`
    if (s.phase === "match-over") {
      const w = PLAYERS.find((p) => s.players[p].roundsWon >= ROUNDS_TO_WIN) ?? 0
      $("#winner-name").textContent = `${PLAYER_STYLE[w].name} survives.`
      $("#winner-monster").textContent = `${MONSTERS[s.players[w].monster]!.name} rules the night. The other one will not be coming back.`
      $("#winner-score").textContent = ROUNDS_TO_WIN > 1 ? `${s.players[0].roundsWon} – ${s.players[1].roundsWon}` : ""
    }
  }

  private renderSelect(p: Player, s: GameState): void {
    const pl = s.players[p], m = MONSTERS[pl.monster]!
    const root = $(`#select-${p + 1}`)
    $(".name", root).textContent = m.name
    $(".tagline", root).textContent = m.tagline
    $(".passive", root).textContent = m.passiveText
    $(".stat-hp", root).style.setProperty("--v", String(m.hp / 14))
    $(".stat-power", root).style.setProperty("--v", String(m.power / 3))
    $(".stat-speed", root).style.setProperty("--v", String(600 / m.pipMs))
    $(".dots", root).innerHTML = MONSTERS.map((_, i) => `<span class="${i === pl.monster ? "on" : ""}"></span>`).join("")
    root.classList.toggle("locked", pl.locked)
    $(".lock", root).textContent = pl.locked ? "Locked in! Flip back to change" : "Turn to choose · Flip to lock"
  }

  private renderCorner(p: Player, s: GameState): void {
    const pl = s.players[p], m = MONSTERS[pl.monster]!
    const root = $(`#corner-${p + 1}`)
    $(".monster", root).textContent = m.name
    const hp = $(".hp-fill", root)
    hp.style.width = `${(pl.hp / m.hp) * 100}%`
    $(".hp-text", root).textContent = `${pl.hp} / ${m.hp} HP`
    $(".hp", root).setAttribute("aria-valuenow", String(pl.hp))
    $(".hp", root).setAttribute("aria-valuemax", String(m.hp))
    $(".pips", root).innerHTML = Array.from({ length: MAX_PIPS }, (_, i) => `<span class="${i < pl.pips ? "on" : ""}"></span>`).join("")
    $(".pips", root).setAttribute("aria-label", `Energy ${pl.pips} of ${MAX_PIPS}`)
    $(".shield", root).hidden = pl.face !== "back"
    $(".rounds", root).textContent = ROUNDS_TO_WIN > 1 ? "★".repeat(pl.roundsWon) + "☆".repeat(ROUNDS_TO_WIN - pl.roundsWon) : ""
  }
}
