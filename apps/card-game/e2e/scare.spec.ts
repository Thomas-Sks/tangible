import { expect, test } from "@playwright/test"

test("winner jumpscare: face fills the screen, then disappears; it can be switched off", async ({ page }) => {
  await page.goto("/")
  await page.screenshot({ path: "test-results/7-start-horror.png" })
  await page.evaluate(() => document.dispatchEvent(new CustomEvent("debug-jumpscare")))
  await expect(page.locator(".jumpscare")).toBeVisible()
  await page.waitForTimeout(700)
  await page.screenshot({ path: "test-results/8-jumpscare.png" })
  const box = await page.locator(".jumpscare .face").boundingBox()
  expect(box!.width).toBeGreaterThan(550)
  await expect(page.locator(".jumpscare")).toHaveCount(0, { timeout: 4000 })
  // Switched off: nothing appears.
  await page.getByLabel(/Jumpscare at the end/).uncheck()
  await page.evaluate(() => document.dispatchEvent(new CustomEvent("debug-jumpscare")))
  await page.waitForTimeout(300)
  await expect(page.locator(".jumpscare")).toHaveCount(0)
})
