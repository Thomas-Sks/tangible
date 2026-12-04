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
  camera: { mobility: "fixed" | "mobile"; reference: "none" | "marker" | "gravity" }   // or preset("overhead"). The engine reads only `mobility`; `reference` is descriptive and promises nothing
  source: DetectionInput
  motion?: MotionInput                  // gravity samples; gravity is used only when samples (or `frame.motion`) arrive
  clock?: Clock                         // system or VirtualClock; drives time-based events when no frame arrives. Latency compensation (max lag of the last 15 frames, capped 1000 ms) happens only when a clock is passed
  thresholds?: DeepPartial<Thresholds>  // validated strictly: unknown keys and impossible values throw, naming the path (`thresholds.apear: unknown key`); cross-checks in events.md
  rules?: Rule[] | unknown              // declarative rules (validated)
  autoStart?: boolean                   // default true; false = register handlers first, then `await t.start()`
  onError?: (error: unknown) => void    // called when an app handler or pose listener throws; others carry on. Default: console.error("[tangible] handler error", e). Every error is also kept (`errors()`). `(e) => { throw e }` makes them fatal in tests
}
```
Presets: `presets` (`overhead`, `front`: fixed + marker; `egocentric`: mobile + none; `handheld`: mobile + gravity), `preset(name)`, `type PresetName`. Only `mobility` changes engine behaviour; the `reference` field is documentation of the setup and promises nothing. What the engine can observe comes from the data: a reference visible or held, and gravity samples (so `handheld` without a `MotionInput` behaves like `egocentric`).
Registry: `createRegistry(json, opts?)` returns `{ ok: true, registry } | { ok: false, errors: { path, expected, received, hint }[] }`; `loadRegistry(json, opts?)` throws. `registrySchema`, `DICTIONARY_SIZES`, `DEFAULT_DICTIONARY`. Resolved `Registry`: `dictionary`, `dictionarySize`, `objects: Map<string, ObjectDef>`, `references: Map<string, ReferenceDef>`, `markers: Map<number, MarkerRef>`. `ObjectDef = { id, markers, restHeight, data }`, `ReferenceDef = { id, markers, surfaces, zones }`.
Config: `defaultThresholds`, `mergeThresholds(partial)` (validates, throws a readable error), types `Thresholds`, `DeepPartial`, `CameraConfig`.

## Tangible (what an app uses)
```ts
interface Tangible {
  on<N extends EventName>(name: N, cb: (event: EventOf<N>) => void): Unsubscribe
  onRule(name: string, cb: (event: RuleEvent) => void): Unsubscribe   // by `then.emit`
  readonly poses: { subscribe(cb: (s: PoseSnapshot) => void): Unsubscribe; current(): PoseSnapshot }
  readonly registry: Registry
  enabledEventFamilies(): { absolute: boolean; relative: boolean }   // `absolute` = the `worldFrame` condition: false for a mobile camera with no visible reference. Reference events also need a visible or held reference (see requires)
  errors(): readonly unknown[]   // errors thrown by handlers and pose listeners, oldest first, last 50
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
faceChanged: { object, from, to }                                         // face names from the registry; the best-SEEN face, not necessarily the top one
upFaceChanged: { object, from, to }                                       // the face pointing up (reference z, else gravity); never emitted while up is unknown
placedOn / liftedFrom: { object, reference, surface }
enterZone / leaveZone: { object, reference, zone }
near / apart: { a, b, distance }                                          // apart distance is Infinity when a member vanished
uncertain:   { object, about: EventName, reason: "low-confidence" | "unobservable" }   // unobservable: the camera set-up cannot tell (head turn vs object turn, top face with unknown up)
ambiguous:   { objects: readonly string[], about: EventName, reason: "several-objects" | "pose-ambiguity" }
```
Also: `EVENT_NAMES`, `EVENT_CATALOG[name] = { family, requires, payload, when, thresholds }` with `requires: "none" | "worldFrame" | "reference" | "up"` (type `EventRequirement`; meaning in `events.md`), `ABSOLUTE_EVENTS` (`moved`, `placedOn`, `liftedFrom`, `enterZone`, `leaveZone`), `REFERENCE_EVENTS` (`placedOn`, `liftedFrom`, `enterZone`, `leaveZone`), `type TangibleEvent` (union), `type EventName`, `type EventOf`.
Snapshot: `PoseSnapshot = { t, frame, absoluteEvents, objects: ObjectState[], references: ReferenceState[] }`; `ObjectState = { id, present, visible, pose, cameraPose, lastCameraPose, lastSeenT, confidence, face, upFace, focused, surfaces: "ref/surface"[], zones: "ref/zone"[] }` where `face` is the best-seen face (not necessarily on top) and `upFace` the face whose normal points up (reference z, else gravity), `null` when up is unknown, the object is not visible, it has a single face, or it rests on an edge; `ReferenceState = { id, visible, cameraPose }`. `Pose = { position: Vec3; rotation: [x, y, z, w] }`. Helpers `vec3`, `quat`, `pose`, `mat3`.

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
- `@tangible/source-replay`: `replaySource(fixture, clock?: VirtualClock, flushMs = 1000, pace?: Pace): DetectionInput` where `Pace = { sleep(ms): Promise<void>; speed?: number }` plays in real time (`sleep` is injected, e.g. `(ms) => new Promise((r) => setTimeout(r, ms))`; `speed` 2 = twice as fast; events are identical to a fast run). `recordSource(source, header): { input: DetectionInput; fixture(): Fixture; intrinsicsChanged(): boolean }` (a fixture has one set of intrinsics: `intrinsicsChanged()` is true when the source changed resolution mid-session, so the recording is not faithful). `replaySource(...).start()` is restartable: while running it joins the current run; after the end or `stop()` it plays again from frame 0 with frame times shifted to continue after the previous run (time never goes backwards). Re-exports `parseJsonl`, `toJsonl`, `VirtualClock`, `Fixture`. `@tangible/source-replay/node`: `readFixture(path)`, `writeFixture(path, fixture)`.
- `@tangible/source-browser`: `browserCamera(opts?): BrowserCamera` (a `DetectionInput`), `systemClock()`, `createMarkerDetector`, `registerOffline`. `video` is optional (one is created). Intrinsics are `source: "estimated"` from `hfovDeg` (default 65, applied to the long side of the sensor) unless `opts.intrinsics` has `width` and `height` exactly equal to the video's `videoWidth` x `videoHeight`; any other resolution silently falls back to the estimate. `mirrored` is taken from the track settings of the camera actually opened (then its label), and falls back on the requested `facingMode`; a muted video track gives status `paused` with detail "Camera muted". Other options: `facingMode`, `width`, `height`, `dictionary`, `stream`, `detectWidth` (640), `onResize`, `onStats`, `onStatus(status, detail?)`, `initTimeoutMs`.
- **Live confidence is capped at 0.7** with estimated intrinsics, while synthetic scenes with `hfovDeg` are "calibrated" and reach 1. Never assert confidence > 0.7 for live use; test with `source: "estimated"` intrinsics to see live-like values; calibrate or raise `estimatedIntrinsicsCap` knowingly.
- `@tangible/source-phone`: `sendPhoneStream(opts)` (phone) and `receivePhoneStream(opts)` (screen, returns `{ stream: Promise<MediaStream>, close() }`) over WebRTC, paired through a WebSocket relay (`signalingUrl`, `room`). Options: `onStatus(status, detail?)` (`connecting`, `waiting-for-peer`, `negotiating`, `connected`, `disconnected`, `room-full`, `failed`; never repeated twice in a row), `connectTimeoutMs` (default 20 000: `failed` if not connected that long after a peer joined), `iceServers` (default `DEFAULT_ICE_SERVERS`: one public STUN server, no TURN; networks that block peer-to-peer need a TURN server in `iceServers`, on both peers). The relay only carries connection messages; video goes peer to peer.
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

## MCP tools (`pnpm mcp`)
`list_events`, `validate_registry`, `register_object`, `add_zone`, `add_surface`, `generate_marker_sheet`, `synthesize_fixture`, `run_replay`, `explain_events`, `scaffold_app`.
- Writes: only under `apps/`, `fixtures/`, `print/`, `registries/`, `.kiro/specs/`, and only inside the real workspace root (symbolic links are resolved, so a link cannot lead outside). Each tool writes only its own extensions: registry tools `.json`, `synthesize_fixture` `.jsonl`, `generate_marker_sheet` `.pdf` and `.svg`, `scaffold_app` `.json`, `.ts`, `.html` (and `.md` for the spec). Nothing overwrites an existing file unless `overwrite: true` (fixtures and marker sheets; registry tools edit their registry in place). `fixtures/scenes/ghost-*`, `fixtures/data/ghost-*` and the ghost harness are read-only for every tool. Existing project files such as `package.json` are never overwritten (`scaffold_app` may create new ones inside `apps/<name>/`).
- `list_events` returns every event with `requires`, plus `absoluteEvents` and `referenceEvents` read from `@tangible/core`.
- `validate_registry`, `register_object`, `add_zone`, `add_surface` check each object's `data` against the app's `dataSchema`: the module `dataSchemaPath` (under `apps/`), else `apps/<name>/src/data.ts` when the registry is under `apps/<name>/`.
- `scaffold_app` creates a workspace package: run `pnpm install` afterwards.
- `explain_events { fixturePath, registryPath, object?, event?, thresholds?, camera? }` says why an event fired or not: visibility windows, events with confidence, confidence over time, and a pass/fail checklist for a missing `event` (size, centre, distance, stable time, confidence, what the event `requires`, reference visibility, zone containment). For `upFaceChanged` it checks only that the object has several faces and that `upFace` was ever known. It says `not-derivable` where public data is not enough.
