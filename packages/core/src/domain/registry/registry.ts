import { z } from "zod"
import * as quat from "../math/quat.js"
import type { Pose, Vec3 } from "../math/types.js"

/** Number of ids per ArUco dictionary (OpenCV predefined dictionaries). */
export const DICTIONARY_SIZES: Readonly<Record<string, number>> = {
  DICT_4X4_50: 50, DICT_4X4_100: 100, DICT_4X4_250: 250, DICT_4X4_1000: 1000,
  DICT_5X5_50: 50, DICT_5X5_100: 100, DICT_5X5_250: 250, DICT_5X5_1000: 1000,
  DICT_6X6_50: 50, DICT_6X6_100: 100, DICT_6X6_250: 250, DICT_6X6_1000: 1000,
  DICT_7X7_50: 50, DICT_7X7_100: 100, DICT_7X7_250: 250, DICT_7X7_1000: 1000,
  DICT_ARUCO_ORIGINAL: 1024,
}
export const DEFAULT_DICTIONARY = "DICT_4X4_50"

const num = z.number().finite()
const vec3 = z.tuple([num, num, num])
const quatT = z.tuple([num, num, num, num])
const poseSchema = z.strictObject({
  position: vec3.default([0, 0, 0]),
  rotation: quatT.default([0, 0, 0, 1]),
})
const markerSchema = z.strictObject({
  id: z.number().int().nonnegative(),
  size: num.positive(),
  pose: poseSchema.optional(),
  face: z.string().min(1).optional(),
})
const objectSchema = z.strictObject({
  id: z.string().min(1),
  markers: z.array(markerSchema).min(1),
  restHeight: num.optional(),
  data: z.unknown().optional(),
})
const surfaceSchema = z.strictObject({
  id: z.string().min(1),
  pose: poseSchema.optional(),
  size: z.tuple([num.positive(), num.positive()]).optional(),
  contactDistance: num.positive().optional(),
})
const zoneSchema = z.discriminatedUnion("shape", [
  z.strictObject({ id: z.string().min(1), shape: z.literal("box"), center: vec3, halfExtents: z.tuple([num.positive(), num.positive(), num.positive()]) }),
  z.strictObject({ id: z.string().min(1), shape: z.literal("sphere"), center: vec3, radius: num.positive() }),
])
const referenceSchema = z.strictObject({
  id: z.string().min(1),
  markers: z.array(markerSchema).min(1),
  surfaces: z.array(surfaceSchema).default([]),
  zones: z.array(zoneSchema).default([]),
})
export const registrySchema = z.strictObject({
  version: z.literal(1),
  dictionary: z.string().default(DEFAULT_DICTIONARY),
  objects: z.array(objectSchema).default([]),
  references: z.array(referenceSchema).default([]),
})

export interface MarkerRef {
  readonly id: number
  readonly kind: "object" | "reference"
  readonly owner: string
  readonly size: number
  /** Pose of the marker frame expressed in the owner frame. */
  readonly pose: Pose
  readonly face: string
}
export interface Surface { readonly id: string; readonly pose: Pose; readonly size?: readonly [number, number]; readonly contactDistance: number }
export type Zone =
  | { readonly id: string; readonly shape: "box"; readonly center: Vec3; readonly halfExtents: Vec3 }
  | { readonly id: string; readonly shape: "sphere"; readonly center: Vec3; readonly radius: number }
export interface ObjectDef { readonly id: string; readonly markers: readonly MarkerRef[]; readonly restHeight: number; readonly data: unknown }
export interface ReferenceDef { readonly id: string; readonly markers: readonly MarkerRef[]; readonly surfaces: readonly Surface[]; readonly zones: readonly Zone[] }
export interface Registry {
  readonly dictionary: string
  readonly dictionarySize: number
  readonly objects: ReadonlyMap<string, ObjectDef>
  readonly references: ReadonlyMap<string, ReferenceDef>
  readonly markers: ReadonlyMap<number, MarkerRef>
}

/** Error shaped for an agent: where, what was expected, what was found, and how to fix it. */
export interface RegistryError {
  readonly path: string
  readonly expected: string
  readonly received: string
  readonly hint: string
}
export type RegistryResult = { readonly ok: true; readonly registry: Registry } | { readonly ok: false; readonly errors: readonly RegistryError[] }

export interface RegistryOptions {
  /** Schema for each object's `data`, supplied by the application. */
  readonly dataSchema?: z.ZodType
}

const show = (v: unknown): string => {
  if (v === undefined) return "undefined (missing)"
  const s = JSON.stringify(v)
  return s === undefined ? String(v) : s.length > 80 ? `${s.slice(0, 77)}...` : s
}
const at = (root: unknown, path: readonly PropertyKey[]): unknown => {
  let cur: unknown = root
  for (const key of path) {
    if (cur === null || typeof cur !== "object") return undefined
    cur = (cur as Record<PropertyKey, unknown>)[key]
  }
  return cur
}
const pathStr = (p: readonly PropertyKey[]) => p.map(String).join(".") || "(root)"

