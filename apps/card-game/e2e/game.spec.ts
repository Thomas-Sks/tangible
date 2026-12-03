import { expect, test } from "@playwright/test"

type S = { phase: string; players: Array<{ monster: number; hp: number; pips: number; locked: boolean }> }
const game = (page: import("@playwright/test").Page) => page.evaluate(() => (window as unknown as { __game: () => S }).__game())

test("start → title → select → fight with monsters on the cards (Chrome fake camera)", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  await page.goto("/")
  await page.screenshot({ path: "test-results/1-start.png" })
  await page.getByRole("button", { name: "Start" }).click()
  await expect.poll(async () => (await game(page)).phase, { timeout: 60_000 }).toBe("select")
  await page.waitForTimeout(1200)
  await page.screenshot({ path: "test-results/2-select.png" })
  await page.keyboard.press("d")
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight")
  await page.keyboard.press("s"); await page.keyboard.press("ArrowDown")
  await expect.poll(async () => (await game(page)).phase, { timeout: 10_000 }).toBe("fight")
  await page.waitForTimeout(1500)
  await page.screenshot({ path: "test-results/3-fight.png" })
  const s = await game(page)
  expect(s.players.map((p) => p.monster)).toEqual([1, 2])
  // The clip pushes card 2 into card 1 every 14 s: wait for a strike to land.
  await expect.poll(async () => (await game(page)).players.some((p) => p.hp < [14, 8, 11, 10][p.monster]!), { timeout: 30_000 }).toBe(true)
  await page.waitForTimeout(300)
  await page.screenshot({ path: "test-results/4-strike.png" })
  await expect(page.locator("body")).not.toContainText("🦇")
  expect(errors).toEqual([])
})
