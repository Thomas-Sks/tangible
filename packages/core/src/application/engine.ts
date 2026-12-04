import { confidence, type Evidence } from "../domain/events/confidence.js"
import type { EventName, EventPayloads, ObjectState, PoseSnapshot, TangibleEvent } from "../domain/events/types.js"
import { mergeThresholds, type CameraConfig, type DeepPartial, type Thresholds } from "../domain/config.js"
import * as pose from "../domain/math/pose.js"
import * as quat from "../domain/math/quat.js"
import * as vec3 from "../domain/math/vec3.js"
import { PoseFilter } from "../domain/math/one-euro.js"
import type { Pose, Vec3 } from "../domain/math/types.js"
import { fusePoses } from "../domain/pose/fuse.js"
import { MarkerObserver, ownerPoseFromMarker, type MarkerObservation } from "../domain/pose/observe.js"
import type { Registry, Surface, Zone } from "../domain/registry/registry.js"
import type { DetectionFrame, MotionSample } from "../ports/in/detection-input.js"

const CAMERA = "camera"
/** Below this horizontal share of gravity in the object frame (sin 25 deg), the object counts as lying flat. */
const FLAT_G = 0.42
const finite = (...xs: readonly number[]) => xs.every(Number.isFinite)
const validFrame = (f: DetectionFrame): boolean => {
  const k = f.intrinsics
  return !!k && finite(f.t, k.fx, k.fy, k.cx, k.cy, k.width, k.height) && k.fx > 0 && k.fy > 0 && k.width > 0 && k.height > 0 && Array.isArray(f.markers)
}
const validDetection = (m: { id: number; corners: readonly (readonly [number, number])[] }): boolean =>
  Number.isInteger(m.id) && m.id >= 0 && Array.isArray(m.corners) && m.corners.length === 4 && m.corners.every((c) => Array.isArray(c) && finite(c[0], c[1]))
/** `lost` is consumed by the first frame after reappearance (appear + face detection), then cleared. */
const queueLostClear = (tr: { lost: unknown; present: boolean; face: { cur: string | null } }) => { if (tr.present && tr.face.cur !== null) tr.lost = null }
const RAD = 180 / Math.PI

interface Smoother { filter: PoseFilter; lastT: number }
interface Membership { on: boolean | null; cand: boolean | null; since: number }

class Track {
  history: boolean[] = []
  present = false
  visible = false
  lastSeenT = Number.NEGATIVE_INFINITY
  smoothers = new Map<string, Smoother>()
  poses = new Map<string, Pose>()
  frame: string | null = null
  lastFramePose: Pose | null = null
  recent: { t: number; pos: Vec3; rot: Pose["rotation"] }[] = []
  /**
   * Reference pose for moved/rotated/tilted. `g`: gravity in the object frame when the camera is mobile and gravity is
   * known (turns relative to gravity). `settled`: false until the first stable frame when the camera is mobile, so a
   * reference is never taken while the head is still moving.
   */
  baseline: { pos: Vec3; rot: Pose["rotation"]; incl: number | null; g: Vec3 | null; settled: boolean } | null = null
  /** Step mode: orientation at the previous frame, cumulative twist (deg) and current notch. */
  stepRot: Pose["rotation"] | null = null
  stepG: Vec3 | null = null
  twistTotal = 0
  notch = 0
  face = { cur: null as string | null, cand: null as string | null, since: 0 }
  focus = { active: false, since: null as number | null, lost: null as number | null }
  surfaces = new Map<string, Membership>()
  zones = new Map<string, Membership>()
  conf = 0
  ambiguity = 0
  /** State when the object last disappeared (kept across resetState) for continuity on reappearance. */
  lost: { face: string | null; t: number; frame: string; rot: Pose["rotation"]; twistTotal: number; notch: number } | null = null

