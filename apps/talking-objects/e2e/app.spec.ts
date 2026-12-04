import AxeBuilder from "@axe-core/playwright"
import { expect, test, type BrowserContext, type Page } from "@playwright/test"

const audit = async (page: Page, where: string) => {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()
  expect(r.violations.map((v) => `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(" ")}`)).toEqual([])
}

/** Backend stand-in (the real one is tested live): voice not configured yet, shared lists with ETags. */
async function fakeBackend(context: BrowserContext) {
  const lists = new Map<string, { body: string; etag: string }>()
  let n = 0
  await context.route("**/voice", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"voice-not-configured"}' }))
  await context.route("**/lists", async (r) => {
    expect(r.request().headers()["x-helper-code"]).toBe("TESTCODE")
    const id = String(++n).padStart(32, "a")
    lists.set(id, { body: "", etag: "" })
    await r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id }) })
  })
  await context.route("**/lists/*", async (r) => {
    const id = r.request().url().split("/").pop()!, method = r.request().method(), cur = lists.get(id)
    if (method === "PUT") {
      expect(r.request().headers()["x-helper-code"]).toBe("TESTCODE")
      if (!cur) return r.fulfill({ status: 404, contentType: "application/json", body: '{"error":"not-found"}' })
      lists.set(id, { body: r.request().postData()!, etag: `"${++n}"` })
      return r.fulfill({ status: 200, contentType: "application/json", body: "{}" })
    }
    if (method === "DELETE") { lists.delete(id); return r.fulfill({ status: 204, body: "" }) }
    if (!cur?.body) return r.fulfill({ status: 404, contentType: "application/json", body: '{"error":"not-found"}' })
    if (r.request().headers()["if-none-match"] === cur.etag) return r.fulfill({ status: 304, body: "" })
    return r.fulfill({ status: 200, contentType: "application/json", headers: { etag: cur.etag }, body: cur.body })
  })
  return lists
}

const sync = (page: Page) => page.evaluate(() => (window as unknown as { __talking: { sync: () => Promise<void> } }).__talking.sync())

test("helper pairs the phone once; products then reach it silently; the user picks one up and hears it", async ({ page, context }) => {
  const lists = await fakeBackend(context)

  // Helper desk
  await page.goto("/helper.html")
  await audit(page, "helper empty")
  await page.getByRole("button", { name: "Helper code" }).click()
  await page.getByLabel("Code", { exact: true }).fill("TESTCODE")
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await page.getByRole("button", { name: "New product" }).click()
  await page.getByLabel("Name", { exact: true }).fill("Cornflakes")
  await page.getByLabel(/Spoken note/).fill("Breakfast cereal")
  await expect(page.locator("#preview-text")).toContainText("2 stickers of 25 mm")
  await page.getByRole("radio", { name: "Bottle" }).check()
  await expect(page.locator("#preview-text")).toContainText("band of")
  await page.getByRole("radio", { name: "Box" }).check()
  await audit(page, "helper editor")
  await page.getByRole("button", { name: "Save and generate voice" }).click()
  await expect(page.locator("#editor-status")).toContainText("ElevenLabs voice is not configured yet")
  await expect(page.locator("#voice-badge")).toContainText("device voice")
  await page.getByRole("button", { name: "Pair the phone" }).click()
  await expect(page.locator("#qr")).toHaveAttribute("src", /^data:image\/png/)
  await expect(page.locator("#sync-status")).toContainText("Paired")
  await audit(page, "helper pair")
  const url = await page.evaluate(() => (window as unknown as { __pairUrl: string }).__pairUrl)
  expect(url).toMatch(/index\.html\?pair=[a-f0-9]{32}$/)

  // User phone: opens the pairing link once
  const phone = await context.newPage()
  await phone.goto(url)
  await phone.getByRole("button", { name: "I understand" }).click()
  await expect(phone.locator("#live")).toHaveText("Paired with your helper. Press Start listening, then pick up a product.")
  expect(new URL(phone.url()).search).toBe("") // the secret id does not stay in the address bar
  await expect(phone.locator("#product-count")).toHaveText("1 product")
  await audit(phone, "user home")

  // The helper adds a product: it reaches the phone without any announcement
  await page.getByRole("button", { name: "New product" }).click()
  await page.getByLabel("Name", { exact: true }).fill("Paprika")
  await page.getByRole("radio", { name: "Small item" }).check()
  await page.getByRole("button", { name: "Save and generate voice" }).click()
  await expect(page.locator("#editor-status")).toContainText("Saved")
  await expect.poll(async () => { await sync(phone); return phone.locator("#product-count").textContent() }).toBe("2 products")
  await expect(page.locator("#sync-status")).toContainText("up to date")
  await expect(phone.locator("#list-items")).toContainText("Paprika")
  await expect(phone.locator("#live")).toHaveText("Paired with your helper. Press Start listening, then pick up a product.")

  await phone.getByRole("button", { name: "Start listening" }).click()
  await expect(phone.locator("#live")).toHaveText("Cornflakes. Breakfast cereal", { timeout: 40_000 })

  // An update while listening (Paprika deleted: new layout) keeps listening, silently
  await page.getByRole("button", { name: /Paprika/ }).click()
  page.once("dialog", (d) => void d.accept())
  await page.getByRole("button", { name: "Delete" }).click()
  await phone.evaluate(() => { document.getElementById("live")!.textContent = "" })
  await expect.poll(async () => { await sync(phone); return phone.locator("#product-count").textContent() }).toBe("1 product")
  await expect(phone.getByRole("button", { name: "Pause" })).toHaveAttribute("aria-pressed", "true")
  await expect(phone.locator("#live")).toHaveText("Cornflakes. Breakfast cereal", { timeout: 40_000 })

  // Reopening the app keeps the pairing and the products
  await phone.reload()
  await expect(phone.locator("#product-count")).toHaveText("1 product")

  // Unpair: the phone forgets the list on its next fetch
  page.once("dialog", (d) => void d.accept())
  await page.getByRole("button", { name: "Unpair" }).click()
  await expect(page.locator("#sync-status")).toContainText("Not paired")
  expect(lists.size).toBe(0)
  await sync(phone)
  await expect(phone.locator("#product-count")).toHaveText("Not paired")
  await expect(phone.locator("#live")).toHaveText("This phone is no longer paired. Ask your helper to pair it again.")
})
