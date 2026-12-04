import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs"
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { pathToFileURL } from "node:url"
import type { z } from "zod"
import {
  ABSOLUTE_EVENTS, createRegistry, DICTIONARY_SIZES, defaultThresholds, EVENT_CATALOG, EVENT_NAMES, presets, REFERENCE_EVENTS,
  type EventName, type Registry, type RegistryError, type TangibleEvent,
} from "@tangible/core"
import { checkAll, parseJsonl, runFixture, sceneFromJson, synthesize, toJsonl, type Expectation } from "@tangible/core/testing"
import { markerSheet } from "@tangible/devtools/sheet"
import { explain } from "./explain.js"

/** Where tools may write. Everything else (sources, package.json, .git, config) is read-only for agents. */
export const WRITABLE = ["apps/", "fixtures/", "print/", "registries/", ".kiro/specs/"] as const
const PROTECTED_NAMES = new Set(["package.json", "tsconfig.json", "pnpm-lock.yaml", "vite.config.ts", ".npmrc"])

const GHOST = [/^fixtures\/scenes\/ghost-/i, /^fixtures\/data\/ghost-/i, /^fixtures\/harness\.ts$/i, /^fixtures\/ghost\.test\.ts$/i]

export interface WriteOptions {
  /** Allow creating a protected project file (package.json...) that does not exist yet. */
  create?: boolean | undefined
  /** Replace an existing file. Never applies to ghost fixtures. */
  overwrite?: boolean | undefined
  /** Edit an existing file in place (registry tools). */
  edit?: boolean | undefined
  /** Allowed file extensions, lower case with the dot. */
  exts?: readonly string[] | undefined
}

/** Resolve symlinks of the deepest existing ancestor, so a link inside the workspace cannot point a write outside it. */
function realish(abs: string): string {
  let cur = abs
  const rest: string[] = []
  while (!existsSync(cur)) {
    const up = dirname(cur)
    if (up === cur) break
    rest.unshift(basename(cur)); cur = up
  }
  return join(realpathSync(cur), ...rest)
}

/** All file arguments are resolved inside the workspace root (symlinks included); anything outside is refused. Writes are limited further. */
export class Workspace {
  readonly root: string
  constructor(root: string) { this.root = resolve(root) }
  path(p: string): string {
    const abs = resolve(this.root, p)
    const rel = relative(this.root, abs)
    if (rel.startsWith("..") || isAbsolute(rel)) throw new Error(`Path ${p} is outside the workspace ${this.root}`)
    const real = relative(realpathSync(this.root), realish(abs))
    if (real.startsWith("..") || isAbsolute(real)) throw new Error(`Path ${p} is outside the workspace ${this.root} (symbolic link)`)
    return abs
  }
  read(p: string): string { return readFileSync(this.path(p), "utf8") }
  write(p: string, content: string | Uint8Array, opts: WriteOptions = {}): string {
    const abs = this.path(p)
    const rel = relative(this.root, abs).split(sep).join("/")
    if (GHOST.some((g) => g.test(rel))) throw new Error(`Refusing to write ${rel}: ghost use-case fixtures and their harness are read-only for tools`)
    if (!WRITABLE.some((w) => rel.startsWith(w))) throw new Error(`Refusing to write ${rel}: tools may only write under ${WRITABLE.join(", ")}`)
    if (rel.split("/").some((part) => part === ".git" || part === "node_modules")) throw new Error(`Refusing to write ${rel}`)
    if (opts.exts && !opts.exts.includes(extname(rel).toLowerCase())) throw new Error(`Refusing to write ${rel}: this tool only writes ${opts.exts.join(" or ")} files`)
    const base = rel.split("/").pop()!
    const exists = existsSync(abs)
    if (PROTECTED_NAMES.has(base) && (!opts.create || exists)) throw new Error(`Refusing to overwrite ${rel}: project files are not writable by tools`)
    if (exists && !opts.overwrite && !opts.edit) throw new Error(`${rel} already exists. Pass overwrite: true to replace it.`)
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, content)
    return relative(this.root, abs)
  }
}

