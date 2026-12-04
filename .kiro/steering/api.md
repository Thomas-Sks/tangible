---
inclusion: fileMatch
fileMatchPattern: ["apps/**", "packages/{source-*,three,devtools,mcp,motion-device}/**"]
---
# Public API reference
Everything below is exported from `@tangible/core` unless a path is given. Sources: `packages/core/src/index.ts`, `application/create-tangible.ts`, `ports/in/*`, `domain/events/types.ts`, `domain/rules/rules.ts`, `domain/config.ts`.

## createTangible
```ts
function createTangible(opts: TangibleOptions): Promise<Tangible>
interface TangibleOptions {
  registry: Registry | unknown          // resolved registry, or raw JSON (validated, throws a readable error)
  registryOptions?: { dataSchema?: z.ZodType }   // schema of each object's `data`
  camera: { mobility: "fixed" | "mobile"; reference: "none" | "marker" | "gravity" }   // or preset("overhead"). The engine reads only `mobility`; `reference` is descriptive
  source: DetectionInput
  motion?: MotionInput                  // gravity samples; gravity is used only when samples (or `frame.motion`) arrive
  clock?: Clock                         // system or VirtualClock; drives time-based events when no frame arrives. Latency compensation (max lag of the last 15 frames, capped 1000 ms) happens only when a clock is passed
  thresholds?: DeepPartial<Thresholds>
  rules?: Rule[] | unknown              // declarative rules (validated)
  autoStart?: boolean                   // default true; false = register handlers first, then `await t.start()`
  onError?: (error: unknown) => void    // called when an app handler or pose listener throws; others carry on; default rethrows asynchronously
}
```
Presets: `presets` (`overhead`, `front`: fixed + marker; `egocentric`: mobile + none; `handheld`: mobile + gravity), `preset(name)`, `type PresetName`. Only `mobility` changes engine behaviour; the `reference` field is documentation of the setup, and gravity applies only when motion samples arrive (so `handheld` without a `MotionInput` behaves like `egocentric`).
Registry: `createRegistry(json, opts?)` returns `{ ok: true, registry } | { ok: false, errors: { path, expected, received, hint }[] }`; `loadRegistry(json, opts?)` throws. `registrySchema`, `DICTIONARY_SIZES`, `DEFAULT_DICTIONARY`. Resolved `Registry`: `dictionary`, `dictionarySize`, `objects: Map<string, ObjectDef>`, `references: Map<string, ReferenceDef>`, `markers: Map<number, MarkerRef>`. `ObjectDef = { id, markers, restHeight, data }`, `ReferenceDef = { id, markers, surfaces, zones }`.
Config: `defaultThresholds`, `mergeThresholds(partial)`, types `Thresholds`, `DeepPartial`, `CameraConfig`.

## Tangible (what an app uses)
```ts
interface Tangible {
  on<N extends EventName>(name: N, cb: (event: EventOf<N>) => void): Unsubscribe
  onRule(name: string, cb: (event: RuleEvent) => void): Unsubscribe   // by `then.emit`
  readonly poses: { subscribe(cb: (s: PoseSnapshot) => void): Unsubscribe; current(): PoseSnapshot }
  readonly registry: Registry
  enabledEventFamilies(): { absolute: boolean; relative: boolean }   // absolute is off for a mobile camera with no visible reference
  start(): Promise<void>      // idempotent; automatic unless autoStart: false
  dispose(): void             // unsubscribes, stops the source, clears handlers
}
type Unsubscribe = () => void
```
Handlers run synchronously, per frame, in registration order. Subscribe before `start()` when the source is a replay.

## Events
`EventOf<N> = { name: N; t: number; confidence: number } & EventPayloads[N]`; `t` in ms of the source clock; `confidence` in [0, 1].
```ts
appear / disappear / focus / unfocus: { object }
moved:       { object, from: Vec3, to: Vec3, distance, frame }           // metres, in `frame` ("camera" or a reference id)
rotated:     { object, angleDeg, axis: Vec3, twistDeg, frame }           // twistDeg signed about the object's z; + = counter-clockwise seen by the camera
tilted:      { object, inclinationDeg, fromDeg, relativeTo: "reference" | "gravity" }
faceChanged: { object, from, to }                                         // face names from the registry
placedOn / liftedFrom: { object, reference, surface }
enterZone / leaveZone: { object, reference, zone }
near / apart: { a, b, distance }                                          // apart distance is Infinity when a member vanished
uncertain:   { object, about: EventName, reason: "low-confidence" }
ambiguous:   { objects: readonly string[], about: EventName, reason: "several-objects" | "pose-ambiguity" }
```
Also: `EVENT_NAMES`, `EVENT_CATALOG[name] = { family, payload, when, thresholds }`, `type TangibleEvent` (union), `type EventName`, `type EventOf`.
Snapshot: `PoseSnapshot = { t, frame, absoluteEvents, objects: ObjectState[], references: ReferenceState[] }`; `ObjectState = { id, present, visible, pose, cameraPose, lastCameraPose, lastSeenT, confidence, face, focused, surfaces: "ref/surface"[], zones: "ref/zone"[] }`; `ReferenceState = { id, visible, cameraPose }`. `Pose = { position: Vec3; rotation: [x, y, z, w] }`. Helpers `vec3`, `quat`, `pose`, `mat3`.

## Rules (declarative, no code)
```ts
type Rule = { id: string; when: { event: EventName; object?: string; minConfidence?: number }; then: { emit: string; payload?: Record<string, unknown> } }
parseRules(json): Rule[]    // throws on invalid; ruleSchema is the zod schema
evaluateRules(rules, events): RuleEvent[]
RuleEvent = { name, t, confidence, rule, source: EventName, payload: { objects: string[], ...then.payload } }
```
`createTangible({ rules })` then `t.onRule("emitted-name", cb)`.

