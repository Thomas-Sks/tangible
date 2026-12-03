import { expect, test } from "@playwright/test"

type Ev = { name: string; object?: string; a?: string; b?: string; confidence: number }

test("live camera → OpenCV.js worker → core events (Chrome fake camera)", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  await page.goto("/?autostart=1&preset=overhead")
  await expect(page.locator("#status")).toContainText("Camera running", { timeout: 60_000 })
  const events = async () => page.evaluate(() => (window as unknown as { __tangible: { events: Ev[] } }).__tangible.events)
  await expect.poll(async () => (await events()).some((e) => e.name === "appear" && e.object === "object-a"), { timeout: 20_000 }).toBe(true)
  await expect.poll(async () => (await events()).some((e) => e.name === "near"), { timeout: 20_000 }).toBe(true)
  const all = await events()
  expect(all.filter((e) => e.name === "uncertain")).toEqual([])
  await expect(page.locator("#stat-frame")).toHaveText("ref")
  await expect(page.locator("#stat-k")).toContainText("estimated")
  expect(errors).toEqual([])
})

test("registry errors are shown in an agent-readable form", async ({ page }) => {
  await page.goto("/")
  await page.locator("#registry").fill('{"version":1,"objects":[{"id":"x","markers":[{"id":99,"size":0.05}]}]}')
  await page.getByRole("button", { name: "Validate" }).click()
  await expect(page.locator("#registry-errors")).toContainText("objects.0.markers.0.id: expected integer in [0, 49]")
})

test("a registry passed in the URL cannot inject HTML into the event log", async ({ page }) => {
  const evil = { version: 1, objects: [{ id: '<img src=x onerror="window.__pwned=1">', markers: [{ id: 1, size: 0.05 }] }, { id: "object-b", markers: [{ id: 2, size: 0.05 }] }], references: [{ id: "ref", markers: [{ id: 0, size: 0.05 }] }] }
  await page.goto(`/?autostart=1&preset=overhead&registry=${encodeURIComponent(JSON.stringify(evil))}`)
  await expect(page.locator("#status")).toContainText("Camera running", { timeout: 60_000 })
  await expect(page.locator("#log li").first()).toBeVisible({ timeout: 20_000 })
  await expect(page.locator("#log img")).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined()
})

type Cam = { start(): Promise<void>; stop(): void; status(): string; crashDetectorForTest(): void; video: HTMLVideoElement }
const liveTracks = (page: import("@playwright/test").Page) => page.evaluate(() => {
  const v = (window as unknown as { __tangible: { camera: Cam } }).__tangible.camera.video
  return ((v.srcObject as MediaStream | null)?.getTracks() ?? []).filter((t) => t.readyState === "live").length
})

test("camera adapter: stop() during start leaves the camera off; start() twice opens one stream", async ({ page }) => {
  await page.goto("/?autostart=1&preset=overhead")
  await expect(page.locator("#status")).toContainText("Camera running", { timeout: 60_000 })
  const r = await page.evaluate(async () => {
    const cam = (window as unknown as { __tangible: { camera: Cam } }).__tangible.camera
    cam.stop()
    const a = cam.start(), b = cam.start()
    const same = a === b
    await a
    const tracksAfterDouble = ((cam.video.srcObject as MediaStream).getTracks()).length
    cam.stop()
    const p = cam.start()
    cam.stop() // during start
    await p.catch(() => {})
    await new Promise((res) => setTimeout(res, 500))
    return { same, tracksAfterDouble, status: cam.status() }
  })
  expect(r.same).toBe(true)
  expect(r.tracksAfterDouble).toBe(1)
  expect(r.status).toBe("stopped")
  expect(await liveTracks(page)).toBe(0)
})

test("camera adapter: a crashed detector is restarted and detection resumes", async ({ page }) => {
  type G = { __tangible: { camera: Cam; frames?: number; statuses?: string[] } }
  await page.goto("/?autostart=1&preset=overhead")
  await expect(page.locator("#status")).toContainText("Camera running", { timeout: 60_000 })
  await page.evaluate(() => (window as unknown as G).__tangible.camera.crashDetectorForTest())
  await expect.poll(() => page.evaluate(() => (window as unknown as G).__tangible.statuses ?? []), { timeout: 15_000 }).toContain("recovering")
  await expect.poll(() => page.evaluate(() => (window as unknown as G).__tangible.camera.status()), { timeout: 60_000 }).toBe("running")
  const after = await page.evaluate(() => (window as unknown as G).__tangible.frames ?? 0)
  await expect.poll(() => page.evaluate(() => (window as unknown as G).__tangible.frames ?? 0), { timeout: 15_000 }).toBeGreaterThan(after + 10)
})
