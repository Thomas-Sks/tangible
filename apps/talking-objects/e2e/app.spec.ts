import AxeBuilder from "@axe-core/playwright"
import { expect, test, type BrowserContext, type Page } from "@playwright/test"

const audit = async (page: Page, where: string) => {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()
  expect(r.violations.map((v) => `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(" ")}`)).toEqual([])
}

let n = 0 // shared by every fake backend, like the real one (ids never repeat)
/** Backend stand-in (the real one is tested live): voice not configured yet, shared lists with ETags. */
async function fakeBackend(context: BrowserContext) {
  const lists = new Map<string, { body: string; etag: string }>()
  await context.route("**/voice", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"voice-not-configured"}' }))
  await context.route("**/lists", async (r) => {
    const id = String(++n).padStart(32, "a")
    lists.set(id, { body: "", etag: "" })
    await r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id, key: id.replace(/a/g, "b") }) })
  })
  await context.route("**/lists/*", async (r) => {
    const id = r.request().url().split("/").pop()!, method = r.request().method(), cur = lists.get(id)
    if (method !== "GET" && r.request().headers()["x-list-key"] !== id.replace(/a/g, "b")) return r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"bad-session"}' })
    if (method === "PUT") {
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

test("each visitor of the public demo has its own desk, list and pairing", async ({ browser }) => {
  const a = await browser.newContext(), b = await browser.newContext()
  await fakeBackend(a); await fakeBackend(b)
  const desk = async (ctx: BrowserContext, name: string) => {
    const page = await ctx.newPage()
    await page.goto("/helper.html")
    await expect(page.locator("#product-list")).toContainText("No products yet")
    await page.getByRole("button", { name: "New product" }).click()
    await page.getByLabel("Name", { exact: true }).fill(name)
    await page.getByRole("button", { name: "Save and generate voice" }).click()
    await page.getByRole("button", { name: "Pair the phone" }).click()
    await expect(page.locator("#sync-status")).toContainText(/up to date/i)
    return page.evaluate(() => (window as unknown as { __pairUrl: string }).__pairUrl)
  }
  const urlA = await desk(a, "Ketchup")
  // A second visitor (another browser) starts empty: nothing from the first visitor
  const pageB = await b.newPage()
  await pageB.goto("/helper.html")
  await expect(pageB.locator("#product-list")).toContainText("No products yet")
  await expect(pageB.locator("#sync-status")).toHaveText("Not paired")
  await pageB.close()
  const urlB = await desk(b, "Mustard")
  expect(urlB).not.toBe(urlA)
  await a.close(); await b.close()
})

test("helper pairs the phone once; products then reach it silently; the user picks one up and hears it", async ({ page, context }) => {
  const lists = await fakeBackend(context)

  // Helper desk
  await page.goto("/helper.html")
  await audit(page, "helper empty")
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
  await expect(page.locator(".tile").first()).toContainText("Device voice")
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
  await expect(page.locator("#sync-status")).toContainText(/up to date/i)
  await expect(phone.locator("#list-items")).toContainText("Paprika")
  await expect(phone.locator("#live")).toHaveText("Paired with your helper. Press Start listening, then pick up a product.")

  // The sound check speaks the first product, so a user can confirm the phone is not silent before starting.
  await phone.getByText("Products and settings").click()
  await phone.getByRole("button", { name: "Test the sound" }).click()
  await expect(phone.locator("#live")).toHaveText("Cornflakes. Breakfast cereal")
  await phone.getByText("Products and settings").click()
  // The app's own sentences use the ElevenLabs clips shipped with it, not the device voice.
  const ready = phone.waitForRequest(/voice\/ready-pick-up-a-product\.mp3$/)
  await phone.getByRole("button", { name: "Start listening" }).click()
  await ready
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
  await page.getByRole("button", { name: "Show the code" }).click()
  page.once("dialog", (d) => void d.accept())
  await page.getByRole("button", { name: "Unpair this phone" }).click()
  await expect(page.locator("#sync-status")).toContainText("Not paired")
  expect(lists.size).toBe(0)
  await sync(phone)
  await expect(phone.locator("#product-count")).toHaveText("Not paired")
  await expect(phone.locator("#live")).toHaveText("This phone is no longer paired. Ask your helper to pair it again.")
})
