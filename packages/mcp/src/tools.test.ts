import { execFileSync } from "node:child_process"
import { mkdtempSync, mkdirSync, symlinkSync, readFileSync, writeFileSync, rmSync, existsSync, cpSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { addSurface, addZone, explainEvents, generateMarkerSheet, listEvents, registerObject, runReplay, loadDataSchema, scaffoldApp, synthesizeFixture, validateRegistry, Workspace } from "./tools.js"

const dir = mkdtempSync(join(tmpdir(), "tangible-mcp-"))
const ws = new Workspace(dir)
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe("MCP tools", () => {
  it("refuses paths outside the workspace", () => {
    expect(() => ws.path("../etc/passwd")).toThrow(/outside the workspace/)
  })

  it("never lets a tool overwrite project files, sources or git config", () => {
    expect(() => ws.write("package.json", "{}")).toThrow(/may only write under/)
    expect(() => ws.write(".git/config", "x")).toThrow(/may only write under/)
    expect(() => ws.write("packages/core/src/index.ts", "x")).toThrow(/may only write under/)
    expect(() => ws.write("apps/x/.git/config", "x")).toThrow(/Refusing/)
    ws.write("apps/existing/package.json", "{}", { create: true })
    expect(() => ws.write("apps/existing/package.json", "{}", { create: true })).toThrow(/Refusing to overwrite/)
    expect(() => registerObject(ws, { registryPath: "package.json", id: "x", markerSize: 0.05 })).toThrow()
    expect(() => generateMarkerSheet(ws, { outPath: "README.md", ids: [1], sizeMm: 40 })).toThrow(/may only write under/)
  })

  it("marker sheets refuse a dictionary they cannot draw instead of printing wrong markers", () => {
    ws.write("registries/five.json", JSON.stringify({ version: 1, dictionary: "DICT_5X5_50", objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }] }] }))
    expect(() => generateMarkerSheet(ws, { registryPath: "registries/five.json", outPath: "print/five.pdf" })).toThrow(/support DICT_4X4_50, DICT_4X4_100 and DICT_4X4_250 only/)
  })

  it("lists every event with its description", () => {
    const l = listEvents()
    expect(l.events.map((e) => e.name)).toContain("faceChanged")
    expect(l.events.every((e) => e.when.length > 10)).toBe(true)
  })

  it("list_events serves requires, ABSOLUTE_EVENTS and REFERENCE_EVENTS from the core catalog", () => {
    const l = listEvents()
    const requires = Object.fromEntries(l.events.map((e) => [e.name, e.requires]))
    expect(requires).toMatchObject({ moved: "worldFrame", placedOn: "reference", liftedFrom: "reference", enterZone: "reference", leaveZone: "reference", tilted: "up", upFaceChanged: "up", rotated: "none" })
    expect(l.absoluteEvents).toEqual(["moved", "placedOn", "liftedFrom", "enterZone", "leaveZone"])
    expect(l.referenceEvents).toEqual(["placedOn", "liftedFrom", "enterZone", "leaveZone"])
    expect(l.note).toContain("enterZone")
  })

  it("registers objects with free ids, a cube with six faces, and validates", async () => {
    expect(registerObject(ws, { registryPath: "registries/reg.json", id: "ref", kind: "reference", markerSize: 0.08 })).toMatchObject({ ok: true, markerIds: [0] })
    expect(registerObject(ws, { registryPath: "registries/reg.json", id: "box", markerSize: 0.05, faces: ["+x", "-x", "+y", "-y", "+z", "-z"], cubeSize: 0.06 })).toMatchObject({ ok: true, markerIds: [1, 2, 3, 4, 5, 6] })
    expect(() => registerObject(ws, { registryPath: "registries/reg.json", id: "box", markerSize: 0.05 })).toThrow(/already exists/)
    expect(await validateRegistry(ws, { registryPath: "registries/reg.json" })).toMatchObject({ ok: true })
  })

  it("reports registry errors in agent-readable form", async () => {
    const r = await validateRegistry(ws, { registry: { version: 1, objects: [{ id: "x", markers: [{ id: 3, size: -1 }] }] } })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toMatchObject({ path: "objects.0.markers.0.size" })
  })

  it("writes a marker sheet from a registry", () => {
    const r = generateMarkerSheet(ws, { registryPath: "registries/reg.json", outPath: "print/markers.pdf" })
    expect(r).toMatchObject({ ok: true, markers: 7 })
    expect(readFileSync(join(dir, "print/markers.pdf"), "utf8").startsWith("%PDF")).toBe(true)
  })

  it("synthesizes a fixture from a JSON scene and checks expectations by replay", () => {
    const scene = {
      name: "box-flip", camera: { mobility: "fixed", reference: "marker" }, durationMs: 4000,
      cameraPath: [{ t: 0, eye: [0, 0, 0.45], target: [0, 0, 0], up: [0, 1, 0] }],
      things: {
        ref: { keyframes: [{ t: 0, position: [-0.2, 0.1, 0] }] },
        box: { keyframes: [{ t: 0, position: [0, 0, 0.03] }, { t: 1500, position: [0, 0, 0.03] }, { t: 2100, position: [0, 0, 0.03], axis: [1, 0, 0], angleDeg: 90 }] },
      },
    }
    expect(synthesizeFixture(ws, { scene, registryPath: "registries/reg.json", outPath: "fixtures/fx/box.jsonl" })).toMatchObject({ ok: true })
    const ok = runReplay(ws, { fixturePath: "fixtures/fx/box.jsonl", registryPath: "registries/reg.json", expect: [{ name: "appear", object: "box" }, { name: "faceChanged", object: "box", fromMs: 1500 }], forbid: [{ name: "uncertain" }] })
    expect(ok).toMatchObject({ ok: true, passed: true })
    const ko = runReplay(ws, { fixturePath: "fixtures/fx/box.jsonl", registryPath: "registries/reg.json", expect: [{ name: "near" }] })
    expect(ko).toMatchObject({ ok: true, passed: false })
    // End-of-session events are kept: the box disappears when the session (and its markers) ends.
    const tail = runReplay(ws, { fixturePath: "fixtures/fx/box.jsonl", registryPath: "registries/reg.json", expect: [{ name: "disappear", object: "box", fromMs: 4000 }] })
    expect(tail).toMatchObject({ ok: true, passed: true })
    if (ko.ok && !ko.passed) expect(ko.problem).toMatch(/Missing expected event near/)
  })

  it("scaffolds an app with a spec from the template", () => {
    cpSync(resolve(import.meta.dirname, "../../../.kiro/templates"), join(dir, ".kiro/templates"), { recursive: true })
    const r = scaffoldApp(ws, { name: "demo-app", preset: "overhead", goal: "Show what is on the desk." })
    expect(r.ok).toBe(true)
    expect(existsSync(join(dir, "apps/demo-app/src/handlers.ts"))).toBe(true)
    expect(readFileSync(join(dir, ".kiro/specs/demo-app/requirements.md"), "utf8")).toContain("Show what is on the desk.")
    expect(() => scaffoldApp(ws, { name: "demo-app", preset: "overhead", goal: "x" })).toThrow(/already exists/)
    ws.write(".kiro/specs/kept/requirements.md", "existing spec")
    scaffoldApp(ws, { name: "kept", preset: "egocentric", goal: "Other goal." })
    expect(readFileSync(join(dir, ".kiro/specs/kept/requirements.md"), "utf8")).toBe("existing spec")
    expect(() => scaffoldApp(ws, { name: "Bad Name", preset: "overhead", goal: "x" })).toThrow(/kebab-case/)
  })
})

