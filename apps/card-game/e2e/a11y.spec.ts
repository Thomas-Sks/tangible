import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

test("start, how-to and selection screens have no WCAG 2.2 AA violations", async ({ page }) => {
  const audit = async (where: string) => {
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()
    return r.violations.map((v) => `${where}: ${v.id} – ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(", ")}`)
  }
  await page.goto("/")
  const found = [...await audit("start")]
  await page.getByRole("button", { name: "How to play" }).click()
  found.push(...await audit("how to play"))
  await page.getByRole("button", { name: "Got it" }).click()
  await page.getByRole("button", { name: "Start" }).click()
  await expect.poll(async () => page.evaluate(() => (window as unknown as { __game: () => { phase: string } }).__game().phase), { timeout: 60_000 }).toBe("select")
  found.push(...await audit("select"))
  expect(found).toEqual([])
})