  resetState(): void {
    this.history = []
    this.present = false
    this.visible = false
    this.smoothers.clear()
    this.poses.clear()
    this.frame = null
    this.lastFramePose = null
    this.recent = []
    this.baseline = null
    this.stepRot = null
    this.stepG = null
    this.twistTotal = 0
    this.notch = 0
    this.face = { cur: null, cand: null, since: 0 }
    this.focus = { active: false, since: null, lost: null }
    this.surfaces.clear()
    this.zones.clear()
  }
}

/** The perception pipeline. Pure, synchronous and deterministic: same frames in, same events out. */
export class Engine {
  private readonly th: Thresholds
  readonly tickMs: number
  private readonly observer: MarkerObserver
  private readonly tracks = new Map<string, Track>()
  private readonly pairs = new Map<string, boolean>()
  private readonly lastUncertain = new Map<string, number>()
  private gravity: Vec3 | null = null
  private lastAmbiguousKey: string | null = null
  private out: TangibleEvent[] = []
  private frameId = CAMERA
  private absolute = true
  private refCam = new Map<string, Pose>()
  /** Unsmoothed reference poses: objects are expressed against these, then smoothed in the reference frame. */
  private refRaw = new Map<string, Pose>()
  private readonly refSeen = new Map<string, { t: number; raw: Pose; shown: Pose }>()
  private readonly refFilters = new Map<string, { filter: PoseFilter; lastT: number }>()
  private lastT = 0
  private estimated = false

  constructor(private readonly registry: Registry, private readonly camera: CameraConfig, thresholds?: DeepPartial<Thresholds>) {
    this.th = mergeThresholds(thresholds)
    this.tickMs = this.th.tickMs
    this.observer = new MarkerObserver(this.th.disambiguation.continuityPxPerDeg, this.th.disambiguation.historyMs)
    for (const id of registry.objects.keys()) this.tracks.set(id, new Track())
  }

  /** Which event families are currently live (R6). */
  enabled(): { readonly absolute: boolean; readonly relative: boolean } {
    return { absolute: this.absolute, relative: true }
  }

  setMotion(m: MotionSample): void { this.gravity = m.gravity }

  step(frame: DetectionFrame): readonly TangibleEvent[] {
    this.out = []
    // Trust boundary: never let a malformed frame or detection reach the maths (one NaN would poison the filters).
    if (!validFrame(frame)) return this.out
    frame = { ...frame, markers: frame.markers.filter(validDetection) }
    const t = frame.t
    this.lastT = t
    this.estimated = frame.intrinsics.source === "estimated"
    if (frame.motion) this.gravity = frame.motion.gravity

    const objObs = new Map<string, MarkerObservation[]>()
    const refObs = new Map<string, MarkerObservation[]>()
    for (const det of frame.markers) {
      const ref = this.registry.markers.get(det.id)
      if (!ref) continue
      const o = this.observer.observe(det, ref, frame.intrinsics, t)
      if (!o) continue
      const bucket = ref.kind === "object" ? objObs : refObs
      const list = bucket.get(ref.owner)
      if (list) list.push(o)
      else bucket.set(ref.owner, [o])
    }

    this.refCam = new Map()
    this.refRaw = new Map()
    for (const id of this.registry.references.keys()) {
      const list = refObs.get(id)
      if (list) {
        const raw = fusePoses(list.map((o) => ({ pose: ownerPoseFromMarker(o), weight: o.weight })))
        this.refRaw.set(id, raw)
        this.refCam.set(id, this.smoothReference(id, raw, t))
        this.refSeen.set(id, { t, raw, shown: this.refCam.get(id)! })
      } else if (this.camera.mobility === "fixed") {
        // A fixed camera does not move: a reference briefly hidden (a hand passing over it) is still where it was.
        const seen = this.refSeen.get(id)
        if (seen && t - seen.t <= this.th.continuity.reappearMs) { this.refRaw.set(id, seen.raw); this.refCam.set(id, seen.shown) }
      }
    }
    this.frameId = this.refCam.size > 0 ? (this.refCam.keys().next().value as string) : CAMERA
    this.absolute = this.frameId !== CAMERA || this.camera.mobility === "fixed"

    for (const id of this.registry.objects.keys()) this.updateObject(id, objObs.get(id), t)
    this.updateRelations(t)
    this.updateFocusAmbiguity(t)
    return this.out
  }