describe("scaffold_app output", () => {
  // Scaffold into the real workspace (so tsconfig.base and the workspace packages resolve), reusing an existing app's node_modules.
  const root = resolve(import.meta.dirname, "../../..")
  const name = `scaffold-check-${process.pid}`
  const real = new Workspace(root)
  afterAll(() => { rmSync(join(root, "apps", name), { recursive: true, force: true }); rmSync(join(root, ".kiro/specs", name), { recursive: true, force: true }) })

  for (const preset of ["overhead", "egocentric"] as const) {
    it(`a fresh ${preset} app has the shared kit wiring, typechecks and passes its replay test`, () => {
      const app = `${name}-${preset}`
      const scaffolded = scaffoldApp(real, { name: app, preset, goal: "Scaffold check." })
      // The symlink below stands in for `pnpm install`; the tool itself must tell the user to run it.
      expect(scaffolded.next[0]).toMatch(/pnpm install/)
      const appDir = join(root, "apps", app)
      const read = (p: string) => readFileSync(join(appDir, p), "utf8")
      expect(read("src/main.ts")).toMatch(/debugPanel[\s\S]*sessionRecorder|sessionRecorder[\s\S]*debugPanel/)
      expect(read("vite.config.ts")).toContain("offlinePlugin")
      expect(JSON.parse(read("package.json")).dependencies).toHaveProperty("@tangible/devtools")
      expect(read("src/app.test.ts")).toContain("./testing.js")
      symlinkSync(join(root, "apps/card-game/node_modules"), join(appDir, "node_modules"), "dir")
      execFileSync("npx", ["tsc", "--noEmit", "-p", appDir], { cwd: root, stdio: "pipe" })
      const out = execFileSync("npx", ["vitest", "run", `apps/${app}`], { cwd: root, stdio: "pipe", encoding: "utf8" })
      expect(out).toMatch(/1 passed/)
      rmSync(appDir, { recursive: true, force: true })
      rmSync(join(root, ".kiro/specs", app), { recursive: true, force: true })
    }, 120_000)
  }
})

