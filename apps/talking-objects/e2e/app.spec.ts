import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

const audit = async (page: Page, where: string) => {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()
  expect(r.violations.map((v) => `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(" ")}`)).toEqual([])
}

test("assistant prepares a product and sends it by QR; the user picks it up and hears it", async ({ page, context }) => {
  // Backend stand-in (the real one is tested live): voice not configured yet, one-time kits.
  const kits = new Map<string, string>()
  await context.route("**/voice", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"voice-not-configured"}' }))
  await context.route("**/kits", async (r) => { kits.set("a".repeat(32), r.request().postData()!); await r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: "a".repeat(32) }) }) })
  await context.route("**/kits/*", async (r) => {
    const id = r.request().url().split("/").pop()!
    const body = kits.get(id)
    kits.delete(id)
    await r.fulfill(body ? { status: 200, contentType: "application/json", body } : { status: 404, contentType: "application/json", body: '{"error":"not-found"}' })
  })

  // Assistant desk
  await page.goto("/assistant.html")
  await audit(page, "assistant empty")
  await page.getByRole("button", { name: "Assistant code" }).click()
  await page.getByLabel("Code", { exact: true }).fill("TESTCODE")
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await page.getByRole("button", { name: "New product" }).click()
  await page.getByLabel("Name", { exact: true }).fill("Doliprane 1000")
  await page.getByLabel(/Spoken note/).fill("Morning and evening")
  await expect(page.locator("#preview-text")).toContainText("2 stickers of 25 mm")
  await page.getByRole("radio", { name: "Bottle" }).check()
  await expect(page.locator("#preview-text")).toContainText("band of")
  await page.getByRole("radio", { name: "Box" }).check()
  await audit(page, "assistant editor")
  await page.getByRole("button", { name: "Save and generate voice" }).click()
  await expect(page.locator("#editor-status")).toContainText("ElevenLabs voice is not configured yet")
  await expect(page.locator("#voice-badge")).toContainText("device voice")
  await page.getByRole("button", { name: "Send to the user" }).click()
  await expect(page.locator("#qr")).toHaveAttribute("src", /^data:image\/png/)
  await audit(page, "assistant send")
  const url = await page.evaluate(() => (window as unknown as { __kitUrl: string }).__kitUrl)

  // User phone: opens the link from the QR code
  const phone = await context.newPage()
  await phone.goto(url)
  await phone.getByRole("button", { name: "I understand" }).click()
  await expect(phone.locator("#live")).toHaveText("1 product received. Press Start listening, then pick one up.")
  expect(new URL(phone.url()).search).toBe("") // the single-use link is removed from the address bar
  await audit(phone, "user home")
  await phone.getByRole("button", { name: "Start listening" }).click()
  await expect(phone.locator("#live")).toHaveText("Doliprane 1000. Morning and evening", { timeout: 40_000 })

  // The link works only once
  const again = await context.newPage()
  await again.goto(url)
  await expect(again.locator("#live")).toHaveText("This link has expired or was already used. Ask your assistant for a new code.")
})