  /** Time-driven transitions when no frame arrives (disappear, unfocus). */
  tick(t: number): readonly TangibleEvent[] {
    this.out = []
    this.lastT = Math.max(this.lastT, t)
    for (const [id, tr] of this.tracks) {
      if (!tr.present) continue
      const gap = t - tr.lastSeenT
      if (gap > this.th.disappearMs) this.disappear(id, tr, t)
      else if (tr.focus.active && gap >= this.th.focus.unfocusMs) this.endFocus(id, tr, t)
    }
    this.updateFocusAmbiguity(t)
    return this.out
  }

  snapshot(): PoseSnapshot {
    const objects: ObjectState[] = []
    for (const [id, tr] of this.tracks) {
      const surfaces: string[] = []
      for (const [k, m] of tr.surfaces) if (m.on) surfaces.push(k)
      const zones: string[] = []
      for (const [k, m] of tr.zones) if (m.on) zones.push(k)
      objects.push({
        id, present: tr.present, visible: tr.visible,
        pose: tr.visible ? (tr.poses.get(this.frameId) ?? null) : null,
        cameraPose: tr.visible ? (tr.poses.get(CAMERA) ?? null) : null,
        lastCameraPose: tr.present ? (tr.poses.get(CAMERA) ?? null) : null,
        lastSeenT: Number.isFinite(tr.lastSeenT) ? tr.lastSeenT : null,
        confidence: tr.visible ? tr.conf : 0,
        face: tr.face.cur, focused: tr.focus.active, surfaces, zones,
      })
    }
    const references = [...this.registry.references.keys()].map((id) => ({ id, visible: this.refCam.has(id), cameraPose: this.refCam.get(id) ?? null }))
    return { t: this.lastT, frame: this.frameId, absoluteEvents: this.absolute, objects, references }
  }

  // ---- internals -----------------------------------------------------------

  private emit<N extends EventName>(name: N, t: number, conf: number, payload: EventPayloads[N]): void {
    this.out.push({ name, t, confidence: conf, ...payload } as unknown as TangibleEvent)
  }

  /** Commit an uncertain claim only with enough confidence; otherwise say so (uncertain or ambiguous). */
  private gate(name: EventName, id: string, conf: number, ambiguity: number, t: number): boolean {
    if (conf >= this.th.confidence.min) return true
    const key = `${name}:${id}`
    const last = this.lastUncertain.get(key)
    if (last === undefined || t - last >= this.th.confidence.uncertainCooldownMs) {
      this.lastUncertain.set(key, t)
      if (ambiguity > this.th.confidence.ambiguityLimit) this.emit("ambiguous", t, conf, { objects: [id], about: name, reason: "pose-ambiguity" })
      else this.emit("uncertain", t, conf, { object: id, about: name, reason: "low-confidence" })
    }
    return false
  }

  /** References are fixed in the world: smooth them in the camera frame so their noise does not leak into every object pose. */
  private smoothReference(id: string, raw: Pose, t: number): Pose {
    let s = this.refFilters.get(id)
    if (!s || t - s.lastT > this.th.disappearMs) {
      s = { filter: new PoseFilter(this.th.filter), lastT: t }
      this.refFilters.set(id, s)
    }
    s.lastT = t
    return s.filter.filter(raw, t)
  }

  private smooth(tr: Track, key: string, raw: Pose, t: number): Pose {
    let s = tr.smoothers.get(key)
    if (!s || t - s.lastT > this.th.disappearMs) {
      s = { filter: new PoseFilter(this.th.filter), lastT: t }
      tr.smoothers.set(key, s)
    }
    s.lastT = t
    return s.filter.filter(raw, t)
  }

