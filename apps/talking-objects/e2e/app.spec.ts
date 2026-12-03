import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

const audit = async (page: Page, where: string) => {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()
  expect(r.violations.map((v) => `${where}: ${v.id} (${v.nodes.length})`)).toEqual([])
}

test("label a box by voice and keyboard, then picking it up says its name (fake head camera)", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Before you start" })).toBeVisible()
  await audit(page, "first run")
  await page.getByRole("button", { name: "I understand" }).click()
  await audit(page, "home")

  await page.getByRole("button", { name: "Label a box" }).click()
  await expect(page.locator("#label-step")).toHaveText("Box 4 found. Type its name, then confirm.", { timeout: 60_000 })
  await audit(page, "label")
  await page.getByLabel("Name").fill("Paracetamol 1000")
  await page.getByLabel(/Note/).fill("Morning and evening")
  await page.getByRole("button", { name: "Read it back" }).click()
  await expect(page.locator("#label-step")).toHaveText("Paracetamol 1000, note: Morning and evening. Confirm?")
  await page.getByRole("button", { name: "Confirm and save" }).click()
  await expect(page.locator("#live")).toHaveText("Saved. This box is now Paracetamol 1000.")

  await page.getByRole("button", { name: "Start listening" }).click()
  // The fake video puts the box down after 12 s and picks it up again at 15 s: the name is said again.
  await expect(page.locator("#live")).toHaveText("Paracetamol 1000. Morning and evening", { timeout: 30_000 })

  await page.getByRole("button", { name: "My boxes" }).click()
  await expect(page.locator("#list-items")).toContainText("Box 4: Paracetamol 1000 (Morning and evening)")
  await audit(page, "list")
  await page.reload()
  await page.getByRole("button", { name: "My boxes" }).click()
  await expect(page.locator("#list-items")).toContainText("Box 4: Paracetamol 1000", { timeout: 5000 }) // stored on the device
})