function mapIssue(raw: unknown, issue: z.core.$ZodIssue, prefix: readonly PropertyKey[] = []): RegistryError {
  const full = [...prefix, ...issue.path]
  const received = show(at(raw, full))
  const i = issue as unknown as Record<string, unknown>
  switch (issue.code) {
    case "unrecognized_keys":
      return { path: pathStr(full), expected: "only known keys", received: (i.keys as string[]).join(", "),
        hint: `Remove or rename the unknown key(s): ${(i.keys as string[]).join(", ")}. Check spelling against the registry schema.` }
    case "invalid_type":
      return { path: pathStr(full), expected: String(i.expected), received,
        hint: received.startsWith("undefined") ? `Add the required field "${String(full[full.length - 1])}".` : `Change the value to type ${String(i.expected)}.` }
    case "invalid_value":
      return { path: pathStr(full), expected: ((i.values as unknown[]) ?? []).map(String).join(" | "), received, hint: "Use one of the allowed values." }
    default:
      return { path: pathStr(full), expected: issue.message, received, hint: issue.message }
  }
}

const normPose = (p: { position: readonly [number, number, number]; rotation: readonly [number, number, number, number] } | undefined): Pose =>
  p ? { position: p.position, rotation: quat.normalize(p.rotation) } : { position: [0, 0, 0], rotation: quat.identity }

/** Validate and resolve a registry. Never throws on bad input. */
export function createRegistry(input: unknown, options: RegistryOptions = {}): RegistryResult {
  const parsed = registrySchema.safeParse(input)
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => mapIssue(input, i)) }
  const reg = parsed.data
  const errors: RegistryError[] = []
  const size = DICTIONARY_SIZES[reg.dictionary]
  if (size === undefined) {
    errors.push({ path: "dictionary", expected: Object.keys(DICTIONARY_SIZES).join(" | "), received: show(reg.dictionary), hint: "Use a predefined OpenCV ArUco dictionary name, for example DICT_4X4_50." })
  }
  const dictSize = size ?? 0

  const seenMarkers = new Map<number, string>()
  const markers = new Map<number, MarkerRef>()
  const checkMarkers = (list: typeof reg.objects[number]["markers"], base: string, kind: "object" | "reference", owner: string): MarkerRef[] =>
    list.map((m, mi) => {
      const path = `${base}.markers.${mi}`
      if (size !== undefined && m.id >= dictSize) {
        errors.push({ path: `${path}.id`, expected: `integer in [0, ${dictSize - 1}] for ${reg.dictionary}`, received: String(m.id), hint: `Pick a marker id below ${dictSize} or choose a larger dictionary.` })
      }
      const prev = seenMarkers.get(m.id)
      if (prev !== undefined) {
        errors.push({ path: `${path}.id`, expected: "a marker id used once in the whole registry", received: `${m.id} (already used by ${prev})`, hint: `Assign a different id to ${path} or remove the duplicate.` })
      }
      seenMarkers.set(m.id, path)
      const ref: MarkerRef = { id: m.id, kind, owner, size: m.size, pose: normPose(m.pose), face: m.face ?? String(m.id) }
      markers.set(m.id, ref)
      return ref
    })

  const objects = new Map<string, ObjectDef>()
  reg.objects.forEach((o, oi) => {
    const base = `objects.${oi}`
    if (objects.has(o.id) || reg.references.some((r) => r.id === o.id)) {
      errors.push({ path: `${base}.id`, expected: "unique object/reference id", received: show(o.id), hint: "Rename one of the entries." })
    }
    if (options.dataSchema) {
      const d = options.dataSchema.safeParse(o.data)
      if (!d.success) for (const issue of d.error.issues) errors.push(mapIssue(input, issue as z.core.$ZodIssue, [...["objects", oi, "data"]]))
    }
    objects.set(o.id, { id: o.id, markers: checkMarkers(o.markers, base, "object", o.id), restHeight: o.restHeight ?? 0, data: o.data })
  })

  const references = new Map<string, ReferenceDef>()
  reg.references.forEach((r, ri) => {
    const base = `references.${ri}`
    if (references.has(r.id)) errors.push({ path: `${base}.id`, expected: "unique reference id", received: show(r.id), hint: "Rename one of the entries." })
    const dup = (ids: string[], label: string) => ids.forEach((id, i) => {
      if (ids.indexOf(id) !== i) errors.push({ path: `${base}.${label}.${i}.id`, expected: `unique ${label} id in the reference`, received: show(id), hint: "Rename one of the entries." })
    })
    dup(r.surfaces.map((s) => s.id), "surfaces")
    dup(r.zones.map((z) => z.id), "zones")
    references.set(r.id, {
      id: r.id,
      markers: checkMarkers(r.markers, base, "reference", r.id),
      surfaces: r.surfaces.map((s) => ({ id: s.id, pose: normPose(s.pose), ...(s.size ? { size: s.size } : {}), contactDistance: s.contactDistance ?? 0.02 })),
      zones: r.zones,
    })
  })

  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, registry: { dictionary: reg.dictionary, dictionarySize: dictSize, objects, references, markers } }
}

/** Convenience for trusted inputs (tests, scripts). Throws a readable message. */
export function loadRegistry(input: unknown, options?: RegistryOptions): Registry {
  const r = createRegistry(input, options)
  if (!r.ok) throw new Error(`Invalid registry:\n${r.errors.map((e) => `- ${e.path}: expected ${e.expected}, received ${e.received}. ${e.hint}`).join("\n")}`)
  return r.registry
}