const REGISTRY_FILE: WriteOptions = { edit: true, exts: [".json"] }

// ---- data schema -------------------------------------------------------------------------------------------------

export interface DataSchemaInput { registryPath?: string | undefined; dataSchemaPath?: string | undefined }

/**
 * The app's `data` schema: the module at dataSchemaPath (under apps/), or apps/<name>/src/data.ts when the registry
 * lives under apps/<name>/. The module exports `dataSchema` (zod) as scaffolded apps do; a default export also works.
 */
export async function loadDataSchema(ws: Workspace, i: DataSchemaInput): Promise<z.ZodType | undefined> {
  let rel = i.dataSchemaPath
  if (rel === undefined) {
    const app = /^apps\/([^/]+)\//.exec((i.registryPath ?? "").replace(/^\.\//, ""))
    if (!app || !existsSync(ws.path(`apps/${app[1]}/src/data.ts`))) return undefined
    rel = `apps/${app[1]}/src/data.ts`
  }
  const abs = ws.path(rel)
  if (!/^apps\/.+\.(ts|js|mjs)$/.test(relative(ws.root, abs).split(sep).join("/")) || !existsSync(abs)) {
    throw new Error(`dataSchemaPath must be an existing .ts/.js module under apps/ (for example apps/<name>/src/data.ts) exporting \`dataSchema\`: ${rel}`)
  }
  const mod = (await import(/* @vite-ignore */ `${pathToFileURL(abs).href}?v=${statSync(abs).mtimeMs}&lang.ts`)) as { dataSchema?: unknown; default?: unknown }
  const schema = mod.dataSchema ?? mod.default
  if (!schema || typeof (schema as z.ZodType).safeParse !== "function") throw new Error(`${rel} must export a zod schema named \`dataSchema\``)
  return schema as z.ZodType
}

type RegistryInput = { registryPath?: string | undefined; registry?: unknown }
function rawRegistry(ws: Workspace, i: RegistryInput): unknown {
  if (i.registry !== undefined) return i.registry
  if (!i.registryPath) throw new Error("Give registryPath or registry")
  return JSON.parse(ws.read(i.registryPath))
}

// ---- list_events -----------------------------------------------------------------------------------------------

export function listEvents() {
  return {
    events: EVENT_NAMES.map((name) => ({ name, ...EVENT_CATALOG[name] })),
    requirements: {
      none: "always possible",
      worldFrame: "a fixed camera, or a visible reference (a reference is also held for continuity.reappearMs with a fixed camera)",
      reference: "a reference visible, or held (fixed camera only) for continuity.reappearMs: a fixed camera that sees no reference cannot emit them",
      up: "a known up: a visible or held reference (its z axis) or a gravity sample",
    },
    absoluteEvents: ABSOLUTE_EVENTS,
    referenceEvents: REFERENCE_EVENTS,
    note: `Each event's \`requires\` says what the camera set-up must provide. ABSOLUTE_EVENTS (${ABSOLUTE_EVENTS.join(", ")}) need a world frame; REFERENCE_EVENTS (${REFERENCE_EVENTS.join(", ")}) also need a visible or held reference. uncertain/ambiguous replace an event the core is not sure of.`,
    defaultThresholds,
    presets,
  }
}

// ---- validate_registry -------------------------------------------------------------------------------------------

export async function validateRegistry(ws: Workspace, i: RegistryInput & DataSchemaInput): Promise<{ ok: true; summary: string } | { ok: false; errors: readonly RegistryError[] }> {
  let raw: unknown
  try { raw = rawRegistry(ws, i) } catch (e) {
    return { ok: false, errors: [{ path: "(file)", expected: "valid JSON", received: (e as Error).message, hint: "Fix the JSON syntax." }] }
  }
  const dataSchema = await loadDataSchema(ws, i)
  const r = createRegistry(raw, dataSchema ? { dataSchema } : {})
  if (!r.ok) return r
  return { ok: true, summary: summarize(r.registry) }
}