describe("add_zone / add_surface", () => {
  const path = "registries/zones.json"
  it("adds zones and surfaces to a reference, validated by the core schema", async () => {
    registerObject(ws, { registryPath: path, id: "shelf", kind: "reference", markerSize: 0.08 })
    expect(addZone(ws, { registryPath: path, reference: "shelf", id: "slot", shape: "box", center: [0.1, 0, 0.03], halfExtents: [0.04, 0.04, 0.05] })).toMatchObject({ ok: true, replaced: false, zones: ["slot"] })
    expect(addZone(ws, { registryPath: path, reference: "shelf", id: "ball", shape: "sphere", center: [0, 0.1, 0], radius: 0.05 })).toMatchObject({ ok: true, zones: ["slot", "ball"] })
    expect(addSurface(ws, { registryPath: path, reference: "shelf", id: "top", size: [0.3, 0.2], contactDistance: 0.02 })).toMatchObject({ ok: true, surfaces: ["top"] })
    expect(await validateRegistry(ws, { registryPath: path })).toMatchObject({ ok: true })
    expect(JSON.parse(ws.read(path)).references[0].zones).toHaveLength(2)
  })
  it("refuses unknown references, duplicate ids and invalid shapes; replace overwrites", () => {
    expect(() => addZone(ws, { registryPath: path, reference: "nope", id: "z", shape: "sphere", center: [0, 0, 0], radius: 1 })).toThrow(/Unknown reference "nope".*shelf/)
    expect(() => addZone(ws, { registryPath: path, reference: "shelf", id: "slot", shape: "sphere", center: [0, 0, 0], radius: 1 })).toThrow(/already has a zone "slot".*replace: true/)
    expect(() => addZone(ws, { registryPath: path, reference: "shelf", id: "bad", shape: "box", center: [0, 0, 0] })).toThrow(/halfExtents/)
    expect(() => addZone(ws, { registryPath: path, reference: "shelf", id: "bad", shape: "box", center: [0, 0, 0], halfExtents: [1, 0, 1] })).toThrow(/positive/)
    expect(() => addZone(ws, { registryPath: path, reference: "shelf", id: "bad", shape: "sphere", center: [0, 0, 0], radius: -1 })).toThrow(/radius/)
    expect(() => addZone(ws, { registryPath: path, reference: "shelf", id: "bad", shape: "sphere", center: [0, 0] as never, radius: 1 })).toThrow(/center/)
    expect(() => addSurface(ws, { registryPath: path, reference: "shelf", id: "top" })).toThrow(/already has a surface/)
    expect(() => addZone(ws, { registryPath: "registries/missing.json", reference: "shelf", id: "z", shape: "sphere", center: [0, 0, 0], radius: 1 })).toThrow(/does not exist/)
    expect(addZone(ws, { registryPath: path, reference: "shelf", id: "slot", shape: "sphere", center: [0, 0, 0], radius: 0.2, replace: true })).toMatchObject({ ok: true, replaced: true })
    expect(JSON.parse(ws.read(path)).references[0].zones.find((z: { id: string }) => z.id === "slot")).toMatchObject({ shape: "sphere", radius: 0.2 })
    // An invalid surface is reported by the core schema and nothing is written.
    const before = ws.read(path)
    expect(addSurface(ws, { registryPath: path, reference: "shelf", id: "neg", size: [-1, 1] })).toMatchObject({ ok: false })
    expect(ws.read(path)).toBe(before)
  })
})

