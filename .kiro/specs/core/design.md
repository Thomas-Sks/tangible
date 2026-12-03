# Core: Design

Implements `requirements.md`. Package: `@tangible/core`, pure TypeScript, depends only on `zod`.

## 1. Decisions taken here
| Question | Decision | Why |
|---|---|---|
| Who undistorts corners | The core (R3.4) | Adapters stay thin; replay exercises the same code as live |
| Rotation format | Unit quaternion `[x,y,z,w]` in public types; 3x3 matrices internally | Stable interpolation and smoothing, no gimbal issues |
| Handedness / axes | OpenCV camera frame: x right, y down, z forward, right-handed. Conversion to Three.js lives only in `@tangible/three` | One convention in the core |
| Units | Metres, seconds are expressed as milliseconds (`t` in ms) | No ambiguity |
| Time | Core is driven by frames and `tick(t)`. `Clock` provides `now()` to adapters and drives `tick` when no frame arrives | Deterministic replay |
| Z-up assumption | None. "Up" comes from reference or `MotionInput` | Anti-overfitting |

## 2. Layout
```
packages/core/src/
  domain/
    math/        vec3, quat, mat3, se3 (rigid transform), onEuro filter
    camera/      intrinsics, undistort, projection, apparent size
    pose/        ippe-square, candidates, disambiguate, fuse
    registry/    schema (zod), loader, errors, resolve (marker -> object/reference)
    frames/      frame-graph (camera, reference, gravity), change-of-frame
    tracking/    track (per object state), stability, presence
    events/      detectors/ (appear, focus, moved, rotated, tilted, faceChanged,
                 surface, near, zone), confidence, uncertainty, types
    rules/       rule schema, evaluator
  ports/
    in/          detection-input.ts, motion-input.ts, tangible-api.ts
    out/         clock.ts, registry-store.ts
  application/
    engine.ts    pipeline orchestration
    create-tangible.ts
    presets.ts   overhead, front, egocentric, handheld -> plain config objects
  testing/       pure helpers: scene (describe), synth (project to corners), assertions
  index.ts
```
`testing/` is pure math, exported as `@tangible/core/testing`, so the core's own tests and the fixture generator need no kit package.

## 3. Ports (TypeScript contracts)
```ts
type Vec3 = readonly [number, number, number]
type Quat = readonly [number, number, number, number]
interface Pose { position: Vec3; rotation: Quat }          // metres, camera frame unless stated

interface Intrinsics { fx; fy; cx; cy; width; height; dist: readonly number[] /* k1 k2 p1 p2 k3 */; source: 'calibrated' | 'estimated' }
interface MarkerDetection { id: number; corners: readonly [Pt, Pt, Pt, Pt] /* px, TL TR BR BL as in ArucoDetector, distorted */ ; blur?: number }
interface DetectionFrame { t: number; intrinsics: Intrinsics; markers: readonly MarkerDetection[]; motion?: MotionSample }

interface DetectionInput { subscribe(cb: (f: DetectionFrame) => void): Unsubscribe; start(): Promise<void>; stop(): void }
interface MotionInput   { subscribe(cb: (m: MotionSample) => void): Unsubscribe }   // gravity (down) already expressed in the camera frame by the adapter
interface Clock         { now(): number; every?(ms, fn): Cancel }                      // virtual in replay
interface RegistryStore { load(): Promise<unknown>; save(r: unknown): Promise<void> }
```
`TangibleAPI`:
```ts
interface Tangible {
  on<E extends EventName>(e: E, cb: (ev: EventOf<E>) => void): Unsubscribe
  poses: { subscribe(cb: (s: PoseSnapshot) => void): Unsubscribe; current(): PoseSnapshot }
  registry: Registry
  enabledEventFamilies(): { absolute: boolean; relative: boolean }   // R6.1
  dispose(): void
}
createTangible({ registry, camera, source, motion?, clock?, store?, thresholds?, rules? }): Promise<Tangible>
```
`camera` is `{ mobility: 'fixed'|'mobile', reference: 'none'|'marker'|'gravity', dictionary?, focusZone?, ... }`. Presets are exported constants of that shape. Core code never reads a preset name.