  private disappear(id: string, tr: Track, t: number): void {
    if (tr.focus.active) this.emit("unfocus", t, tr.conf, { object: id })
    this.emit("disappear", t, tr.conf, { object: id })
    tr.lost = tr.frame && tr.baseline ? { face: tr.face.cur, t, frame: tr.frame, rot: tr.stepRot ?? tr.baseline.rot, twistTotal: tr.twistTotal, notch: tr.notch } : null
    // A relation never stays open: a near pair whose member disappears ends with `apart`.
    for (const key of [...this.pairs.keys()]) {
      const [a, b] = key.split("|") as [string, string]
      if (a !== id && b !== id) continue
      if (this.pairs.get(key)) this.emit("apart", t, tr.conf, { a, b, distance: Number.POSITIVE_INFINITY })
      this.pairs.delete(key)
    }
    tr.resetState()
  }

  private endFocus(id: string, tr: Track, t: number): void {
    tr.focus = { active: false, since: null, lost: null }
    this.emit("unfocus", t, tr.conf, { object: id })
  }

  private updateObject(id: string, obs: MarkerObservation[] | undefined, t: number): void {
    const tr = this.tracks.get(id)!
    const seen = obs !== undefined && obs.length > 0
    tr.history.push(seen)
    if (tr.history.length > this.th.appear.ofLast) tr.history.shift()
    tr.visible = seen
    if (!seen) {
      if (tr.present) {
        if (t - tr.lastSeenT > this.th.disappearMs) this.disappear(id, tr, t)
        else {
          tr.focus.since = null
          if (tr.focus.active && t - tr.lastSeenT >= this.th.focus.unfocusMs) this.endFocus(id, tr, t)
        }
      }
      return
    }
    tr.lastSeenT = t

    // Fuse markers into one object pose in the camera frame, then smooth per frame.
    const rawCam = fusePoses(obs.map((o) => ({ pose: ownerPoseFromMarker(o), weight: o.weight })))
    const dominant = obs.reduce((b, o) => (o.weight > b.weight ? o : b))
    const largest = obs.reduce((b, o) => (o.sizeFrac > b.sizeFrac ? o : b))
    const ambiguity = Math.min(...obs.map((o) => o.ambiguity))
    tr.poses.clear()
    // Compose raw with raw: combining a smoothed (lagging) reference with a raw object turns camera motion into
    // a fake object displacement. Each frame's pose is smoothed afterwards, in its own frame.
    const rawFrame = this.frameId === CAMERA ? rawCam : pose.compose(pose.invert(this.refRaw.get(this.frameId)!), rawCam)
    tr.poses.set(CAMERA, this.smooth(tr, CAMERA, rawCam, t))
    for (const [rid, rc] of this.refRaw) tr.poses.set(rid, this.smooth(tr, rid, pose.compose(pose.invert(rc), rawCam), t))
    const framePose = tr.poses.get(this.frameId)!
    const ev: Evidence = {
      cosGrazing: dominant.cosGrazing, sidePx: dominant.sidePx, blur: dominant.blur, ambiguity,
      jitter: vec3.distance(rawFrame.position, framePose.position),
    }
    // The planar pose ambiguity is about the marker's tilt, not its position. Position-based events use a
    // confidence without it; rotation-based events (rotated, tilted) use the full confidence.
    const cap = this.th.confidence.estimatedIntrinsicsCap
    const ramps = this.th.confidence.ramps
    const conf = confidence({ ...ev, ambiguity: 0 }, this.estimated, cap, ramps)
    const confRot = confidence(ev, this.estimated, cap, ramps)
    tr.conf = conf
    tr.ambiguity = ambiguity

    if (!tr.present) {
      const count = tr.history.filter(Boolean).length
      if (count < this.th.appear.minFrames) return
      if (!this.gate("appear", id, conf, 0, t)) return
      tr.present = true
      this.rebase(tr, framePose)
      tr.frame = this.frameId
      const lost = tr.lost
      if (lost && lost.frame === this.frameId && !this.unstableFrame() && t - lost.t <= this.th.continuity.reappearMs) {
        // Keep the pre-loss orientation as the rotation baseline: a turn made while hidden still counts.
        // Only when the same face is visible (a flip is reported by faceChanged instead).
        const sameFace = !lost.face || lost.face === this.dominantFace(id, obs)
        if (sameFace) { tr.baseline = { ...tr.baseline!, rot: lost.rot, g: this.gravityIn(lost.rot) }; tr.stepRot = lost.rot; tr.stepG = this.gravityIn(lost.rot); tr.twistTotal = lost.twistTotal; tr.notch = lost.notch }
      }
      this.emit("appear", t, conf, { object: id })
    }

    // Stability and frame changes (R5.3: no spurious motion when the frame changes).
    if (tr.frame !== this.frameId || !tr.lastFramePose) {
      this.rebase(tr, framePose)
      tr.frame = this.frameId
    }
    tr.lastFramePose = framePose
    const stable = this.isStable(tr, framePose, t)

    this.detectFocus(id, tr, largest, conf, 0, t)
    queueLostClear(tr)
    this.detectMotion(id, tr, framePose, stable, conf, confRot, ambiguity, t)
    this.detectFace(id, tr, obs, conf, 0, t)
    this.detectMemberships(id, tr, conf, 0, t)
  }