const summarize = (r: Registry) =>
  `${r.objects.size} objects, ${r.references.size} references, ${r.markers.size} markers, ids used: ${[...r.markers.keys()].sort((a, b) => a - b).join(",")} (${r.dictionary})`

// ---- register_object ---------------------------------------------------------------------------------------------

export interface RegisterObjectInput {
  registryPath: string
  id: string
  kind?: "object" | "reference" | undefined
  /** Face names; one marker per face. "single" by default. Use the six names +x,-x,+y,-y,+z,-z for a cube. */
  faces?: string[] | undefined
  /** Physical side of a cube or box face, metres, when faces are cube names. */
  cubeSize?: number | undefined
  markerSize: number
  data?: unknown
  /** Zod schema of `data` (see loadDataSchema); the server loads it from the app. */
  dataSchema?: z.ZodType | undefined
}

const CUBE: Record<string, { position: (h: number) => [number, number, number]; rotation: [number, number, number, number] }> = {
  "+z": { position: (h) => [0, 0, h], rotation: [0, 0, 0, 1] },
  "-z": { position: (h) => [0, 0, -h], rotation: [1, 0, 0, 0] },
  "+x": { position: (h) => [h, 0, 0], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] },
  "-x": { position: (h) => [-h, 0, 0], rotation: [0, -Math.SQRT1_2, 0, Math.SQRT1_2] },
  "+y": { position: (h) => [0, h, 0], rotation: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2] },
  "-y": { position: (h) => [0, -h, 0], rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] },
}

/** Add an object (or reference) to a registry file, allocating free marker ids. Validates before writing. */
export function registerObject(ws: Workspace, i: RegisterObjectInput) {
  const path = i.registryPath
  ws.path(path)
  const raw = (existsSync(ws.path(path)) ? JSON.parse(ws.read(path)) : { version: 1, objects: [], references: [] }) as {
    dictionary?: string; objects?: Array<Record<string, unknown>>; references?: Array<Record<string, unknown>>
  }
  raw.objects ??= []; raw.references ??= []
  const all = [...raw.objects, ...raw.references]
  if (all.some((o) => o.id === i.id)) throw new Error(`An entry with id "${i.id}" already exists in ${path}`)
  const used = new Set(all.flatMap((o) => ((o.markers as Array<{ id: number }> | undefined) ?? []).map((m) => m.id)))
  const size = DICTIONARY_SIZES[raw.dictionary ?? "DICT_4X4_50"] ?? 50
  const faces = i.faces?.length ? i.faces : ["single"]
  const ids: number[] = []
  for (let id = 0; id < size && ids.length < faces.length; id++) if (!used.has(id)) ids.push(id)
  if (ids.length < faces.length) throw new Error(`Not enough free marker ids in ${raw.dictionary ?? "DICT_4X4_50"} (${size} ids). Use a larger dictionary.`)
  const markers = faces.map((face, k) => {
    const cube = CUBE[face]
    if (cube && i.cubeSize) return { id: ids[k]!, size: i.markerSize, face, pose: { position: cube.position(i.cubeSize / 2), rotation: cube.rotation } }
    return face === "single" ? { id: ids[k]!, size: i.markerSize } : { id: ids[k]!, size: i.markerSize, face }
  })
  const entry: Record<string, unknown> = { id: i.id, markers, ...(i.data !== undefined && i.kind !== "reference" ? { data: i.data } : {}) }
  if (i.kind === "reference") raw.references.push(entry)
  else raw.objects.push(entry)
  const check = createRegistry(raw, i.dataSchema ? { dataSchema: i.dataSchema } : {})
  if (!check.ok) return { ok: false as const, errors: check.errors }
  ws.write(path, `${JSON.stringify(raw, null, 2)}\n`, REGISTRY_FILE)
  return { ok: true as const, markerIds: ids, entry, next: `Print the markers: generate_marker_sheet { "registryPath": "${path}" }` }
}

// ---- add_zone / add_surface --------------------------------------------------------------------------------------