## 4. Pipeline (one `engine.step(frame)`)
1. **Undistort** corners with the frame intrinsics (iterative inverse of the radial/tangential model). R3.4
2. **Marker pose candidates**: IPPE for a planar square (Collins and Bartoli): rotate to the canonical view of the centre ray, homography, Jacobian at the centre, 2x2 SVD, two rotations; translation refit by least squares on the 4 corners; reprojection error. Checked against OpenCV `solvePnPGeneric(IPPE_SQUARE)` golden data. R3.1
3. **Disambiguate** per marker using track state (previous pose, error margin). Output chosen pose and `ambiguity` in [0,1]. R3.2, R3.3
4. **Resolve** marker -> object or reference through the registry.
5. **Object pose**: marker pose composed with its declared relative pose. With several markers, fuse (rotation by quaternion averaging, translation by weighted mean; weights = 1 initially, confidence later). R4
6. **Frame change**: if a reference is visible, express object poses in its frame. Else stay in camera frame and mark absolute events disabled when `mobility = mobile`. R5, R6
7. **Smooth**: One Euro filter on position and rotation per track and per frame; references are smoothed too before objects are expressed in their frame.
8. **Track update**: presence window (3 of 5), last-seen time, stability window (object within `stable.radius` and `stable.rotDeg` of its current pose over `stable.ms`), baseline pose, visible face.
9. **Detectors** (pure functions of track state, config, registry): produce candidate events with raw evidence.
10. **Confidence** scoring from evidence (grazing angle, apparent size, blur, instability, ambiguity). Events below `minConfidence` become `uncertain`; conflicting evidence (for example two `focus` winners) becomes `ambiguous`. R7.9, R8
11. **Emit** events in a deterministic order (by `t`, then event name, then object id); publish `PoseSnapshot`.

`tick(t)` runs only steps 8 to 11 so `disappear` and stability timers fire without new frames.

## 5. Key models
- **Grazing angle**: angle between camera ray to marker centre and marker normal; confidence factor `cos` based with a floor.
- **Apparent size**: marker area in the undistorted image over image area. `focus` requires size above `focus.minSize` and the centre inside `focus.zone` (default central 50 percent rectangle), stable for `focus.stableMs`.
- **Rotation about own axis**: relative rotation `q_rel = q_prev_stable^-1 * q_now` in the object's own frame; angle = total rotation angle of `q_rel`. Independent of how the object is oriented in space. `rotated` is emitted once per threshold crossing, then re-armed after stability.
- **Surface** (registry): plane in a reference frame (point, normal, optional bounds). `placedOn`: signed distance below `surface.contactDistance` and inside bounds for 300 ms. `liftedFrom`: the reverse.
- **Zone** (registry): axis-aligned box or sphere in a reference frame, with entry and exit hysteresis.
- **near/apart**: centre distance with two thresholds (`near < apart`) for hysteresis.
- **faceChanged**: the object's dominant visible marker (largest weight times best viewing angle) changes and stays for `faceStableMs`.
- **Absent events under R6**: detectors tagged `absolute` are skipped, not suppressed afterwards, so state stays clean.

## 6. Registry schema (zod)
```
registry: { version, dictionary?, objects: [Object], references: [Reference] }
Object:    { id, markers: [{ id, size, pose?: Pose /* relative to object origin; identity if single */ }], data? }
Reference: { id, markers: [{ id, size, pose }], surfaces: [{ id, point, normal, bounds? }], zones: [{ id, shape, ... }] }
```
`data` is validated by the schema passed to `createTangible` (`dataSchema`). Errors are mapped to `{ path, expected, received, hint }`, and cross-checks (duplicate marker ids, ids out of dictionary range, zero size) add custom issues. R10

## 7. Rules (R11)
Declarative rule: `{ when: { event, object?, minConfidence?, where? }, then: { emit: string, payload? } }`. The core evaluates `when` and re-emits a named custom event; side effects (speech, drawing) stay in apps and kit. Handlers are plain `t.on` callbacks.

## 8. Replay (R12)
- `@tangible/source-replay` reads JSONL (`header` line then one line per frame) and implements `DetectionInput` with a `VirtualClock` advanced by frame `t`.
- `core/testing` provides `describeScene` and `synthesize(scene) -> Fixture`: camera path, object poses, optional noise, optional occlusion windows. Same seeded PRNG implemented in `testing/` (not `Math.random`).
- Determinism test: run twice, compare serialised events.

## 9. Test strategy
| Level | Tool | Content |
|---|---|---|
| Unit | Vitest | math, undistort, IPPE, registry schema, each detector |
| Property | fast-check | IPPE recovers pose from projected corners; chosen candidate stays consistent over a trajectory; confidence monotonic; frame change invertible; hysteresis never flaps; replay deterministic |
| Replay matrix | Vitest + fixtures | the 5 camera/marker rows of the requirements |
| Ghost use cases | Vitest + fixtures | chess, shelf inventory, escape game, museum label, chemistry cubes, each with its own expectations file; the core is not edited to make them pass (AO3) |
| Architecture | dependency-cruiser | core imports only `zod`; no kit or app; no DOM globals |
| Vocabulary | script | deny-list of application words in `packages/core/src` (AO1) |
| E2E (later) | Playwright fake camera | browser adapter only |

## 10. Risks and answers
| Risk | Answer |
|---|---|
| IPPE implementation bug | Property test against synthetic ground truth, plus cross-check against OpenCV in a one-off script (not a dependency) |
| Distortion model mismatch with OpenCV | Same model (radial k1 k2 k3, tangential p1 p2); golden test against numbers produced by OpenCV once and stored |
| Per-frame cost on phones | Budget test (steps 1 to 11 under 5 ms for 20 markers) in Node as a guard; profile in browser later |
| Ghost case needing a core change | AO3: fix the core, keep the test |
