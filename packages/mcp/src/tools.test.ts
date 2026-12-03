import { mkdtempSync, readFileSync, rmSync, existsSync, cpSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { generateMarkerSheet, listEvents, registerObject, runReplay, scaffoldApp, synthesizeFixture, validateRegistry, Workspace } from "./tools.js"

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

  it("registers objects with free ids, a cube with six faces, and validates", () => {
    expect(registerObject(ws, { registryPath: "registries/reg.json", id: "ref", kind: "reference", markerSize: 0.08 })).toMatchObject({ ok: true, markerIds: [0] })
    expect(registerObject(ws, { registryPath: "registries/reg.json", id: "box", markerSize: 0.05, faces: ["+x", "-x", "+y", "-y", "+z", "-z"], cubeSize: 0.06 })).toMatchObject({ ok: true, markerIds: [1, 2, 3, 4, 5, 6] })
    expect(() => registerObject(ws, { registryPath: "registries/reg.json", id: "box", markerSize: 0.05 })).toThrow(/already exists/)
    expect(validateRegistry(ws, { registryPath: "registries/reg.json" })).toMatchObject({ ok: true })
  })

  it("reports registry errors in agent-readable form", () => {
    const r = validateRegistry(ws, { registry: { version: 1, objects: [{ id: "x", markers: [{ id: 3, size: -1 }] }] } })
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
