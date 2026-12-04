import { expect, test } from "@playwright/test"

test("phone camera page streams to the game screen over WebRTC", async ({ context, page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  await page.goto("/")
  await page.getByRole("button", { name: "Use my phone as camera" }).click()
  await expect(page.locator("#pair-status")).toHaveText("Waiting for your phone…", { timeout: 15_000 })
  await expect(page.locator("#pair-qr")).toHaveAttribute("src", /^data:image\/png/)
  // Read the link the page shows to people (works on test and production builds alike).
  await expect(page.locator("#pair-link")).toHaveAttribute("href", /phone\.html/)
  const url = (await page.locator("#pair-link").getAttribute("href"))!

  // The "phone": a second page in the same browser, using the fake camera video of the two cards.
  const phone = await context.newPage()
  await phone.goto(url)
  await phone.getByRole("button", { name: "Start camera" }).click()
  await expect(phone.locator("#status")).toHaveText(/Connected/, { timeout: 20_000 })

  // The game screen gets the stream, detects both cards and moves to monster selection.
  await expect.poll(async () => page.evaluate(() => (window as unknown as { __game: () => { phase: string } }).__game().phase), { timeout: 60_000 }).toBe("select")
  await page.screenshot({ path: "test-results/5-phone-select.png" })
  await phone.screenshot({ path: "test-results/6-phone-page.png" })
  expect(errors).toEqual([])
})