  private rebase(tr: Track, p: Pose): void {
    tr.stepRot = null // orientations from another frame are not comparable
    tr.stepG = null
    tr.baseline = { pos: p.position, rot: p.rotation, incl: this.inclination(p), g: this.gravityIn(p.rotation), settled: !this.unstableFrame() }
    tr.recent = []
    tr.lastFramePose = p
  }

  /** Stable = within `radius` and `rotDeg` of the current pose for the whole last `ms`. */
  private isStable(tr: Track, p: Pose, t: number): boolean {
    const s = this.th.stable
    tr.recent.push({ t, pos: p.position, rot: p.rotation })
    while (tr.recent.length > 1 && tr.recent[1]!.t <= t - s.ms) tr.recent.shift()
    if (tr.recent[0]!.t > t - s.ms) return false
    const maxRot = (s.rotDeg * Math.PI) / 180
    return tr.recent.every((r) => vec3.distance(r.pos, p.position) <= s.radius && quat.angle(quat.mul(quat.conjugate(r.rot), p.rotation)) <= maxRot)
  }

  /** Poses are in the frame of a camera that may have moved: absolute orientation changes are not observable. */
  private unstableFrame(): boolean { return this.frameId === CAMERA && this.camera.mobility === "mobile" }

  private up(): { readonly dir: Vec3; readonly relativeTo: "reference" | "gravity" } | null {
    if (this.frameId !== CAMERA) return { dir: [0, 0, 1], relativeTo: "reference" }
    if (this.gravity) return { dir: vec3.scale(vec3.normalize(this.gravity), -1), relativeTo: "gravity" }
    return null
  }

  /** Angle in degrees between the object's own z axis and the up direction. */
  /** Gravity in the object frame, only when the camera is mobile without a reference and gravity is known. */
  private gravityIn(rot: Pose["rotation"]): Vec3 | null {
    return this.unstableFrame() && this.gravity ? quat.rotate(quat.conjugate(rot), vec3.normalize(this.gravity)) : null
  }

  private inclination(p: Pose): number | null {
    const up = this.up()
    if (!up) return null
    const z = quat.rotate(p.rotation, [0, 0, 1])
    return Math.acos(Math.min(1, Math.max(-1, vec3.dot(z, up.dir)))) * RAD
  }