type Vec3Tuple = [number, number, number]
export interface AddZoneInput {
  registryPath: string
  /** Id of the reference (in the registry's `references`) that owns the zone. */
  reference: string
  id: string
  shape: "box" | "sphere"
  /** Metres, in the reference's frame: x along the marker's top edge, y up the marker, z out of the printed face. */
  center: Vec3Tuple
  halfExtents?: Vec3Tuple | undefined
  radius?: number | undefined
  /** Replace an existing zone with the same id (default: refuse). */
  replace?: boolean | undefined
  dataSchema?: z.ZodType | undefined
}
export interface AddSurfaceInput {
  registryPath: string
  reference: string
  id: string
  /** Width and height in metres, in the surface plane. Omit for an unbounded plane. */
  size?: [number, number] | undefined
  /** Metres from the plane within which an object counts as resting on it. */
  contactDistance?: number | undefined
  /** Surface pose in the reference frame; default is the marker plane itself. */
  pose?: { position: Vec3Tuple; rotation?: [number, number, number, number] | undefined } | undefined
  replace?: boolean | undefined
  dataSchema?: z.ZodType | undefined
}

/** Shared by add_zone and add_surface: edit one list of a reference, validate with the core schema, then write. */
function editReference(ws: Workspace, i: { registryPath: string; reference: string; id: string; replace?: boolean | undefined; dataSchema?: z.ZodType | undefined }, list: "zones" | "surfaces", entry: Record<string, unknown>) {
  if (!existsSync(ws.path(i.registryPath))) throw new Error(`Registry ${i.registryPath} does not exist. Create it with register_object first.`)
  const raw = JSON.parse(ws.read(i.registryPath)) as { references?: Array<Record<string, unknown>> }
  const refs = raw.references ?? []
  const ref = refs.find((r) => r.id === i.reference)
  if (!ref) throw new Error(`Unknown reference "${i.reference}" in ${i.registryPath}. References: ${refs.map((r) => String(r.id)).join(", ") || "(none)"}. Add one with register_object kind "reference".`)
  const items = ((ref[list] as Array<Record<string, unknown>> | undefined) ?? []).slice()
  const at = items.findIndex((x) => x.id === i.id)
  const kind = list === "zones" ? "zone" : "surface"
  if (at >= 0 && !i.replace) throw new Error(`Reference "${i.reference}" already has a ${kind} "${i.id}". Pass replace: true to overwrite it.`)
  if (at >= 0) items[at] = entry
  else items.push(entry)
  ref[list] = items
  const check = createRegistry(raw, i.dataSchema ? { dataSchema: i.dataSchema } : {})
  if (!check.ok) return { ok: false as const, errors: check.errors }
  ws.write(i.registryPath, `${JSON.stringify(raw, null, 2)}\n`, REGISTRY_FILE)
  return { ok: true as const, replaced: at >= 0, entry, summary: summarize(check.registry), [list]: items.map((x) => x.id as string) }
}

/** Add (or with `replace`, overwrite) a zone of a reference: a box or sphere in the reference's own frame. */
export function addZone(ws: Workspace, i: AddZoneInput) {
  const finite = (v: readonly number[] | undefined, n: number) => Array.isArray(v) && v.length === n && v.every((x) => Number.isFinite(x))
  if (!finite(i.center, 3)) throw new Error("center must be [x, y, z] in metres")
  let entry: Record<string, unknown>
  if (i.shape === "box") {
    if (i.radius !== undefined) throw new Error("A box takes halfExtents, not radius")
    if (!finite(i.halfExtents, 3) || i.halfExtents!.some((x) => x <= 0)) throw new Error("A box needs halfExtents [x, y, z], all positive metres")
    entry = { id: i.id, shape: "box", center: i.center, halfExtents: i.halfExtents }
  } else if (i.shape === "sphere") {
    if (i.halfExtents !== undefined) throw new Error("A sphere takes radius, not halfExtents")
    if (i.radius === undefined || !Number.isFinite(i.radius) || i.radius <= 0) throw new Error("A sphere needs a positive radius in metres")
    entry = { id: i.id, shape: "sphere", center: i.center, radius: i.radius }
  } else throw new Error('shape must be "box" or "sphere"')
  return editReference(ws, i, "zones", entry)
}

