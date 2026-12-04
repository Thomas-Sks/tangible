#!/usr/bin/env -S npx tsx
// MCP server exposing Tangible tooling to an agent (stdio). Root = TANGIBLE_ROOT or the current directory.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { EVENT_NAMES } from "@tangible/core"
import { addSurface, addZone, explainEvents, generateMarkerSheet, listEvents, loadDataSchema, registerObject, runReplay, scaffoldApp, synthesizeFixture, validateRegistry, Workspace } from "./tools.js"

const ws = new Workspace(process.env.TANGIBLE_ROOT ?? process.cwd())
const server = new McpServer({ name: "tangible", version: "0.1.0" })
const reply = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] })
const safe = <A>(fn: (a: A) => unknown) => async (a: A) => {
  try { return reply(await fn(a)) } catch (e) { return { ...reply({ ok: false, error: (e as Error).message }), isError: true } }
}
const dataSchemaPath = z.string().optional().describe("Module under apps/ exporting the zod `dataSchema` of the objects' `data`. Default: apps/<name>/src/data.ts when the registry is under apps/<name>/")
const overwrite = z.boolean().optional().describe("Replace an existing output file (default: refuse). Ghost fixtures can never be written.")
/** Registry-editing tools validate `data` against the app's schema when one is found. */
const withSchema = <A extends { registryPath: string; dataSchemaPath?: string | undefined }>(fn: (a: A & { dataSchema?: Awaited<ReturnType<typeof loadDataSchema>> }) => unknown) =>
  async (a: A) => fn({ ...a, dataSchema: await loadDataSchema(ws, a) })
const expectation = z.object({
  name: z.enum(EVENT_NAMES), object: z.string().optional(), fromMs: z.number().optional(), toMs: z.number().optional(),
  minConfidence: z.number().optional(), maxConfidence: z.number().optional(),
})

server.registerTool("list_events", {
  title: "List core events",
  description: "Every event the Tangible core can emit, its payload, when it fires, default thresholds and camera presets. Read this before writing handlers or expectations.",
  inputSchema: {},
}, safe(() => listEvents()))

server.registerTool("validate_registry", {
  title: "Validate a registry",
  description: "Validate a registry (objects, markers, references, surfaces, zones). Returns errors with path, expected, received and a hint.",
  inputSchema: { registryPath: z.string().optional().describe("Path relative to the workspace root"), registry: z.unknown().optional().describe("Inline registry JSON"), dataSchemaPath },
}, safe((a) => validateRegistry(ws, a)))

server.registerTool("register_object", {
  title: "Register an object",
  description: "Add an object or reference to a registry file and allocate free marker ids. For a cube use faces [+x,-x,+y,-y,+z,-z] and cubeSize.",
  inputSchema: {
    registryPath: z.string(), id: z.string(), kind: z.enum(["object", "reference"]).optional(),
    faces: z.array(z.string()).optional(), cubeSize: z.number().positive().optional(),
    markerSize: z.number().positive().describe("Printed marker side in metres, for example 0.05"), data: z.unknown().optional(), dataSchemaPath,
  },
}, safe(withSchema((a) => registerObject(ws, a))))

const vec3 = z.tuple([z.number(), z.number(), z.number()])

server.registerTool("add_zone", {
  title: "Add a zone to a reference",
  description: "Add a box or sphere zone to a reference of a registry file (enterZone/leaveZone). Metres, in the reference's frame: x along the marker's top edge, y up the marker, z out of the printed face. Refuses an existing zone id unless replace is true.",
  inputSchema: {
    registryPath: z.string(), reference: z.string().describe("Id of the reference that owns the zone"), id: z.string(), shape: z.enum(["box", "sphere"]),
    center: vec3, halfExtents: vec3.optional().describe("Box only"), radius: z.number().positive().optional().describe("Sphere only"), replace: z.boolean().optional(), dataSchemaPath,
  },
}, safe(withSchema((a) => addZone(ws, a))))

server.registerTool("add_surface", {
  title: "Add a surface to a reference",
  description: "Add a surface (placedOn/liftedFrom) to a reference of a registry file. Default pose is the marker plane. Refuses an existing surface id unless replace is true.",
  inputSchema: {
    registryPath: z.string(), reference: z.string(), id: z.string(), size: z.tuple([z.number().positive(), z.number().positive()]).optional(),
    contactDistance: z.number().positive().optional(), pose: z.object({ position: vec3, rotation: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional() }).optional(), replace: z.boolean().optional(), dataSchemaPath,
  },
}, safe(withSchema((a) => addSurface(ws, a))))

server.registerTool("generate_marker_sheet", {
  title: "Generate a printable marker sheet",
  description: "Write a PDF of ArUco markers (DICT_4X4_50) at exact physical size, from a registry or from ids and a size.",
  inputSchema: { outPath: z.string(), registryPath: z.string().optional(), ids: z.array(z.number().int()).optional(), sizeMm: z.number().positive().optional(), title: z.string().optional(), overwrite },
}, safe((a) => generateMarkerSheet(ws, a)))

server.registerTool("synthesize_fixture", {
  title: "Create a replay fixture from a described scene",
  description: "Turn a JSON scene (camera path, object keyframes, presence windows, occlusions) into a replay fixture, without any camera. Call list_events first.",
  inputSchema: { scene: z.unknown(), registryPath: z.string().optional(), registry: z.unknown().optional(), outPath: z.string().describe("A .jsonl file"), overwrite },
}, safe((a) => synthesizeFixture(ws, a)))

server.registerTool("run_replay", {
  title: "Replay a fixture and check expectations",
  description: "Replay a recorded or synthetic session deterministically and check that expected events happen in order and forbidden ones never do.",
  inputSchema: { fixturePath: z.string(), registryPath: z.string().optional(), registry: z.unknown().optional(), expect: z.array(expectation).optional(), forbid: z.array(expectation).optional(), thresholds: z.unknown().optional(), flushMs: z.number().min(0).max(10000).optional().describe("Clock run after the last frame, ms (default 1000)") },
}, safe((a) => runReplay(ws, a)))

server.registerTool("explain_events", {
  title: "Explain why events fired or did not",
  description: "Replay a fixture and explain, per object: when it was visible, each event with time and confidence, the confidence over time, and for an expected event that did not fire (give `event`) a pass/fail checklist computed from public data (size, centre, distance, stable time, confidence, reference visibility, zone containment). Says not-derivable instead of guessing.",
  inputSchema: {
    fixturePath: z.string(), registryPath: z.string().optional(), registry: z.unknown().optional(),
    thresholds: z.unknown().optional().describe("Same partial thresholds as run_replay"),
    camera: z.object({ mobility: z.enum(["fixed", "mobile"]), reference: z.enum(["none", "marker", "gravity"]) }).optional().describe("Override the fixture's camera configuration"),
    object: z.string().optional().describe("Only this object id"), event: z.enum(EVENT_NAMES).optional().describe("Only this event name; adds the reason checklist when it never fired"),
    flushMs: z.number().min(0).max(10000).optional(),
  },
}, safe((a) => explainEvents(ws, a)))

server.registerTool("scaffold_app", {
  title: "Scaffold a new Tangible app",
  description: "Create apps/<name> as a composition root (registry, camera preset, handlers, replay test) and .kiro/specs/<name> from the app spec template. The new app is a workspace package: run `pnpm install` afterwards.",
  inputSchema: { name: z.string(), preset: z.enum(["overhead", "front", "egocentric", "handheld"]), goal: z.string() },
}, safe((a) => scaffoldApp(ws, a)))

await server.connect(new StdioServerTransport())