  private detectFocus(id: string, tr: Track, m: MarkerObservation, conf: number, amb: number, t: number): void {
    const f = this.th.focus
    const inZone = m.centre[0] >= f.zone.x[0] && m.centre[0] <= f.zone.x[1] && m.centre[1] >= f.zone.y[0] && m.centre[1] <= f.zone.y[1]
    const near = f.maxDistance === undefined || vec3.norm(m.pose.position) <= f.maxDistance
    const cond = m.sizeFrac >= f.minSize && inZone && near
    if (cond) {
      tr.focus.lost = null
      if (!tr.focus.active) {
        if (tr.focus.since === null) tr.focus.since = t
        if (t - tr.focus.since >= f.stableMs && this.gate("focus", id, conf, amb, t)) {
          tr.focus = { active: true, since: null, lost: null }
          this.emit("focus", t, conf, { object: id })
        }
      }
    } else {
      tr.focus.since = null
      if (tr.focus.active) {
        if (tr.focus.lost === null) tr.focus.lost = t
        else if (t - tr.focus.lost >= f.unfocusMs) this.endFocus(id, tr, t)
      }
    }
  }

  private detectMotion(id: string, tr: Track, p: Pose, stable: boolean, conf: number, confRot: number, amb: number, t: number): void {
    const b = tr.baseline!
    if (!this.absolute) { tr.baseline = { ...b, pos: p.position } }
    const gNow = this.gravityIn(p.rotation)
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    const twistOf = (from: Pose["rotation"], fromG: Vec3 | null) => {
      const rel = quat.mul(quat.conjugate(from), p.rotation)
      if (gNow && fromG) {
        // Mobile camera with gravity: measure the turn about the object's own axis against gravity, which head
        // turns and tilts do not change. For an object lying flat it is unobservable (a turn of the head about
        // the vertical looks the same): report no twist rather than guess.
        if (Math.hypot(gNow[0], gNow[1]) < FLAT_G || Math.hypot(fromG[0], fromG[1]) < FLAT_G) return { rel, twistDeg: 0 }
        return { rel, twistDeg: -wrap(Math.atan2(gNow[1], gNow[0]) - Math.atan2(fromG[1], fromG[0])) * RAD }
      }
      return { rel, twistDeg: wrap(2 * Math.atan2(rel[2], rel[3])) * RAD }
    }
    if (this.th.rotated.mode === "step") {
      // Notches every angleDeg of twist about the object's own z axis, like a dial. A notch is reached at `notchAt` of
      // the spacing (hysteresis, default 75 %), so a quarter turn back always returns to the previous notch.
      if (tr.stepRot) tr.twistTotal += twistOf(tr.stepRot, tr.stepG).twistDeg
      tr.stepRot = p.rotation
      tr.stepG = gNow
      const step = this.th.rotated.angleDeg
      const at = this.th.rotated.notchAt
      const dir = tr.twistTotal > (tr.notch + at) * step ? 1 : tr.twistTotal < (tr.notch - at) * step ? -1 : 0
      if (dir !== 0 && this.gate("rotated", id, confRot, amb, t)) {
        tr.notch += dir
        this.emit("rotated", t, confRot, { object: id, angleDeg: step, axis: [0, 0, dir], twistDeg: dir * step, frame: this.frameId })
        tr.baseline = { ...tr.baseline!, rot: p.rotation, g: gNow }
      }
    }
    if (!stable) return
    if (this.absolute) {
      const d = vec3.distance(p.position, b.pos)
      if (d > this.th.moved.distance && this.gate("moved", id, conf, 0, t)) {
        this.emit("moved", t, conf, { object: id, from: b.pos, to: p.position, distance: d, frame: this.frameId })
        tr.baseline = { ...tr.baseline!, pos: p.position }
      }
    }
    if (!tr.baseline!.settled) tr.baseline = { ...tr.baseline!, rot: p.rotation, g: gNow, settled: true }
    if (this.th.rotated.mode === "settled") {
      const { rel, twistDeg } = twistOf(tr.baseline!.rot, tr.baseline!.g)
      // With a moving camera and no reference, a change of the object's tilt in the camera frame is
      // indistinguishable from the head turning. Only the twist about the object's own axis is reported.
      const ang = this.unstableFrame() ? Math.abs(twistDeg) : quat.angle(rel) * RAD
      if (ang > this.th.rotated.angleDeg && this.gate("rotated", id, confRot, amb, t)) {
        const s = Math.hypot(rel[0], rel[1], rel[2])
        const axis: Vec3 = this.unstableFrame() ? [0, 0, Math.sign(twistDeg) || 1] : s < 1e-9 ? [0, 0, 1] : [rel[0] / s, rel[1] / s, rel[2] / s]
        const sign = this.unstableFrame() ? 1 : rel[3] < 0 ? -1 : 1
        this.emit("rotated", t, confRot, { object: id, angleDeg: ang, axis: vec3.scale(axis, sign), twistDeg, frame: this.frameId })
        tr.baseline = { ...tr.baseline!, rot: p.rotation, g: gNow }
      }
    }
    const incl = this.inclination(p)
    const base = tr.baseline!.incl
    if (incl !== null) {
      if (base === null) tr.baseline = { ...tr.baseline!, incl }
      else if (Math.abs(incl - base) > this.th.tilted.angleDeg && this.gate("tilted", id, confRot, amb, t)) {
        this.emit("tilted", t, confRot, { object: id, inclinationDeg: incl, fromDeg: base, relativeTo: this.up()!.relativeTo })
        tr.baseline = { ...tr.baseline!, incl }
      }
    }
  }