describe("explain_events", () => {
  // The reference is turned 90 degrees about z: its x axis points along world +y. The zone is 0.1 m along the reference x axis.
  const registry = {
    version: 1,
    objects: [{ id: "box", markers: [{ id: 1, size: 0.05 }] }],
    references: [{ id: "ref", markers: [{ id: 0, size: 0.08 }], zones: [{ id: "slot", shape: "box", center: [0.1, 0, 0.03], halfExtents: [0.04, 0.04, 0.05] }] }],
  }
  const scene = (name: string, box: Array<{ t: number; position: [number, number, number] }>, extra: Record<string, unknown> = {}) => ({
    name, camera: { mobility: "fixed", reference: "marker" }, durationMs: 4000,
    cameraPath: [{ t: 0, eye: [0, 0, 0.6], target: [0, 0, 0], up: [0, 1, 0] }],
    things: { ref: { keyframes: [{ t: 0, position: [-0.2, -0.1, 0], axis: [0, 0, 1], angleDeg: 90 }] }, box: { keyframes: box } },
    ...extra,
  })
  // World offsets from the reference origin: reference-local (x, y, z) = world (-y, x, z) because of the 90 degree turn.
  const outside: [number, number, number] = [-0.2, -0.2, 0.03] // reference-local (-0.1, 0, 0.03)
  const inZone: [number, number, number] = [-0.2, 0, 0.03] // reference-local (0.1, 0, 0.03)
  const worldSameNumbers: [number, number, number] = [-0.1, -0.1, 0.03] // ref + (0.1, 0, 0.03) in WORLD axes, not in the reference frame

  const centred: [number, number, number] = [0, 0, 0.03]
  const close = { cameraPath: [{ t: 0, eye: [0, 0, 0.4], target: [0, 0, 0], up: [0, 1, 0] }] }

  const make = (name: string, box: Array<{ t: number; position: [number, number, number] }>, extra: Record<string, unknown> = {}) => {
    synthesizeFixture(ws, { scene: scene(name, box, extra), registry, outPath: `fixtures/fx/${name}.jsonl` })
    return `fixtures/fx/${name}.jsonl`
  }

  it("zone coordinates are in the frame of the reference's own axes (x along the marker, z out of the face)", () => {
    const hit = explainEvents(ws, { fixturePath: make("zone-in", [{ t: 0, position: outside }, { t: 1000, position: outside }, { t: 1800, position: inZone }]), registry, event: "enterZone" })
    expect(hit.ok && hit.objects[0]!.events).toEqual([expect.objectContaining({ name: "enterZone", zone: "slot", reference: "ref", object: "box" })])
    expect(hit.ok && hit.objects[0]!.missing).toBeUndefined()
    // Same numbers applied to the world axes: no event, and the checklist says where the object really was.
    const miss = explainEvents(ws, { fixturePath: make("zone-world", [{ t: 0, position: outside }, { t: 1000, position: outside }, { t: 1800, position: worldSameNumbers }]), registry, event: "enterZone" })
    expect(miss.ok && miss.objects[0]!.events).toEqual([])
    const zoneCheck = (miss.ok ? (miss.objects[0]!.missing as { checks: Array<{ check: string; status: string; detail: string }> }).checks : []).find((c) => c.check === "zone ref/slot")
    expect(zoneCheck).toMatchObject({ status: "fail" })
    expect(zoneCheck!.detail).toMatch(/inside the box in 0 of \d+ frames/)
  })

  it("lists visibility windows, events with confidence and the confidence over time", () => {
    const r = explainEvents(ws, { fixturePath: make("zone-timeline", [{ t: 0, position: outside }, { t: 1000, position: outside }, { t: 1800, position: inZone }]), registry, object: "box" })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const box = r.objects[0] as { visibleWindows: unknown[]; events: Array<{ name: string; t: number; confidence: number }>; confidence: { whileVisible: { min: number } | null; timeline: unknown[] }; timeline: Array<{ kind: string }> }
    expect(box.visibleWindows.length).toBeGreaterThan(0)
    expect(box.events.map((e) => e.name)).toEqual(expect.arrayContaining(["appear", "enterZone"]))
    expect(box.events.every((e) => e.confidence > 0 && e.confidence <= 1)).toBe(true)
    expect(box.confidence.whileVisible!.min).toBeGreaterThan(0)
    expect(box.confidence.timeline.length).toBeGreaterThan(0)
    expect(box.timeline.map((x) => x.kind)).toContain("event")
    expect(r.hint).toMatch(/Pass `event`/)
  })

  it("explains a missing focus with one check per threshold", () => {
    const fx = make("focus-small", [{ t: 0, position: centred }], close)
    const r = explainEvents(ws, { fixturePath: fx, registry, object: "box", event: "focus", thresholds: { focus: { minSize: 0.05 } } })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const checks = (r.objects[0] as { missing: { checks: Array<{ check: string; status: string; detail: string }> } }).missing.checks
    const by = Object.fromEntries(checks.map((c) => [c.check, c]))
    expect(by["visible"]!.status).toBe("pass")
    expect(by["apparent size"]).toMatchObject({ status: "fail" })
    expect(by["apparent size"]!.detail).toMatch(/focus\.minSize 0\.05/)
    expect(by["stable duration"]!.status).toBe("fail")
    expect(by["confidence"]!.status).toBe("pass")
    // With the default thresholds the same session does focus, so nothing is missing.
    const ok = explainEvents(ws, { fixturePath: fx, registry, object: "box", event: "focus" })
    expect(ok.ok && ok.objects[0]).not.toHaveProperty("missing")
  })

  it("blames the zone and the stable time when the object is centred far from the middle of the image", () => {
    const r = explainEvents(ws, { fixturePath: make("focus-zone", [{ t: 0, position: centred }], close), registry, object: "box", event: "focus", thresholds: { focus: { zone: { x: [0.9, 1], y: [0.9, 1] } } } })
    const checks = r.ok ? (r.objects[0] as { missing: { checks: Array<{ check: string; status: string }> } }).missing.checks : []
    expect(checks.find((c) => c.check === "centre of the image")?.status).toBe("fail")
    expect(checks.find((c) => c.check === "apparent size")?.status).toBe("pass")
  })

  it("says absolute events are off for a mobile camera without a reference (camera override)", () => {
    // No reference in this registry: with a mobile camera there is nothing to anchor absolute events to.
    const bare = { version: 1, objects: [{ id: "box", markers: [{ id: 1, size: 0.05 }] }] }
    synthesizeFixture(ws, { scene: { ...scene("moved-mobile", [{ t: 0, position: outside }, { t: 1500, position: outside }, { t: 2500, position: inZone }]), things: { box: { keyframes: [{ t: 0, position: [0, 0, 0] }, { t: 2500, position: [0.1, 0, 0] }] } } }, registry: bare, outPath: "fixtures/fx/moved-mobile.jsonl" })
    const r = explainEvents(ws, { fixturePath: "fixtures/fx/moved-mobile.jsonl", registry: bare, object: "box", event: "moved", camera: { mobility: "mobile", reference: "none" } })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const checks = (r.objects[0] as { missing: { checks: Array<{ check: string; status: string; detail: string }> } }).missing.checks
    expect(checks.find((c) => c.check === "absolute events enabled")).toMatchObject({ status: "fail" })
    expect(r.camera).toEqual({ mobility: "mobile", reference: "none" })
  })

  it("explains a reference event on a fixed camera that sees no reference: a fixed camera alone is not enough", () => {
    const bare = { version: 1, objects: [{ id: "box", markers: [{ id: 1, size: 0.05 }] }] }
    synthesizeFixture(ws, { scene: { ...scene("placed-bare", [{ t: 0, position: outside }]), things: { box: { keyframes: [{ t: 0, position: [0, 0, 0] }] } } }, registry: bare, outPath: "fixtures/fx/placed-bare.jsonl" })
    const r = explainEvents(ws, { fixturePath: "fixtures/fx/placed-bare.jsonl", registry: bare, object: "box", event: "placedOn", camera: { mobility: "fixed", reference: "marker" } })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const checks = (r.objects[0] as { missing: { checks: Array<{ check: string; status: string; detail: string }> } }).missing.checks
    const c = checks.find((x) => x.check === "reference visible or held")
    expect(c).toMatchObject({ status: "fail" })
    expect(c!.detail).toMatch(/requires: reference.*fixed camera alone is not enough/)
  })

  it("explains upFaceChanged with the trivial checks: faces and a known up", () => {
    const fx = make("upface", [{ t: 0, position: centred }], close)
    const r = explainEvents(ws, { fixturePath: fx, registry, object: "box", event: "upFaceChanged" })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const checks = (r.objects[0] as { missing: { checks: Array<{ check: string; status: string }> } }).missing.checks
    expect(checks.find((c) => c.check === "multi-face object")?.status).toBe("fail")
    expect(checks.find((c) => c.check === "up known")?.status).toBe("fail")
  })

  it("reports a reference that never shows up, and leaves unknowable things as not-derivable", () => {
    const fx = make("ref-hidden", [{ t: 0, position: outside }, { t: 1500, position: inZone }], { occlusions: [{ thing: "ref", fromMs: 0, toMs: 5000 }] })
    const zone = explainEvents(ws, { fixturePath: fx, registry, object: "box", event: "enterZone" })
    const zc = zone.ok ? (zone.objects[0] as { missing: { checks: Array<{ check: string; status: string }> } }).missing.checks : []
    expect(zc.find((c) => c.check === "reference ref visible")?.status).toBe("fail")
    const rot = explainEvents(ws, { fixturePath: fx, registry, object: "box", event: "tilted" })
    const rc = rot.ok ? (rot.objects[0] as { missing: { checks: Array<{ check: string; status: string }> } }).missing.checks : []
    expect(rc.find((c) => c.check === "inclination")?.status).toBe("not-derivable")
  })

  describe("reference usability per frame", () => {
    type Checks = Array<{ check: string; status: string; detail: string }>
    const checksOf = (r: ReturnType<typeof explainEvents>): Checks => (r.ok ? ((r.objects[0] as { missing?: { checks: Checks } }).missing?.checks ?? []) : [])
    // The box enters the zone at ~2.8 s and leaves at 3.9 s; the reference is hidden from 0.5 s to the end.
    const lateEntry = [{ t: 0, position: outside }, { t: 2500, position: outside }, { t: 2800, position: inZone }, { t: 3600, position: inZone }, { t: 3900, position: outside }]
    const hiddenRef = { occlusions: [{ thing: "ref", fromMs: 500, toMs: 5000 }] }

    it("fixed camera, hidden longer than the hold: blames the reference, counts held frames separately", () => {
      const r = explainEvents(ws, { fixturePath: make("hold-beyond", lateEntry, hiddenRef), registry, object: "box", event: "enterZone" })
      const checks = checksOf(r)
      const usable = checks.find((c) => c.check === "reference ref usable while object visible")
      expect(usable).toMatchObject({ status: "fail" })
      expect(usable!.detail).toMatch(/reference ref hidden while the object was visible \(\d+ ms; fixed camera holds a hidden reference for 2000 ms\)/)
      expect(checks.find((c) => c.check === "reference ref visible")!.detail).toMatch(/seen in \d+\/\d+ frames, held in [1-9]\d*/)
    })

    it("mobile camera: no hold, so a hidden reference blames the reference", () => {
      const early = [{ t: 0, position: outside }, { t: 800, position: outside }, { t: 1000, position: inZone }, { t: 2500, position: inZone }, { t: 2700, position: outside }]
      const r = explainEvents(ws, { fixturePath: make("hold-mobile", early, { occlusions: [{ thing: "ref", fromMs: 500, toMs: 3300 }] }), registry, object: "box", event: "enterZone", camera: { mobility: "mobile", reference: "marker" } })
      const usable = checksOf(r).find((c) => c.check === "reference ref usable while object visible")
      expect(usable).toMatchObject({ status: "fail" })
      expect(usable!.detail).toMatch(/mobile camera: no hold/)
    })

    it("fixed camera, hidden within the hold: enterZone fires and the tool does not blame the reference", () => {
      const inHold = [{ t: 0, position: outside }, { t: 800, position: outside }, { t: 1000, position: inZone }, { t: 3000, position: inZone }]
      const r = explainEvents(ws, { fixturePath: make("hold-within", inHold, { occlusions: [{ thing: "ref", fromMs: 600, toMs: 2400 }] }), registry, object: "box", event: "enterZone" })
      expect(r.ok && r.objects[0]!.events).toEqual([expect.objectContaining({ name: "enterZone", zone: "slot" })])
      expect(r.ok && r.objects[0]).not.toHaveProperty("missing")
    })
  })

  it("puts low confidence first when the object never appears, and mentions estimated intrinsics", () => {
    // Far camera: the marker is a few pixels wide, so confidence stays under confidence.min.
    const far = { cameraPath: [{ t: 0, eye: [0, 0, 3], target: [0, 0, 0], up: [0, 1, 0] }] }
    const fx = make("low-conf", [{ t: 0, position: centred }], far)
    const r = explainEvents(ws, { fixturePath: fx, registry, object: "box", event: "appear" })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const missing = (r.objects[0] as { missing: { summary: string; checks: Array<{ check: string; status: string; detail: string }> } }).missing
    const first = missing.checks.find((c) => c.status === "fail")!
    expect(first.check).toBe("confidence")
    expect(first.detail).toMatch(/^confidence too low: max [\d.]+ vs confidence.min 0\.4; the core emitted [1-9]\d* uncertain events \(t=/)
    expect(missing.summary).toMatch(/confidence too low: max/)
    const est = readFileSync(join(dir, fx), "utf8").replace('"source":"calibrated"', '"source":"estimated"')
    ws.write("fixtures/fx/low-conf-est.jsonl", est)
    const r2 = explainEvents(ws, { fixturePath: "fixtures/fx/low-conf-est.jsonl", registry, object: "box", event: "appear" })
    const c2 = r2.ok ? (r2.objects[0] as { missing: { checks: Array<{ check: string; detail: string }> } }).missing.checks : []
    expect(c2.find((c) => c.check === "intrinsics")!.detail).toMatch(/estimated.*capped at 0\.7/)
  })

  it("does not claim enterZone for an object that starts inside the zone", () => {
    const r = explainEvents(ws, { fixturePath: make("zone-start-in", [{ t: 0, position: inZone }]), registry, object: "box", event: "enterZone" })
    const checks = r.ok ? (r.objects[0] as { missing: { checks: Array<{ check: string; status: string; detail: string }> } }).missing.checks : []
    expect(checks.find((c) => c.check === "zone ref/slot initial state")?.detail).toMatch(/emits no enterZone/)
  })

  it("rejects unknown objects and events, and files outside the workspace", () => {
    const fx = make("errors", [{ t: 0, position: inZone }])
    expect(() => explainEvents(ws, { fixturePath: fx, registry, object: "nope" })).toThrow(/Unknown object "nope"/)
    expect(() => explainEvents(ws, { fixturePath: fx, registry, event: "teleported" })).toThrow(/Unknown event/)
    expect(() => explainEvents(ws, { fixturePath: "../secret.jsonl", registry })).toThrow(/outside the workspace/)
    expect(explainEvents(ws, { fixturePath: fx, registry: { version: 1, objects: [{ id: "x" }] } })).toMatchObject({ ok: false })
  })
})

describe("locked writes", () => {
  const root = mkdtempSync(join(tmpdir(), "tangible-lock-"))
  const outside = mkdtempSync(join(tmpdir(), "tangible-outside-"))
  const w = new Workspace(root)
  afterAll(() => { rmSync(root, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }) })
  const reg = { version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }], data: { label: "A" } }] }
  const scene = { name: "s", camera: { mobility: "fixed", reference: "none" }, durationMs: 500, cameraPath: [{ t: 0, eye: [0, -0.5, 0], target: [0, 0, 0], up: [0, 0, 1] }], things: { a: { keyframes: [{ t: 0, position: [0, 0, 0], axis: [1, 0, 0], angleDeg: 90 }] } } }

  it("a symlink inside the workspace cannot be used to write outside it", () => {
    mkdirSync(join(root, "apps"), { recursive: true })
    symlinkSync(outside, join(root, "apps/link"), "dir")
    expect(() => w.write("apps/link/x.json", "{}")).toThrow(/outside the workspace/)
    expect(() => w.write("apps/link/new/deeper/x.json", "{}")).toThrow(/outside the workspace/)
    expect(() => registerObject(w, { registryPath: "apps/link/r.json", id: "a", markerSize: 0.05 })).toThrow(/outside the workspace/)
    expect(existsSync(join(outside, "x.json"))).toBe(false)
    expect(existsSync(join(outside, "r.json"))).toBe(false)
    writeFileSync(join(outside, "secret.json"), "{}")
    expect(() => w.read("apps/link/secret.json")).toThrow(/outside the workspace/)
  })

  it("only allows the right extension per tool", () => {
    expect(() => registerObject(w, { registryPath: "apps/x/registry.ts", id: "a", markerSize: 0.05 })).toThrow(/\.json/)
    expect(() => generateMarkerSheet(w, { outPath: "print/x.json", ids: [1], sizeMm: 40 })).toThrow(/\.pdf/)
    expect(() => synthesizeFixture(w, { scene, registry: reg, outPath: "fixtures/x/new.ts" })).toThrow(/\.jsonl/)
  })

  it("refuses to overwrite existing outputs unless overwrite is true", () => {
    expect(synthesizeFixture(w, { scene, registry: reg, outPath: "fixtures/x/f.jsonl" })).toMatchObject({ ok: true })
    expect(() => synthesizeFixture(w, { scene, registry: reg, outPath: "fixtures/x/f.jsonl" })).toThrow(/already exists.*overwrite/)
    expect(synthesizeFixture(w, { scene, registry: reg, outPath: "fixtures/x/f.jsonl", overwrite: true })).toMatchObject({ ok: true })
    expect(generateMarkerSheet(w, { outPath: "print/s.pdf", ids: [1], sizeMm: 40 })).toMatchObject({ ok: true })
    expect(() => generateMarkerSheet(w, { outPath: "print/s.pdf", ids: [1], sizeMm: 40 })).toThrow(/already exists.*overwrite/)
    expect(generateMarkerSheet(w, { outPath: "print/s.pdf", ids: [1], sizeMm: 40, overwrite: true })).toMatchObject({ ok: true })
    // an existing svg preview also blocks the sheet
    w.write("print/t.page1.svg", "x")
    expect(() => generateMarkerSheet(w, { outPath: "print/t.pdf", ids: [1], sizeMm: 40 })).toThrow(/already exists/)
    expect(existsSync(join(root, "print/t.pdf"))).toBe(false)
    expect(() => w.write("print/s.pdf", "x")).toThrow(/already exists/)
  })

  it("registry tools still edit the existing registry file but refuse an existing entry", () => {
    registerObject(w, { registryPath: "registries/e.json", id: "one", markerSize: 0.05 })
    expect(registerObject(w, { registryPath: "registries/e.json", id: "two", markerSize: 0.05 })).toMatchObject({ ok: true })
    expect(() => registerObject(w, { registryPath: "registries/e.json", id: "two", markerSize: 0.05 })).toThrow(/already exists/)
  })

  it("ghost fixtures and the harness are read-only, even with overwrite", () => {
    for (const p of ["fixtures/scenes/ghost-chess.ts", "fixtures/data/ghost-chess.jsonl", "fixtures/data/ghost-new.jsonl", "fixtures/harness.ts", "fixtures/ghost.test.ts", "fixtures/scenes/ghost-x/y.json"]) {
      expect(() => w.write(p, "x", { overwrite: true }), p).toThrow(/ghost/i)
    }
    expect(() => synthesizeFixture(w, { scene, registry: reg, outPath: "fixtures/data/ghost-z.jsonl", overwrite: true })).toThrow(/ghost/i)
    expect(() => registerObject(w, { registryPath: "fixtures/scenes/ghost-z.json", id: "a", markerSize: 0.05 })).toThrow(/ghost/i)
  })
})

