import { createTangible, preset } from "@tangible/core"
import { browserCamera, systemClock } from "@tangible/source-browser"
import { dataSchema } from "./data.js"
import { wireHandlers } from "./handlers.js"
import registry from "./registry.json"

const out = document.getElementById("out")!
document.getElementById("start")!.addEventListener("click", async () => {
  const camera = browserCamera({ video: document.getElementById("video") as HTMLVideoElement })
  const t = await createTangible({ registry, registryOptions: { dataSchema }, camera: preset("egocentric"), source: camera, clock: systemClock(), autoStart: false })
  wireHandlers(t, { show: (text) => { out.textContent = text } })
  await t.start()
})