  private dominantFace(id: string, obs: readonly MarkerObservation[]): string | null {
    const def = this.registry.objects.get(id)!
    if (new Set(def.markers.map((m) => m.face)).size < 2) return null
    const w = new Map<string, number>()
    for (const o of obs) w.set(o.ref.face, (w.get(o.ref.face) ?? 0) + o.weight)
    let dom: string | null = null, best = -1
    for (const [face, weight] of w) if (weight > best) { dom = face; best = weight }
    return dom
  }

  private detectFace(id: string, tr: Track, obs: MarkerObservation[], conf: number, amb: number, t: number): void {
    const def = this.registry.objects.get(id)!
    if (new Set(def.markers.map((m) => m.face)).size < 2) return
    const w = new Map<string, number>()
    for (const o of obs) w.set(o.ref.face, (w.get(o.ref.face) ?? 0) + o.weight)
    let dom = ""
    let domW = -1
    for (const [face, weight] of w) if (weight > domW) { dom = face; domW = weight }
    const f = tr.face
    if (f.cur === null) {
      f.cur = dom
      // A real flip often hides the object longer than the disappear delay (a hand covers it while turning).
      // Reappearing on another face soon after is still a face change.
      const lost = tr.lost
      if (lost && lost.face && lost.face !== dom && t - lost.t <= this.th.continuity.reappearMs && this.gate("faceChanged", id, conf, amb, t)) {
        this.emit("faceChanged", t, conf, { object: id, from: lost.face, to: dom })
      }
      return
    }
    if (dom === f.cur) { f.cand = null; return }
    if (domW <= (w.get(f.cur) ?? 0) * this.th.faceChanged.hysteresis) return
    if (f.cand !== dom) { f.cand = dom; f.since = t; return }
    if (t - f.since >= this.th.faceChanged.stableMs && this.gate("faceChanged", id, conf, amb, t)) {
      this.emit("faceChanged", t, conf, { object: id, from: f.cur, to: dom })
      f.cur = dom
      f.cand = null
    }
  }

  private transition(m: Membership, inside: boolean, t: number, stableMs: number): boolean | null {
    if (m.on === null) { m.on = inside; return null }
    if (inside === m.on) { m.cand = null; return null }
    if (m.cand !== inside) { m.cand = inside; m.since = t; return null }
    return t - m.since >= stableMs ? inside : null
  }