## Ports
```ts
interface DetectionInput { subscribe(cb: (f: DetectionFrame) => void): Unsubscribe; start(): Promise<void>; stop(): void }
interface DetectionFrame { t: number; intrinsics: Intrinsics; markers: MarkerDetection[]; motion?: { gravity: Vec3 } }
interface MarkerDetection { id: number; corners: [Pt, Pt, Pt, Pt]; blur?: number }   // pixels, order TL TR BR BL, distorted image coordinates
interface Intrinsics { fx, fy, cx, cy, width, height: number; dist: number[]; source: "calibrated" | "estimated" }   // `intrinsicsFromFov(w, h, hfovDeg)` is "estimated": confidence is capped at `thresholds.confidence.estimatedIntrinsicsCap` (0.7)
interface MotionInput { subscribe(cb: (s: { gravity: Vec3 }) => void): Unsubscribe }   // gravity ("down") in the camera frame
interface Clock { now(): number; every?(everyMs: number, fn: () => void): () => void }
interface RegistryStore { load(): Promise<unknown | null>; save(registry: unknown): Promise<void> }   // optional persistence
```
A new `DetectionInput` must pass `detectionInputContract(make)` from `@tangible/source-replay/contract`.

## Kit
- `@tangible/source-replay`: `replaySource(fixture, clock?: VirtualClock, flushMs = 1000, pace?: Pace): DetectionInput` where `Pace = { sleep(ms): Promise<void>; speed?: number }` plays in real time (`sleep` is injected, e.g. `(ms) => new Promise((r) => setTimeout(r, ms))`; `speed` 2 = twice as fast; events are identical to a fast run). `recordSource(source, header): { input: DetectionInput; fixture(): Fixture }`. Re-exports `parseJsonl`, `toJsonl`, `VirtualClock`, `Fixture`. `@tangible/source-replay/node`: `readFixture(path)`, `writeFixture(path, fixture)`.
- `@tangible/source-browser`: `browserCamera(opts?): BrowserCamera` (a `DetectionInput`), `systemClock()`, `createMarkerDetector`, `registerOffline`. `video` is optional (one is created). Intrinsics are `source: "estimated"` from `hfovDeg` (default 65, applied to the long side of the sensor) unless `opts.intrinsics` has `width` and `height` exactly equal to the video's `videoWidth` x `videoHeight`; any other resolution silently falls back to the estimate. Other options: `facingMode`, `width`, `height`, `dictionary`, `stream`, `detectWidth` (640), `onResize`, `onStats`, `onStatus`, `initTimeoutMs`.
- **Live confidence is capped at 0.7** with estimated intrinsics, while synthetic scenes with `hfovDeg` are "calibrated" and reach 1. Never assert confidence > 0.7 for live use; test with `source: "estimated"` intrinsics to see live-like values; calibrate or raise `estimatedIntrinsicsCap` knowingly.
- `@tangible/motion-device`: `deviceMotion(opts?): MotionInput & { requestPermission(): Promise<boolean> }`, `gravityInCamera(acc, screenAngleDeg?, facing?)`.
- `@tangible/three`: `anchor(t, { objectId: Object3D }, opts?): () => void`, `cvPoseToThreeMatrix(pose)`, `applyIntrinsics(camera, k)`.
- `@tangible/devtools`: `/sheet` `markerSheet({ markers, dictionary, title })` (PDF + SVG), `/debug-hud` `debugPanel(t)`, `sessionRecorder(source, header: () => Fixture["header"])`.

## Testing (`@tangible/core/testing`)
```ts
sceneFromJson(json): Scene            // see app-building.md; strict zod, throws readable errors
synthesize(scene: Scene, registry: Registry): Fixture
runFixture(fixture, registry, { thresholds?, flushMs? = 1000, snapshots? }): { events, snapshots, final, absoluteEnabledAt }   // synchronous, deterministic
toJsonl(fixture): string;  parseJsonl(text): Fixture      // header line + one frame per line
type Fixture = { header: { type: "header"; version: 1; name; intrinsics; camera }; frames: { t; markers; motion? }[] }
checkSequence(events, expected[]) / checkNone(events, forbidden) / checkAll(events, expected, forbidden?): string | null   // null = ok
type Expectation = { name: EventName; object?; fromMs?; toMs?; minConfidence?; maxConfidence?; where?: (e) => boolean }
class VirtualClock implements Clock { advanceTo(t: number): void }
keyframes(keys), still(pose), during(fn, from, to), lookAt(eye, target, upHint), poseOf(position, axis?, angleRad?)   // PoseFn builders for TS scenes
```
`Scene` also takes `realism`, `occlusions`, `maxGrazingDeg`, `minSidePx`, `blur`, `gravityWorld`.

## MCP tools (`pnpm mcp`; write only under apps/, fixtures/, print/, registries/, .kiro/specs/)
`list_events`, `validate_registry`, `register_object`, `generate_marker_sheet`, `synthesize_fixture`, `run_replay`, `explain_events`, `scaffold_app` (and `add_zone`, to edit a reference's zones). Use `explain_events { fixturePath, registryPath, object?, event?, thresholds?, camera? }` to learn why an event fired or not: visibility windows, events with confidence, confidence over time, and a pass/fail checklist for a missing `event` (size, centre, distance, stable time, confidence, absolute events, reference visibility, zone containment). It says `not-derivable` where public data is not enough.
