import {
  ABSOLUTE_EVENTS, apparentSize, EVENT_CATALOG, EVENT_NAMES, REFERENCE_EVENTS, mergeThresholds, quat, vec3,
  type CameraConfig, type DeepPartial, type EventName, type ObjectDef, type ObjectState, type PoseSnapshot, type ReferenceDef, type Registry, type TangibleEvent, type Thresholds, type Zone,
} from "@tangible/core"
import { objectsOfEvent, runFixture, type Fixture } from "@tangible/core/testing"

/**
 * Explains why events fired (or did not) for each object, using only public data: the fixture's detections,
 * the events and the pose snapshots that the public replay produces, and the registry. Anything that depends on
 * engine internals (pose filters, baselines, stability windows) is reported as "not-derivable", never guessed.
 */
export interface ExplainOptions {
  readonly thresholds?: DeepPartial<Thresholds> | undefined
  /** Replace the camera configuration of the fixture header (to ask "what if the camera were fixed with a reference?"). */
  readonly camera?: CameraConfig | undefined
  readonly object?: string | undefined
  readonly event?: string | undefined
  readonly flushMs?: number | undefined
}

export type CheckStatus = "pass" | "fail" | "info" | "not-derivable"
export interface Check { readonly check: string; readonly status: CheckStatus; readonly detail: string }

const r3 = (x: number) => Math.round(x * 1000) / 1000
const pct = (n: number, d: number) => `${n}/${d} frames`

interface FrameInfo { readonly t: number; readonly seen: boolean; readonly size: number; readonly centre: readonly [number, number] }

function longestRun(flags: readonly boolean[], times: readonly number[]): { frames: number; ms: number } {
  let best = { frames: 0, ms: 0 }, start = -1
  flags.forEach((f, i) => {
    if (f) {
      if (start < 0) start = i
      const run = { frames: i - start + 1, ms: times[i]! - times[start]! }
      if (run.ms > best.ms || (run.ms === best.ms && run.frames > best.frames)) best = run
    } else start = -1
  })
  return best
}

const inside = (p: readonly [number, number, number], z: Zone, margin: number): boolean => {
  const d = vec3.sub(p, z.center)
  if (z.shape === "sphere") return vec3.norm(d) <= z.radius + margin
  return Math.abs(d[0]) <= z.halfExtents[0] + margin && Math.abs(d[1]) <= z.halfExtents[1] + margin && Math.abs(d[2]) <= z.halfExtents[2] + margin
}