/** Add (or with `replace`, overwrite) a surface of a reference. */
export function addSurface(ws: Workspace, i: AddSurfaceInput) {
  const entry: Record<string, unknown> = { id: i.id, ...(i.pose ? { pose: i.pose } : {}), ...(i.size ? { size: i.size } : {}), ...(i.contactDistance !== undefined ? { contactDistance: i.contactDistance } : {}) }
  return editReference(ws, i, "surfaces", entry)
}

// ---- generate_marker_sheet ---------------------------------------------------------------------------------------

export interface SheetInput { outPath: string; registryPath?: string | undefined; ids?: number[] | undefined; sizeMm?: number | undefined; title?: string | undefined; overwrite?: boolean | undefined }

/** Write a printable PDF (and SVG preview of page 1). Sizes come from the registry when one is given. */
export function generateMarkerSheet(ws: Workspace, i: SheetInput) {
  let markers: { id: number; sizeMm: number; label?: string }[]
  let dictionary = "DICT_4X4_50"
  if (i.registryPath) {
    const r = createRegistry(JSON.parse(ws.read(i.registryPath)))
    if (!r.ok) return { ok: false as const, errors: r.errors }
    dictionary = r.registry.dictionary
    markers = [...r.registry.markers.values()].sort((a, b) => a.id - b.id).map((m) => ({
      id: m.id, sizeMm: Math.round(m.size * 10000) / 10, label: `${m.owner}${m.face !== String(m.id) ? ` / ${m.face}` : ""}`,
    }))
  } else {
    if (!i.ids?.length || !i.sizeMm) throw new Error("Give registryPath, or ids and sizeMm")
    markers = i.ids.map((id) => ({ id, sizeMm: i.sizeMm! }))
  }
  // markerSheet throws a readable error for dictionaries it cannot draw yet, instead of printing wrong markers.
  const sheet = markerSheet({ markers, dictionary, title: i.title ?? `Tangible markers (${dictionary}). Print at 100% scale, then measure one marker.` })
  const svgPath = i.outPath.replace(/\.pdf$/i, "") + ".page1.svg"
  // Check both targets before writing either, so a refusal leaves nothing half written.
  if (!i.overwrite && existsSync(ws.path(svgPath))) throw new Error(`${svgPath} already exists. Pass overwrite: true to replace it.`)
  const pdf = ws.write(i.outPath, sheet.pdf, { overwrite: i.overwrite, exts: [".pdf"] })
  const svg = ws.write(svgPath, sheet.svgPages[0]!, { overwrite: i.overwrite, exts: [".svg"] })
  return { ok: true as const, pdf, svgPreview: svg, pages: sheet.pages, markers: markers.length }
}

// ---- synthesize_fixture / run_replay ----------------------------------------------------------------------------

export function synthesizeFixture(ws: Workspace, i: { scene: unknown; registryPath?: string | undefined; registry?: unknown; outPath: string; overwrite?: boolean | undefined }) {
  const r = createRegistry(rawRegistry(ws, i))
  if (!r.ok) return { ok: false as const, errors: r.errors }
  const fixture = synthesize(sceneFromJson(i.scene), r.registry)
  const path = ws.write(i.outPath, toJsonl(fixture), { overwrite: i.overwrite, exts: [".jsonl"] })
  const seen = new Set(fixture.frames.flatMap((f) => f.markers.map((m) => m.id)))
  return { ok: true as const, path, frames: fixture.frames.length, markersSeen: [...seen].sort((a, b) => a - b) }
}

export interface ExpectationJson { name: EventName; object?: string | undefined; fromMs?: number | undefined; toMs?: number | undefined; minConfidence?: number | undefined; maxConfidence?: number | undefined }

const clean = (x: ExpectationJson): Expectation => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as unknown as Expectation

