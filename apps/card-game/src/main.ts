// Composition root. Rendering and screens come in the next tasks; for now the game state is shown as text.
import { createTangible } from "@tangible/core"
import { browserCamera, systemClock } from "@tangible/source-browser"
import { cameraConfig, cardDataSchema, cardRegistry } from "./cards.js"
import { initialState, step, type GameInput } from "./game.js"
import { connect, InputInterpreter } from "./input.js"
import { MONSTERS } from "./monsters.js"

const out = document.getElementById("out")!
document.getElementById("start")!.addEventListener("click", async () => {
  const camera = browserCamera({ video: document.getElementById("video") as HTMLVideoElement })
  const t = await createTangible({ registry: cardRegistry, registryOptions: { dataSchema: cardDataSchema }, camera: cameraConfig, source: camera, clock: systemClock(), autoStart: false })
  let state = initialState()
  const send = (i: GameInput) => {
    state = step(state, i).state
    out.textContent = `${state.phase} · ${state.players.map((p, n) => `P${n + 1} ${MONSTERS[p.monster]!.name} ${p.hp} HP ${"●".repeat(p.pips)}`).join(" · ")}`
  }
  connect(t, new InputInterpreter(), send)
  await t.start()
})
