import { expect, test } from "@playwright/test"

test("winner jumpscare: face fills the screen, then disappears; calm mode turns it off", async ({ page }) => {
  await page.goto("/")
  await page.screenshot({ path: "test-results/7-start-horror.png" })
  const width = await page.evaluate(async () => {
    document.dispatchEvent(new CustomEvent("debug-jumpscare"))
    await new Promise((r) => setTimeout(r, 600))
    return document.querySelector(".jumpscare .face")?.getBoundingClientRect().width ?? 0
  })
  expect(width).toBeGreaterThan(550)
  await expect(page.locator(".jumpscare")).toHaveCount(0, { timeout: 4000 })
  // The menu does not announce it.
  await expect(page.locator("body")).not.toContainText(/jumpscare|scream/i)
  // Calm mode: nothing appears.
  await page.goto("/?calm=1")
  await page.evaluate(() => document.dispatchEvent(new CustomEvent("debug-jumpscare")))
  await page.waitForTimeout(300)
  await expect(page.locator(".jumpscare")).toHaveCount(0)
})