export function runReplay(ws: Workspace, i: { fixturePath: string; registryPath?: string | undefined; registry?: unknown; expect?: ExpectationJson[] | undefined; forbid?: ExpectationJson[] | undefined; thresholds?: unknown; flushMs?: number | undefined }) {
  const r = createRegistry(rawRegistry(ws, i))
  if (!r.ok) return { ok: false as const, errors: r.errors }
  const fixture = parseJsonl(ws.read(i.fixturePath))
  // Keep running the clock after the last frame (default 1 s) so end-of-session events (disappear, unfocus) are reported.
  const run = runFixture(fixture, r.registry, { flushMs: i.flushMs ?? 1000, ...(i.thresholds ? { thresholds: i.thresholds as never } : {}) })
  const problem = checkAll(run.events, (i.expect ?? []).map(clean), (i.forbid ?? []).map(clean))
  const brief = (e: TangibleEvent) => {
    const { name, t, confidence, ...rest } = e
    return { t, name, confidence, ...rest }
  }
  return {
    ok: true as const,
    passed: problem === null,
    ...(problem ? { problem } : {}),
    events: run.events.map(brief),
    final: run.final.objects.map((o) => ({ id: o.id, present: o.present, focused: o.focused, face: o.face, surfaces: o.surfaces, zones: o.zones })),
  }
}

// ---- explain_events ------------------------------------------------------------------------------------------------

export interface ExplainInput {
  fixturePath: string; registryPath?: string | undefined; registry?: unknown
  thresholds?: unknown; camera?: { mobility: "fixed" | "mobile"; reference: "none" | "marker" | "gravity" } | undefined
  object?: string | undefined; event?: string | undefined; flushMs?: number | undefined
}

/** Per object: when it was visible, which events fired with their confidence, and why an expected event did not fire. */
export function explainEvents(ws: Workspace, i: ExplainInput) {
  const r = createRegistry(rawRegistry(ws, i))
  if (!r.ok) return { ok: false as const, errors: r.errors }
  const fixture = parseJsonl(ws.read(i.fixturePath))
  return { ok: true as const, ...explain(fixture, r.registry, { thresholds: i.thresholds as never, camera: i.camera, object: i.object, event: i.event, flushMs: i.flushMs }) }
}

// ---- scaffold_app ------------------------------------------------------------------------------------------------

const SCAFFOLD_EXTS = [".json", ".ts", ".html"]

export interface ScaffoldInput { name: string; preset: keyof typeof presets; goal: string }

/** Create a new app as a composition root (registry + camera + handlers), with a replay test and a Kiro spec. */
export function scaffoldApp(ws: Workspace, i: ScaffoldInput) {
  if (!/^[a-z][a-z0-9-]*$/.test(i.name)) throw new Error("name must be kebab-case, for example shelf-inventory")
  if (!(i.preset in presets)) throw new Error(`preset must be one of ${Object.keys(presets).join(", ")}`)
  const dir = `apps/${i.name}`
  if (existsSync(ws.path(dir))) throw new Error(`${dir} already exists`)
  const files = templateFiles(i)
  const written = Object.entries(files).map(([p, c]) => ws.write(join(dir, p), c, { create: true, exts: SCAFFOLD_EXTS }))
  const tpl = ws.path(".kiro/templates/app-spec")
  if (existsSync(tpl)) {
    for (const f of readdirSync(tpl)) {
      const target = `.kiro/specs/${i.name}/${f}`
      if (existsSync(ws.path(target))) continue // never overwrite an existing spec
      written.push(ws.write(target, readFileSync(join(tpl, f), "utf8").replaceAll("<App name>", () => i.name).replace("One sentence: who, what problem.", () => i.goal), { exts: [".md"] }))
    }
  }
  return {
    ok: true as const, written,
    next: [
      "Run `pnpm install` at the repository root now: the new app is a workspace package and has no node_modules until you do (typecheck, tests and `pnpm dev` need it).",
      `Edit ${dir}/src/registry.json (or use register_object) and ${dir}/src/handlers.ts.`,
      `Describe a test scene in ${dir}/src/scene.json, then run: pnpm vitest run ${dir}`,
      "Do not change packages/core for this app. If you think you must, name a second use case that needs it.",
    ],
  }
}