  private detectMemberships(id: string, tr: Track, conf: number, amb: number, t: number): void {
    const objDef = this.registry.objects.get(id)!
    for (const rid of this.refCam.keys()) {
      const p = tr.poses.get(rid)!
      const ref = this.registry.references.get(rid)!
      for (const s of ref.surfaces) {
        const key = `${rid}/${s.id}`
        const m = tr.surfaces.get(key) ?? { on: null, cand: null, since: 0 }
        tr.surfaces.set(key, m)
        const next = this.transition(m, this.onSurface(p, s, objDef.restHeight), t, this.th.surface.stableMs)
        if (next === null) continue
        const name = next ? "placedOn" : "liftedFrom"
        if (this.gate(name, id, conf, amb, t)) {
          m.on = next; m.cand = null
          this.emit(name, t, conf, { object: id, reference: rid, surface: s.id })
        }
      }
      for (const z of ref.zones) {
        const key = `${rid}/${z.id}`
        const m = tr.zones.get(key) ?? { on: null, cand: null, since: 0 }
        tr.zones.set(key, m)
        const margin = m.on ? this.th.zone.margin : 0
        const next = this.transition(m, this.inZone(p.position, z, margin), t, this.th.zone.stableMs)
        if (next === null) continue
        const name = next ? "enterZone" : "leaveZone"
        if (this.gate(name, id, conf, amb, t)) {
          m.on = next; m.cand = null
          this.emit(name, t, conf, { object: id, reference: rid, zone: z.id })
        }
      }
    }
  }

  private onSurface(p: Pose, s: Surface, restHeight: number): boolean {
    const local = pose.compose(pose.invert(s.pose), p).position
    if (Math.abs(local[2] - restHeight) > s.contactDistance) return false
    return !s.size || (Math.abs(local[0]) <= s.size[0] / 2 && Math.abs(local[1]) <= s.size[1] / 2)
  }

  private inZone(p: Vec3, z: Zone, margin: number): boolean {
    const d = vec3.sub(p, z.center)
    if (z.shape === "sphere") return vec3.norm(d) <= z.radius + margin
    return Math.abs(d[0]) <= z.halfExtents[0] + margin && Math.abs(d[1]) <= z.halfExtents[1] + margin && Math.abs(d[2]) <= z.halfExtents[2] + margin
  }

  private updateRelations(t: number): void {
    const ids = [...this.tracks].filter(([, tr]) => tr.present && tr.visible).map(([id]) => id)
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i]!, b = ids[j]!
        const ta = this.tracks.get(a)!, tb = this.tracks.get(b)!
        const d = vec3.distance(ta.poses.get(CAMERA)!.position, tb.poses.get(CAMERA)!.position)
        const key = `${a}|${b}`
        const near = this.pairs.get(key)
        const conf = Math.min(ta.conf, tb.conf)
        if (near === true) {
          if (d > this.th.near.apart) { this.pairs.set(key, false); this.emit("apart", t, conf, { a, b, distance: d }) }
        } else if (d < this.th.near.near) {
          if (this.gate("near", a, conf, 0, t)) {
            this.pairs.set(key, true)
            this.emit("near", t, conf, { a, b, distance: d })
          }
        } else if (near === undefined) this.pairs.set(key, false)
      }
    }
  }

  private updateFocusAmbiguity(t: number): void {
    const focused = [...this.tracks].filter(([, tr]) => tr.focus.active).map(([id]) => id)
    if (focused.length < 2) { this.lastAmbiguousKey = null; return }
    const key = focused.join("|")
    if (key === this.lastAmbiguousKey) return
    this.lastAmbiguousKey = key
    const conf = Math.min(...focused.map((id) => this.tracks.get(id)!.conf))
    this.emit("ambiguous", t, conf, { objects: focused, about: "focus", reason: "several-objects" })
  }
}
