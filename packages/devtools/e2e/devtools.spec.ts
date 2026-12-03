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