function templateFiles(i: ScaffoldInput): Record<string, string> {
  const P = presets[i.preset]
  const reference = P.reference === "marker"
  const registry = {
    version: 1,
    objects: [{ id: "item-1", markers: [{ id: 1, size: 0.05 }], data: { label: "Item 1" } }, { id: "item-2", markers: [{ id: 2, size: 0.05 }], data: { label: "Item 2" } }],
    references: reference ? [{ id: "ref", markers: [{ id: 0, size: 0.08 }], surfaces: [{ id: "surface", size: [1, 1], contactDistance: 0.015 }] }] : [],
  }
  const eye = reference ? [0, 0, 0.5] : [0, -0.5, 0]
  const scene = {
    name: `${i.name}-basic`,
    description: "Starter scene: replace with the gestures this app must handle.",
    camera: P,
    durationMs: 4000,
    cameraPath: [{ t: 0, eye, target: [0, 0, 0], up: reference ? [0, 1, 0] : [0, 0, 1] }],
    things: {
      ...(reference ? { ref: { keyframes: [{ t: 0, position: [-0.2, 0.1, 0] }] } } : {}),
      "item-1": { keyframes: [{ t: 0, position: [0, 0, 0], ...(reference ? {} : { axis: [1, 0, 0], angleDeg: 90 }) }] },
      "item-2": { keyframes: [{ t: 0, position: [0.25, 0, 0], ...(reference ? {} : { axis: [1, 0, 0], angleDeg: 90 }) }, { t: 1500, position: [0.25, 0, 0], ...(reference ? {} : { axis: [1, 0, 0], angleDeg: 90 }) }, { t: 2500, position: [0.06, 0, 0], ...(reference ? {} : { axis: [1, 0, 0], angleDeg: 90 }) }] },
    },
  }
  return {
    "package.json": `${JSON.stringify({
      name: `@tangible-app/${i.name}`, version: "0.0.0", private: true, type: "module",
      scripts: { dev: "vite", build: "vite build", typecheck: "tsc --noEmit" },
      dependencies: { "@tangible/core": "workspace:*", "@tangible/devtools": "workspace:*", "@tangible/source-browser": "workspace:*", "@tangible/source-replay": "workspace:*", zod: "^4.0.0" },
      devDependencies: { vite: "^8.0.0" },
    }, null, 2)}\n`,
    "tsconfig.json": `{ "extends": "../../tsconfig.base.json", "compilerOptions": { "lib": ["ES2022", "DOM", "DOM.Iterable"], "types": ["vite/client"] }, "include": ["src"] }\n`,
    "vite.config.ts": `import { defineConfig } from "vite"
import { offlinePlugin } from "@tangible/source-browser/offline-plugin"

export default defineConfig({
  plugins: [offlinePlugin({ cacheName: "${i.name}", pages: ["index.html"] })],
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@techstark/opencv-js"] },
})
`,
    "index.html": `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${i.name}</title></head>\n<body>\n  <main>\n    <h1>${i.name}</h1>\n    <button id="start" type="button">Start</button>\n    <p id="out" role="status" aria-live="polite"></p>\n    <video id="video" playsinline muted hidden></video>\n  </main>\n  <script type="module" src="./src/main.ts"></script>\n</body>\n</html>\n`,
    "src/registry.json": `${JSON.stringify(registry, null, 2)}\n`,
    "src/scene.json": `${JSON.stringify(scene, null, 2)}\n`,
    "src/data.ts": `import { z } from "zod"\n\n/** Schema of the \`data\` field of each object in this app's registry. */\nexport const dataSchema = z.object({ label: z.string().min(1) })\nexport type ItemData = z.infer<typeof dataSchema>\n`,
    "src/handlers.ts": `import type { Tangible } from "@tangible/core"
import type { ItemData } from "./data.js"

/** Everything this app does with core events. Output is injected so tests can observe it without a browser. */
export interface Output {
  show(text: string): void
}

export function wireHandlers(t: Tangible, out: Output): void {
  const label = (id: string) => (t.registry.objects.get(id)?.data as ItemData | undefined)?.label ?? id
  t.on("appear", (e) => out.show(\`\${label(e.object)} appeared\`))
  t.on("near", (e) => out.show(\`\${label(e.a)} is near \${label(e.b)}\`))
  // Never guess: the core says when it is not sure; decide here what to tell the user.
  t.on("uncertain", (e) => out.show(\`Not sure about \${label(e.object)}\`))
}
`,
    "src/main.ts": `import { createTangible, preset } from "@tangible/core"
import type { Fixture } from "@tangible/core/testing"
import { debugPanel, sessionRecorder } from "@tangible/devtools/debug-hud"
import { browserCamera, systemClock } from "@tangible/source-browser"
import { dataSchema } from "./data.js"
import { wireHandlers } from "./handlers.js"
import registry from "./registry.json"

const out = document.getElementById("out")!
const cameraConfig = preset("${i.preset}")
document.getElementById("start")!.addEventListener("click", async () => {
  let stats = { fps: 0, detectMs: 0 }
  const camera = browserCamera({ video: document.getElementById("video") as HTMLVideoElement, onStats: (st) => { stats = st } })
  // R records a session (downloads a JSONL fixture to replay without a camera). T toggles the tracking panel.
  const header = (): Fixture["header"] => ({ type: "header", version: 1, name: \`${i.name}-\${new Date().toISOString().replace(/[:.]/g, "-")}\`, intrinsics: camera.intrinsics()!, camera: cameraConfig })
  const recorder = sessionRecorder(camera, header, { onChange: (on, n) => { out.textContent = on ? "Recording…" : \`Saved \${n} frames\` } })
  const t = await createTangible({ registry, registryOptions: { dataSchema }, camera: cameraConfig, source: recorder.input, clock: systemClock(), autoStart: false })
  debugPanel(t, { stats: () => stats })
  wireHandlers(t, { show: (text) => { out.textContent = text } })
  await t.start()
})
`,
    "src/testing.ts": `// Scene helpers: run a described scene through the real core and this app's handlers, with no camera and no browser.
import { createTangible, loadRegistry } from "@tangible/core"
import { sceneFromJson, synthesize, type Fixture } from "@tangible/core/testing"
import { replaySource, VirtualClock } from "@tangible/source-replay"
import { dataSchema } from "./data.js"
import { wireHandlers } from "./handlers.js"
import registryJson from "./registry.json"
import sceneJson from "./scene.json"

export interface Shown { readonly t: number; readonly text: string }

/** Replay a fixture (recorded or synthetic) through createTangible and the handlers; returns what the app showed, with time. */
export async function playFixture(fixture: Fixture): Promise<Shown[]> {
  const registry = loadRegistry(registryJson, { dataSchema })
  const clock = new VirtualClock()
  const t = await createTangible({ registry, camera: fixture.header.camera, source: replaySource(fixture, clock), clock, autoStart: false })
  const shown: Shown[] = []
  wireHandlers(t, { show: (text) => shown.push({ t: clock.now(), text }) })
  await t.start()
  return shown
}

/** Describe a scene as JSON (see scene.json), synthesize its detections and replay them. */
export function play(scene: unknown = sceneJson): Promise<Shown[]> {
  const registry = loadRegistry(registryJson, { dataSchema })
  return playFixture(synthesize(sceneFromJson(scene), registry))
}
`,
    "src/app.test.ts": `import { describe, expect, it } from "vitest"
import { play } from "./testing.js"

describe("${i.name} (replay, no camera)", () => {
  it("reacts to the starter scene", async () => {
    const texts = (await play()).map((s) => s.text)
    expect(texts).toContain("Item 1 appeared")
    expect(texts).toContain("Item 1 is near Item 2")
    expect(texts.filter((s) => s.startsWith("Not sure"))).toEqual([])
  })
})
`,
  }
}
