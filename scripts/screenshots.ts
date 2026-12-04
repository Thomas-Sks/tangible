// Regenerates the README screenshots in docs/screenshots/ (pnpm screenshots).
// Each app is built as for its E2E tests (VITE_E2E=1), served locally, and driven by Chrome with the same fake
// camera video as its tests. Talking Objects uses a stand-in backend, so nothing is sent to AWS or ElevenLabs.
import { chromium, type Browser, type BrowserContext } from "@playwright/test"
import { execSync, spawn, type ChildProcess } from "node:child_process"
import { mkdirSync } from "node:fs"
import { resolve } from "node:path"
import { makeVideo as gameVideo } from "../apps/card-game/e2e/make-video.js"
import { makeVideo as talkingVideo } from "../apps/talking-objects/e2e/make-video.js"
import { makeVideo as devtoolsVideo } from "../packages/devtools/e2e/make-video.js"

const root = resolve(import.meta.dirname, "..")
const out = resolve(root, "docs/screenshots")
mkdirSync(out, { recursive: true })
const shot = (name: string) => resolve(out, `${name}.png`)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function serve(dir: string, port: number): Promise<ChildProcess> {
  execSync("npx vite build", { cwd: resolve(root, dir), stdio: "ignore", env: { ...process.env, VITE_E2E: "1" } })
  const p = spawn("npx", ["vite", "preview", "--port", String(port), "--strictPort", "--bypass-lock"], { cwd: resolve(root, dir), stdio: "ignore" })
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) return p } catch { /* not up yet */ } await wait(500) }
  throw new Error(`${dir} did not start on ${port}`)
}
const chrome = (video: string, gl = false): Promise<Browser> => chromium.launch({
  channel: "chrome",
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`, "--autoplay-policy=no-user-gesture-required", ...(gl ? ["--use-gl=angle", "--use-angle=swiftshader"] : [])],
})

async function cardGame(): Promise<void> {
  const server = await serve("apps/card-game", 4191)
  const browser = await chrome(gameVideo(resolve(root, "apps/card-game/test-results/fake-camera.y4m")), true)
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
    const phase = () => page.evaluate(() => (window as unknown as { __game: () => { phase: string } }).__game().phase)
    await page.goto("http://localhost:4191/?calm=1")
    await wait(800); await page.screenshot({ path: shot("monster-start") })
    await page.getByRole("button", { name: "Start" }).click()
    for (let i = 0; i < 120 && (await phase()) !== "select"; i++) await wait(500)
    await wait(1500); await page.screenshot({ path: shot("monster-select") })
    for (const k of ["d", "ArrowRight", "ArrowRight", "s", "ArrowDown"]) await page.keyboard.press(k)
    for (let i = 0; i < 40 && (await phase()) !== "fight"; i++) await wait(250)
    await wait(2000); await page.screenshot({ path: shot("monster-fight") })
  } finally { await browser.close(); server.kill() }
}

/** Stand-in for the Talking Objects API: voice not configured, shared lists in memory. */
async function fakeBackend(ctx: BrowserContext): Promise<void> {
  const lists = new Map<string, string>()
  await ctx.route("**/voice", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"voice-not-configured"}' }))
  await ctx.route("**/lists", (r) => { lists.set("a".repeat(32), ""); return r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: "a".repeat(32), key: "b".repeat(32) }) }) })
  await ctx.route("**/lists/*", (r) => {
    const id = r.request().url().split("/").pop()!
    if (r.request().method() === "PUT") { lists.set(id, r.request().postData()!); return r.fulfill({ status: 200, contentType: "application/json", body: "{}" }) }
    const body = lists.get(id)
    return body ? r.fulfill({ status: 200, contentType: "application/json", headers: { etag: '"1"' }, body }) : r.fulfill({ status: 404, body: "{}" })
  })
}

async function talkingObjects(): Promise<void> {
  const server = await serve("apps/talking-objects", 4192)
  const browser = await chrome(talkingVideo(resolve(root, "apps/talking-objects/test-results/fake-camera.y4m")))
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } })
    await fakeBackend(ctx)
    const page = await ctx.newPage()
    page.on("dialog", (d) => void d.accept())
    await page.goto("http://localhost:4192/helper.html")
    // The first product gets marker 0: the one the fake camera shows being picked up.
    const products: Array<[string, string, string]> = [["Cornflakes", "box", "Breakfast cereal"], ["Ketchup", "bottle", "Keep in the fridge once opened"], ["Paprika", "small", "Smoked, sweet"], ["Mustard", "bottle", "Strong, from Dijon"]]
    for (const [name, container, note] of products) {
      await page.getByRole("button", { name: "New product" }).click()
      await page.getByLabel("Name", { exact: true }).fill(name)
      await page.getByLabel(/Spoken note/).fill(note)
      await page.locator(`input[name=container][value=${container}]`).check()
      await page.getByRole("button", { name: "Save and generate voice" }).click()
      await wait(400)
    }
    await page.locator(".tile").filter({ hasText: "Ketchup" }).click()
    await wait(400); await page.screenshot({ path: shot("helper-desk") })
    await page.getByRole("button", { name: "Pair the phone" }).click()
    await wait(800); await page.screenshot({ path: shot("helper-pairing") })
    const url = await page.evaluate(() => (window as unknown as { __pairUrl: string }).__pairUrl)
    const phone = await ctx.newPage() // same context: it shares the stand-in backend with the helper desk
    await phone.setViewportSize({ width: 390, height: 844 })
    await phone.goto(url)
    await phone.getByRole("button", { name: "I understand" }).click()
    await phone.getByRole("button", { name: "Start listening" }).click()
    await phone.waitForFunction(() => document.getElementById("last")?.textContent?.includes("Cornflakes"), null, { timeout: 60_000 })
    await wait(300); await phone.screenshot({ path: shot("phone-heard") })
  } finally { await browser.close(); server.kill() }
}

async function devtools(): Promise<void> {
  const server = await serve("packages/devtools", 4193)
  const browser = await chrome(devtoolsVideo(resolve(root, "packages/devtools/test-results/fake-camera.y4m")))
  try {
    const page = await (await browser.newContext({ viewport: { width: 1366, height: 820 } })).newPage()
    await page.goto("http://localhost:4193/?autostart=1&preset=overhead")
    const events = () => page.evaluate(() => (window as unknown as { __tangible?: { events: { name: string }[] } }).__tangible?.events ?? [])
    for (let i = 0; i < 120 && !(await events()).some((e) => e.name === "near"); i++) await wait(500)
    await wait(800); await page.screenshot({ path: shot("devtools-live") })
  } finally { await browser.close(); server.kill() }
}

for (const [name, run] of [["card game", cardGame], ["talking objects", talkingObjects], ["devtools", devtools]] as const) {
  process.stdout.write(`${name}… `)
  await run()
  console.log("done")
}
console.log(`screenshots written to ${out}`)