describe("user text in templates", () => {
  it("keeps $ patterns in the goal literally", () => {
    const w = new Workspace(mkdtempSync(join(tmpdir(), "tangible-dollar-")))
    cpSync(resolve(import.meta.dirname, "../../../.kiro/templates"), join(w.root, ".kiro/templates"), { recursive: true })
    const goal = "Costs $& and $1 $$ and $`"
    const r = scaffoldApp(w, { name: "dollar-app", preset: "overhead", goal })
    expect(readFileSync(join(w.root, ".kiro/specs/dollar-app/requirements.md"), "utf8")).toContain(goal)
    expect(r.next.join("\n")).toMatch(/pnpm install/)
    rmSync(w.root, { recursive: true, force: true })
  })
})

describe("data schema validation", () => {
  const w = new Workspace(mkdtempSync(join(tmpdir(), "tangible-data-")))
  afterAll(() => rmSync(w.root, { recursive: true, force: true }))
  const bad = { version: 1, objects: [{ id: "a", markers: [{ id: 1, size: 0.05 }], data: { label: "" } }, { id: "b", markers: [{ id: 2, size: 0.05 }], data: { label: "ok" } }] }
  it("reports per-object data errors with dataSchemaPath or by auto-detecting apps/<name>/src/data.ts", async () => {
    cpSync(resolve(import.meta.dirname, "../../../.kiro/templates"), join(w.root, ".kiro/templates"), { recursive: true })
    scaffoldApp(w, { name: "typed", preset: "overhead", goal: "g" })
    // the scaffolded data.ts extends tsconfig.base and imports zod: make both resolvable from the temp workspace
    writeFileSync(join(w.root, "tsconfig.base.json"), "{}")
    symlinkSync(resolve(import.meta.dirname, "../node_modules"), join(w.root, "node_modules"), "dir")
    w.write("apps/typed/src/bad.json", JSON.stringify(bad), { overwrite: true })
    expect(await validateRegistry(w, { registry: bad })).toMatchObject({ ok: true }) // no schema given
    const auto = await validateRegistry(w, { registryPath: "apps/typed/src/bad.json" })
    expect(auto.ok).toBe(false)
    if (!auto.ok) expect(auto.errors[0]).toMatchObject({ path: expect.stringContaining("objects.0.data") })
    const explicit = await validateRegistry(w, { registry: bad, dataSchemaPath: "apps/typed/src/data.ts" })
    expect(explicit.ok).toBe(false)
    expect(await validateRegistry(w, { registryPath: "apps/typed/src/registry.json" })).toMatchObject({ ok: true })
    await expect(validateRegistry(w, { registry: bad, dataSchemaPath: "package.json" })).rejects.toThrow(/dataSchemaPath/)
  })
  it("register_object checks data with the schema it is given", async () => {
    const dataSchema = (await loadDataSchema(w, { dataSchemaPath: "apps/typed/src/data.ts" }))!
    expect(() => registerObject(w, { registryPath: "apps/typed/src/registry.json", id: "c", markerSize: 0.05, data: { label: "" }, dataSchema })).not.toThrow()
    expect(registerObject(w, { registryPath: "apps/typed/src/registry.json", id: "c", markerSize: 0.05, data: { label: "" }, dataSchema })).toMatchObject({ ok: false })
  })
})