export function explain(fixtureIn: Fixture, registry: Registry, opts: ExplainOptions = {}) {
  if (opts.object !== undefined && !registry.objects.has(opts.object)) {
    throw new Error(`Unknown object "${opts.object}". Objects in the registry: ${[...registry.objects.keys()].join(", ") || "(none)"}`)
  }
  if (opts.event !== undefined && !(EVENT_NAMES as readonly string[]).includes(opts.event)) {
    throw new Error(`Unknown event "${opts.event}". Events: ${EVENT_NAMES.join(", ")}`)
  }
  const event = opts.event as EventName | undefined
  const fixture: Fixture = opts.camera ? { ...fixtureIn, header: { ...fixtureIn.header, camera: opts.camera } } : fixtureIn
  const th = mergeThresholds(opts.thresholds)
  const camera = fixture.header.camera
  const k = fixture.header.intrinsics
  const run = runFixture(fixture, registry, { flushMs: opts.flushMs ?? 1000, snapshots: true, ...(opts.thresholds ? { thresholds: opts.thresholds } : {}) })
  const times = fixture.frames.map((f) => f.t)
  const endT = (times.at(-1) ?? 0) + (opts.flushMs ?? 1000)
  const absoluteFrames = run.snapshots.filter((s) => s.absoluteEvents).length

  const stateAt = (snap: PoseSnapshot, id: string): ObjectState | undefined => snap.objects.find((o) => o.id === id)
  const ids = opts.object !== undefined ? [opts.object] : [...registry.objects.keys()]

  const objects = ids.map((id) => {
    const def = registry.objects.get(id)!
    const markerIds = new Set(def.markers.map((m) => m.id))
    // Detections of this object's markers, frame by frame. The largest marker decides focus, as in the core.
    const info: FrameInfo[] = fixture.frames.map((f) => {
      const mine = f.markers.filter((m) => markerIds.has(m.id))
      if (mine.length === 0) return { t: f.t, seen: false, size: 0, centre: [0, 0] as const }
      const best = mine.map((m) => ({ m, size: apparentSize(k, m.corners) })).reduce((a, b) => (b.size > a.size ? b : a))
      const c = best.m.corners
      return { t: f.t, seen: true, size: best.size, centre: [(c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4 / k.width, (c[0][1] + c[1][1] + c[2][1] + c[3][1]) / 4 / k.height] as const }
    })
    const states = run.snapshots.map((s) => stateAt(s, id))
    const seenCount = info.filter((x) => x.seen).length

    // Visibility windows: runs of consecutive frames with at least one marker.
    const windows: { fromMs: number; toMs: number; frames: number }[] = []
    info.forEach((x, i) => {
      if (!x.seen) return
      const last = windows.at(-1)
      if (last && info[i - 1]?.seen) { last.toMs = x.t; last.frames++ } else windows.push({ fromMs: x.t, toMs: x.t, frames: 1 })
    })

    // Snapshot confidence while visible, thinned to changes of 0.05 or more.
    const confidence: { t: number; confidence: number }[] = []
    const visibleConf: number[] = []
    states.forEach((s, i) => {
      if (!s?.visible) return
      visibleConf.push(s.confidence)
      const last = confidence.at(-1)
      if (!last || Math.abs(last.confidence - s.confidence) >= 0.05) confidence.push({ t: times[i]!, confidence: r3(s.confidence) })
    })

    const involves = (e: TangibleEvent) => objectsOfEvent(e).includes(id)
    const relevant = (e: TangibleEvent) =>
      involves(e) && (event === undefined || e.name === event || ((e.name === "uncertain" || e.name === "ambiguous") && e.about === event))
    const events = run.events.filter(relevant).map((e) => {
      const { name, t, confidence: c, ...rest } = e
      return { t, name, confidence: r3(c), ...rest }
    })

    const timeline = [
      ...windows.flatMap((w) => [{ t: w.fromMs, kind: "visible" as const, detail: `markers seen in ${w.frames} frames until ${w.toMs} ms` }, { t: w.toMs, kind: "hidden" as const, detail: "last frame with a marker of this object" }]),
      ...events.map((e) => ({ t: e.t, kind: "event" as const, detail: `${e.name} (confidence ${e.confidence})` })),
    ].sort((a, b) => a.t - b.t)

    const emitted = event === undefined ? null : run.events.filter((e) => e.name === event && involves(e))
    const result: Record<string, unknown> = {
      id,
      markers: [...markerIds],
      visibleFrames: seenCount,
      totalFrames: fixture.frames.length,
      visibleWindows: windows,
      confidence: {
        whileVisible: visibleConf.length ? { min: r3(Math.min(...visibleConf)), max: r3(Math.max(...visibleConf)), mean: r3(visibleConf.reduce((a, b) => a + b, 0) / visibleConf.length) } : null,
        minForEvents: th.confidence.min,
        timeline: confidence.slice(0, 200),
      },
      events,
      timeline,
    }
    if (event !== undefined && emitted!.length === 0) {
      const checks = checklist(event, { id, def, info, states, times, endT, th, camera, registry, run, absoluteFrames, fixture, seenCount })
      const firstFail = checks.find((x) => x.status === "fail")
      result.missing = { event, summary: firstFail ? `${firstFail.check}: ${firstFail.detail}` : null, checks }
    }
    return result
  })

  return {
    camera, absoluteEventsFrames: pct(absoluteFrames, fixture.frames.length),
    event: event ?? null,
    hint: event ? null : "Pass `event` to get a reason checklist when an expected event did not fire.",
    objects,
  }
}

interface Ctx {
  id: string
  def: ObjectDef
  info: readonly FrameInfo[]
  states: readonly (ObjectState | undefined)[]
  times: readonly number[]
  endT: number
  th: Thresholds
  camera: CameraConfig
  registry: Registry
  run: ReturnType<typeof runFixture>
  absoluteFrames: number
  fixture: Fixture
  seenCount: number
}

function checklist(event: EventName, c: Ctx): Check[] {
  const { th, info, states, times, run } = c
  const n = info.length
  const out: Check[] = []
  const add = (check: string, status: CheckStatus, detail: string) => out.push({ check, status, detail })

  // Confidence is checked first when it is the cause: a gated event looks like "nothing happened" otherwise.
  const vis = states.filter((s) => s?.visible)
  const gated = run.events.filter((e): e is Extract<TangibleEvent, { name: "uncertain" }> => e.name === "uncertain" && (e.about === event || e.about === "appear") && e.object === c.id)
  const gatedAmbiguous = run.events.filter((e) => e.name === "ambiguous" && e.about === event && objectsOfEvent(e).includes(c.id))
  const maxConf = Math.max(0, ...vis.map((s) => s!.confidence), ...gated.map((e) => e.confidence))
  const estimated = c.fixture.header.intrinsics.source === "estimated"
  const cap = th.confidence.estimatedIntrinsicsCap
  const lowConfidence = (vis.length > 0 || gated.length > 0) && maxConf < th.confidence.min && (gated.length > 0 || c.seenCount > 0)
  const capNote = estimated ? ` Intrinsics are estimated, so confidence is capped at ${cap} (thresholds.confidence.estimatedIntrinsicsCap); calibrate the camera or pass real intrinsics.` : ""
  if (lowConfidence) {
    add("confidence", "fail", `confidence too low: max ${r3(maxConf)} vs confidence.min ${th.confidence.min}; the core emitted ${gated.length} uncertain events${gated.length ? ` (t=${gated.slice(0, 5).map((e) => e.t).join(", ")} ms)` : ""}. Typical causes: marker too small or too oblique in the image.${capNote}`)
  }
  if (estimated) add("intrinsics", "info", `estimated intrinsics: confidence is capped at ${cap} (thresholds.confidence.estimatedIntrinsicsCap)`)

  // Common: was the object ever seen, and did it become present (appear: minFrames of the last ofLast frames)?
  add("visible", c.seenCount > 0 ? "pass" : "fail", c.seenCount > 0 ? `markers seen in ${pct(c.seenCount, n)}` : `no marker of ${c.id} (ids ${c.def.markers.map((m) => m.id).join(", ")}) appears in any frame`)
  let appears = false
  for (let i = 0; i < n && !appears; i++) {
    const from = Math.max(0, i - th.appear.ofLast + 1)
    appears = info.slice(from, i + 1).filter((x) => x.seen).length >= th.appear.minFrames
  }
  if (event !== "appear") add("present", appears ? "pass" : "fail", `appear needs ${th.appear.minFrames} detections in ${th.appear.ofLast} consecutive frames: ${appears ? "reached" : "never reached"}`)
  if (!lowConfidence) {
    add("confidence", vis.length === 0 ? "not-derivable" : maxConf >= th.confidence.min ? "pass" : "fail",
      vis.length === 0 ? "object never visible, so no confidence" : `highest snapshot confidence ${r3(maxConf)} vs confidence.min ${th.confidence.min}${gatedAmbiguous.length ? `; the core emitted ${gatedAmbiguous.length} ambiguous about ${event} at ${gatedAmbiguous.slice(0, 3).map((e) => e.t).join(", ")} ms` : ""}. Event confidence can differ from snapshot confidence (rotation events also use the pose ambiguity).${capNote}`)
  }

  const nearestRef = () => [...c.registry.references.values()]
  switch (event) {
    case "appear": break
    case "disappear": {
      let gap = 0, lastSeen: number | null = null
      info.forEach((x) => { if (!x.seen) return; if (lastSeen !== null) gap = Math.max(gap, x.t - lastSeen); lastSeen = x.t })
      const tail = lastSeen === null ? 0 : c.endT - lastSeen
      gap = Math.max(gap, tail)
      add("absent long enough", gap >= th.disappearMs ? "pass" : "fail", `longest absence ${gap} ms (including the replay tail up to ${c.endT} ms) vs disappearMs ${th.disappearMs}`)
      break
    }
    case "focus": {
      const f = th.focus
      const vis = states.map((s) => s?.cameraPose ?? null)
      const dist = vis.map((p) => (p ? vec3.norm(p.position) : null))
      const sizeOk = info.map((x) => x.seen && x.size >= f.minSize)
      const zoneOk = info.map((x) => x.seen && x.centre[0] >= f.zone.x[0] && x.centre[0] <= f.zone.x[1] && x.centre[1] >= f.zone.y[0] && x.centre[1] <= f.zone.y[1])
      const distOk = info.map((x, i) => x.seen && (f.maxDistance === undefined || (dist[i] !== null && dist[i]! <= f.maxDistance)))
      const all = info.map((_, i) => sizeOk[i]! && zoneOk[i]! && distOk[i]!)
      const maxSize = Math.max(0, ...info.map((x) => x.size))
      const count = (a: readonly boolean[]) => a.filter(Boolean).length
      add("apparent size", count(sizeOk) > 0 ? "pass" : "fail", `largest apparent size ${r3(maxSize * 1e4) / 1e4} of the image vs focus.minSize ${f.minSize}; ${pct(count(sizeOk), n)} large enough`)
      add("centre of the image", count(zoneOk) > 0 ? "pass" : "fail", `marker centre inside focus.zone x ${JSON.stringify(f.zone.x)} y ${JSON.stringify(f.zone.y)} in ${pct(count(zoneOk), n)}`)
      if (f.maxDistance !== undefined) {
        const d = dist.filter((x): x is number => x !== null)
        add("distance", count(distOk) > 0 ? "pass" : "fail", `object distance from the camera, min ${d.length ? r3(Math.min(...d)) : "n/a"} m (snapshot pose of the object origin) vs focus.maxDistance ${f.maxDistance} m; ${pct(count(distOk), n)} within reach`)
      } else add("distance", "info", "focus.maxDistance is not set, so distance is not a condition")
      const run1 = longestRun(all, times)
      add("stable duration", run1.ms >= f.stableMs ? "pass" : "fail", `all conditions held together for at most ${run1.ms} ms (${run1.frames} frames) vs focus.stableMs ${f.stableMs}`)
      break
    }
    case "unfocus": {
      const focused = run.events.some((e) => e.name === "focus" && objectsOfEvent(e).includes(c.id))
      add("was focused", focused ? "pass" : "fail", focused ? "focus was emitted" : "unfocus needs a focus first; ask with event=focus")
      add("focus lost long enough", "not-derivable", `needs the focus conditions to fail for focus.unfocusMs (${th.focus.unfocusMs} ms); ask with event=focus to see how long they held`)
      break
    }
    // moved, placedOn, liftedFrom, enterZone and leaveZone are ABSOLUTE_EVENTS; all but moved are REFERENCE_EVENTS
    // (EVENT_CATALOG[name].requires says which). Surface and zone checks below add the per-reference details.
    case "moved": case "liftedFrom": case "placedOn": {
      absoluteCheck(c, event, add)
      if (event === "moved") {
        const frame = states.find((s) => s?.pose)
        const frameId = run.snapshots[states.indexOf(frame)]?.frame
        const base = frame?.pose
        let max = 0
        states.forEach((s, i) => { if (s?.pose && base && run.snapshots[i]!.frame === frameId) max = Math.max(max, vec3.distance(s.pose.position, base.position)) })
        add("displacement", max > th.moved.distance ? "pass" : "fail", `largest distance from the first observed position ${r3(max)} m (frame ${frameId ?? "n/a"}) vs moved.distance ${th.moved.distance} m; the object must also be stable afterwards (not derivable: internal baseline)`)
      }
      if (event !== "moved") surfaceChecks(c, event, add, nearestRef())
      break
    }
    case "enterZone": case "leaveZone": absoluteCheck(c, event, add); zoneChecks(c, event, add); break
    case "near": case "apart": {
      const others = [...c.registry.objects.keys()].filter((o) => o !== c.id)
      if (others.length === 0) add("other object", "fail", "the registry has no other object")
      for (const o of others) {
        const dists: number[] = []
        run.snapshots.forEach((s) => {
          const a = stateAt2(s, c.id), b = stateAt2(s, o)
          if (a?.visible && b?.visible && a.cameraPose && b.cameraPose) dists.push(vec3.distance(a.cameraPose.position, b.cameraPose.position))
        })
        if (dists.length === 0) add(`with ${o}`, "fail", `${c.id} and ${o} are never visible in the same frame`)
        else {
          const min = Math.min(...dists)
          add(`with ${o}`, event === "near" ? (min < th.near.near ? "pass" : "fail") : (Math.max(...dists) > th.near.apart ? "pass" : "fail"),
            `visible together in ${pct(dists.length, n)}, distance min ${r3(min)} m max ${r3(Math.max(...dists))} m vs near.near ${th.near.near} m, near.apart ${th.near.apart} m (positions of the object origins in the camera frame)`)
        }
      }
      if (event === "apart") add("was near", run.events.some((e) => e.name === "near" && objectsOfEvent(e).includes(c.id)) ? "pass" : "fail", "apart needs a near pair first")
      break
    }
    case "faceChanged": {
      const faces = new Set(c.def.markers.map((m) => m.face))
      add("multi-face object", faces.size > 1 ? "pass" : "fail", faces.size > 1 ? `faces: ${[...faces].join(", ")}` : "the object has one face; give each marker a distinct `face` (one marker per face)")
      const seen = new Set(states.map((s) => s?.face).filter((f): f is string => !!f))
      add("faces seen", seen.size > 1 ? "pass" : "fail", `visible face over time: ${[...seen].join(", ") || "none"}; a change must last faceChanged.stableMs (${th.faceChanged.stableMs} ms) or follow a short disappearance (continuity.reappearMs ${th.continuity.reappearMs} ms)`)
      break
    }
    case "upFaceChanged": {
      // Trivial checks only: whether an up direction was ever known and the top face changed. Hysteresis and timing are internal.
      const faces = new Set(c.def.markers.map((m) => m.face))
      add("multi-face object", faces.size > 1 ? "pass" : "fail", faces.size > 1 ? `faces: ${[...faces].join(", ")}` : "the object has one face; give each marker a distinct `face` (one marker per face)")
      const tops = new Set(states.map((s) => s?.upFace).filter((f): f is string => !!f))
      add("up known", tops.size > 0 ? "pass" : "fail", tops.size > 0 ? `top face over time: ${[...tops].join(", ")}` : `ObjectState.upFace was null in every frame: up is unknown (a mobile camera needs a visible reference or gravity samples), the object was never visible, or it rested on an edge. ${EVENT_CATALOG.upFaceChanged.requires === "up" ? "upFaceChanged requires a known up." : ""}`)
      if (tops.size === 1) add("top face changes", "fail", `only one top face was seen (${[...tops][0]}); a change must hold for faceChanged.stableMs (${th.faceChanged.stableMs} ms) or follow a short disappearance (continuity.reappearMs ${th.continuity.reappearMs} ms)`)
      break
    }
    case "rotated": case "tilted": {
      if (event === "rotated" && th.rotated.mode === "step") add("rotation", "not-derivable", `step mode: one event per notch of ${th.rotated.angleDeg} deg of twist (notch reached at ${th.rotated.notchAt} of the spacing); the accumulated twist is internal`)
      else if (event === "rotated") {
        const poses = states.map((s, i) => (s?.pose ? { p: s.pose, f: run.snapshots[i]!.frame } : null)).filter((x) => x !== null)
        const first = poses[0]
        let max = 0
        for (const x of poses) if (first && x.f === first.f) max = Math.max(max, (quat.angle(quat.mul(quat.conjugate(first.p.rotation), x.p.rotation)) * 180) / Math.PI)
        add("rotation", max > th.rotated.angleDeg ? "pass" : "fail", `largest rotation from the first observed pose ${r3(max)} deg vs rotated.angleDeg ${th.rotated.angleDeg}; the object must also be still afterwards (not derivable: internal baseline)`)
      } else add("inclination", "not-derivable", `needs a change of inclination of ${th.tilted.angleDeg} deg relative to the reference or gravity; the baseline is internal`)
      if (c.camera.mobility === "mobile") add("camera", "info", "mobile camera: with a visible reference the pose is expressed against it. Without a reference, a twist counts as rotated only if gravity samples exist (object not lying flat) or another visible object kept its orientation; otherwise the core emits uncertain about rotated (reason unobservable). `camera.reference` is descriptive: the engine reads the data, not the label")
      break
    }
    case "uncertain": case "ambiguous": add("cause", "not-derivable", "emitted when another event is gated by low confidence (reason low-confidence), pose ambiguity (ambiguous, reason pose-ambiguity), or a change the camera set-up cannot attribute (uncertain, reason unobservable); none was emitted for this object")
  }
  return out
}

const stateAt2 = (snap: PoseSnapshot, id: string) => snap.objects.find((o) => o.id === id)

function absoluteCheck(c: Ctx, event: EventName, add: (check: string, status: CheckStatus, detail: string) => void): void {
  const n = c.info.length
  const need = EVENT_CATALOG[event].requires
  const absolute = (ABSOLUTE_EVENTS as readonly EventName[]).includes(event)
  if (!absolute) return
  const refVisible = c.run.snapshots.filter((s) => s.references.some((r) => r.visible)).length
  // Snapshot `visible` is true for a reference seen or held (a fixed camera holds a hidden one for continuity.reappearMs).
  const camera = `camera is ${c.camera.mobility}`
  if ((REFERENCE_EVENTS as readonly EventName[]).includes(event)) {
    add("reference visible or held", refVisible > 0 ? "pass" : "fail",
      refVisible > 0 ? `a reference was visible or held in ${pct(refVisible, n)}`
        : `no reference was visible or held in any frame (${camera}). ${event} requires a reference (requires: ${need}); a fixed camera alone is not enough`)
    return
  }
  const ok = c.absoluteFrames > 0
  add("absolute events enabled", ok ? "pass" : "fail",
    ok ? `enabled in ${pct(c.absoluteFrames, n)}`
      : `disabled in every frame: ${camera} with reference ${c.camera.reference}, and a reference marker was visible in ${pct(refVisible, n)}. ${event} requires a world frame (requires: ${need}): a fixed camera, or a visible reference`)
}

type RefState = "seen" | "held" | "hidden"

/**
 * Per frame: was the reference detected ("seen"), still used by the engine although hidden ("held": a fixed camera keeps
 * a hidden reference for continuity.reappearMs), or unusable ("hidden")? Then the windows where the object was visible too.
 */
function referenceUsability(c: Ctx, ref: ReferenceDef) {
  const ids = new Set(ref.markers.map((m) => m.id))
  const state: RefState[] = c.fixture.frames.map((f, i) => {
    const usable = c.run.snapshots[i]?.references.find((x) => x.id === ref.id)?.visible ?? false
    return !usable ? "hidden" : f.markers.some((m) => ids.has(m.id)) ? "seen" : "held"
  })
  const objectSeen = c.info.map((x) => x.seen)
  const both = state.map((s, i) => objectSeen[i]! && s !== "hidden")
  const blocked = state.map((s, i) => objectSeen[i]! && s === "hidden")
  return {
    seen: state.filter((s) => s === "seen").length,
    held: state.filter((s) => s === "held").length,
    blockedFrames: blocked.filter(Boolean).length,
    both: longestRun(both, c.times),
    blocked: longestRun(blocked, c.times),
  }
}

const holdText = (c: Ctx) => (c.camera.mobility === "fixed" ? `fixed camera holds a hidden reference for ${c.th.continuity.reappearMs} ms` : "mobile camera: no hold")

/** Visible and held frames are reported separately; fails when the object was visible but the reference was not usable long enough. */
function referenceChecks(c: Ctx, r: ReferenceDef, needMs: number, needName: string, add: (check: string, status: CheckStatus, detail: string) => void): void {
  const n = c.info.length
  const u = referenceUsability(c, r)
  add(`reference ${r.id} visible`, u.seen > 0 ? "pass" : "fail", `seen in ${pct(u.seen, n)}, held in ${pct(u.held, n)} (held frames are not visible: ${holdText(c)}); memberships are only evaluated while the reference is seen or held`)
  const bad = u.blockedFrames > 0 && u.both.ms < needMs
  add(`reference ${r.id} usable while object visible`, bad ? "fail" : "pass",
    bad ? `reference ${r.id} hidden while the object was visible (${u.blocked.ms} ms; ${holdText(c)}). That is ${pct(u.blockedFrames, n)} with the object visible. Longest window with the object visible and the reference usable: ${u.both.ms} ms vs ${needName} ${needMs} ms`
      : `longest window with the object visible and the reference usable: ${u.both.ms} ms vs ${needName} ${needMs} ms${u.blockedFrames ? `; the object was visible while the reference was hidden in ${pct(u.blockedFrames, n)}, but that did not cut the window short` : ""}`)
}

function surfaceChecks(c: Ctx, event: EventName, add: (check: string, status: CheckStatus, detail: string) => void, refs: readonly ReferenceDef[]): void {
  const withSurfaces = refs.filter((r) => r.surfaces.length > 0)
  if (withSurfaces.length === 0) { add("surface declared", "fail", "no reference declares `surfaces` in the registry"); return }
  const n = c.info.length
  for (const r of withSurfaces) {
    referenceChecks(c, r, c.th.surface.stableMs, "surface.stableMs", add)
  }
  const keys = withSurfaces.flatMap((r) => r.surfaces.map((s) => `${r.id}/${s.id}`))
  const on = c.states.map((s) => (s?.surfaces ?? []).filter((k) => keys.includes(k)))
  const frames = on.filter((x) => x.length > 0).length
  add("on a surface", frames > 0 ? (event === "placedOn" ? "pass" : "info") : (event === "placedOn" ? "fail" : "info"), `snapshot lists the object on ${keys.join(" | ")} in ${pct(frames, n)}`)
  const firstEval = c.states.findIndex((s, i) => s?.visible && c.run.snapshots[i]!.references.some((x) => x.visible))
  if (firstEval >= 0 && on[firstEval]!.length > 0 && event === "placedOn") add("initial state", "info", `the object was already on ${on[firstEval]!.join(", ")} when first seen with its reference: the core records the initial state and emits no placedOn`)
}

function zoneChecks(c: Ctx, event: EventName, add: (check: string, status: CheckStatus, detail: string) => void): void {
  const refs = [...c.registry.references.values()].filter((r) => r.zones.length > 0)
  if (refs.length === 0) { add("zone declared", "fail", "no reference declares `zones` in the registry"); return }
  const n = c.info.length
  for (const r of refs) {
    referenceChecks(c, r, c.th.zone.stableMs, "zone.stableMs", add)
    for (const z of r.zones) {
      // Poses in a snapshot are in the frame of the first visible reference; only then can the zone be tested here.
      const flags: boolean[] = []
      let usable = 0
      c.states.forEach((s, i) => {
        const snap = c.run.snapshots[i]!
        const ok = !!s?.pose && snap.frame === r.id
        if (ok) usable++
        flags.push(ok && inside(s!.pose!.position, z, 0))
      })
      const insideFrames = flags.filter(Boolean).length
      const need = c.th.zone.stableMs
      const runLen = longestRun(flags, c.times)
      const first = flags.findIndex((_, i) => c.states[i]?.pose && c.run.snapshots[i]!.frame === r.id)
      const wasInside = first >= 0 && flags[first]
      const status: CheckStatus = usable === 0 ? "not-derivable" : event === "enterZone" ? (runLen.ms >= need ? "pass" : "fail") : (insideFrames > 0 && insideFrames < usable ? "pass" : "fail")
      add(`zone ${r.id}/${z.id}`, status,
        usable === 0 ? `snapshot poses are never expressed in the frame of ${r.id}, so containment is not derivable from public data`
          : `object origin inside the ${z.shape} in ${insideFrames} of ${usable} frames expressed in ${r.id} (longest stay ${runLen.ms} ms vs zone.stableMs ${need} ms). Zone numbers are metres in the frame of ${r.id}: x right, y up along the marker, z out of the printed face`)
      if (wasInside && event === "enterZone") add(`zone ${r.id}/${z.id} initial state`, "info", "the object was already inside when first evaluated: the core records the initial state and emits no enterZone. Start the scene outside the zone")
    }
  }
}
