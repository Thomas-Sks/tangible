import * as THREE from "three"
import type { Intrinsics, Pose, Vec3 } from "@tangible/core"
import { applyIntrinsics } from "@tangible/three"
import { MONSTER_BUILDERS, type Action, type MonsterView } from "./monsters.js"
import { Bursts } from "./effects.js"
import { Graveyard } from "./decor.js"

/** Monsters are modelled about 7 cm tall; shown larger so they read well on a laptop screen. */
export const MONSTER_SCALE = 1.35

/** How far monsters lean back toward the viewer, radians. */
const LEAN = (60 * Math.PI) / 180
const CV_TO_GL = (v: Vec3): THREE.Vector3 => new THREE.Vector3(v[0], -v[1], -v[2])

export interface CardPose { readonly pose: Pose | null }

/** Three.js overlay: one monster per player, anchored on its card and facing the other monster. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly camera = new THREE.PerspectiveCamera()
  readonly scene = new THREE.Scene()
  private readonly slots: Array<{ group: THREE.Group; holder: THREE.Group; decor: Graveyard; monster: MonsterView | null; kind: number; target: THREE.Matrix4 | null; seen: number }> = []
  private readonly bursts = new Bursts()
  private time = 0

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.scene.add(new THREE.HemisphereLight(0xb9a3ff, 0x2a1400, 1.4))
    const key = new THREE.DirectionalLight(0xffe2c0, 1.6)
    key.position.set(0.3, 1, 0.6)
    const rim = new THREE.DirectionalLight(0xff7a1a, 1.2)
    rim.position.set(-0.6, 0.4, -0.8)
    this.scene.add(key, rim, this.bursts.points)
    for (let i = 0; i < 2; i++) {
      const group = new THREE.Group()
      group.matrixAutoUpdate = false
      group.visible = false
      const holder = new THREE.Group()
      holder.scale.setScalar(MONSTER_SCALE)
      const decor = new Graveyard(i === 0 ? 0xff7a1a : 0xa26bff)
      group.add(holder, decor.root)
      this.scene.add(group)
      this.slots.push({ group, holder, decor, monster: null, kind: -1, target: null, seen: 0 })
    }
  }

  setIntrinsics(k: Intrinsics): void { applyIntrinsics(this.camera, k) }

  resize(w: number, h: number): void { this.renderer.setSize(w, h, false) }

  setMonster(player: 0 | 1, kind: number | null): void {
    const s = this.slots[player]!
    if (kind === s.kind) return
    if (s.monster) s.holder.remove(s.monster.root)
    s.kind = kind ?? -1
    s.monster = kind === null ? null : MONSTER_BUILDERS[kind]!()
    if (s.monster) { s.holder.add(s.monster.root); s.monster.play("summon") }
  }

  monster(player: 0 | 1): MonsterView | null { return this.slots[player]!.monster }

  /** Update card poses (OpenCV camera frame) for both players. */
  setCards(cards: readonly [Pose | null, Pose | null]): void {
    cards.forEach((p, i) => {
      const s = this.slots[i]!
      if (!p) { s.target = null; return }
      const otherPose = cards[i === 0 ? 1 : 0]
      const pos = CV_TO_GL(p.position)
      // Card normal, turned toward the camera (a flipped card's object z points into the table).
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(p.rotation[0], -p.rotation[1], -p.rotation[2], p.rotation[3]))
      if (n.dot(pos.clone().negate()) < 0) n.negate()
      // A camera looking straight down would only see the tops of the monsters. Lean each monster back toward
      // the bottom of the screen (like a paper figure) and turn it three-quarters toward its opponent.
      n.normalize()
      const screenUp = new THREE.Vector3(0, 1, 0)
      const planeUp = screenUp.clone().sub(n.clone().multiplyScalar(screenUp.dot(n)))
      const lean = planeUp.lengthSq() > 1e-8 ? planeUp.normalize() : new THREE.Vector3(0, 1, 0)
      const up = n.clone().multiplyScalar(Math.cos(LEAN)).add(lean.multiplyScalar(Math.sin(LEAN))).normalize()
      const toCam = pos.clone().negate().normalize()
      const toOther = otherPose ? CV_TO_GL(otherPose.position).sub(pos).normalize() : new THREE.Vector3()
      let fwd = toCam.multiplyScalar(0.75).add(toOther.multiplyScalar(0.65))
      fwd.sub(up.clone().multiplyScalar(fwd.dot(up)))
      if (fwd.lengthSq() < 1e-10) fwd = new THREE.Vector3(0, 0, 1).sub(up.clone().multiplyScalar(up.z))
      fwd.normalize()
      const right = new THREE.Vector3().crossVectors(up, fwd).normalize()
      s.target = new THREE.Matrix4().makeBasis(right, up, fwd).setPosition(pos)
    })
  }

  play(player: 0 | 1, action: Action): void { this.slots[player]!.monster?.play(action) }

  burst(player: 0 | 1, color: number): void {
    const s = this.slots[player]!
    if (!s.group.visible || !s.monster) return
    this.bursts.spawn(new THREE.Vector3(0, s.monster.height * 0.6 * MONSTER_SCALE, 0).applyMatrix4(s.group.matrix), color)
  }

  /** Screen position (px, in canvas CSS pixels) of the point above a monster's head. */
  headScreen(player: 0 | 1): { x: number; y: number } | null {
    const s = this.slots[player]!
    if (!s.group.visible || !s.monster) return null
    const v = new THREE.Vector3(0, s.monster.height * MONSTER_SCALE + 0.012, 0).applyMatrix4(s.group.matrix).project(this.camera)
    const r = this.canvas.getBoundingClientRect()
    return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height }
  }

  frame(dt: number, reducedMotion: boolean): void {
    this.time += dt
    for (const s of this.slots) {
      if (s.target) {
        s.seen = Math.min(1, s.seen + dt * 6)
        // Display smoothing toward the latest tracked pose.
        const p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), sc = new THREE.Vector3()
        const p1 = new THREE.Vector3(), q1 = new THREE.Quaternion()
        s.group.matrix.decompose(p0, q0, sc)
        s.target.decompose(p1, q1, sc)
        const k = s.group.visible ? Math.min(1, dt * 18) : 1
        p0.lerp(p1, k); q0.slerp(q1, k)
        s.group.matrix.compose(p0, q0, new THREE.Vector3(1, 1, 1))
        s.group.matrixWorldNeedsUpdate = true
        s.group.visible = !!s.monster
      } else {
        s.seen = Math.max(0, s.seen - dt * 4)
        if (s.seen === 0) s.group.visible = false
      }
      s.monster?.update(dt, reducedMotion ? 0 : this.time)
      s.decor.update(reducedMotion ? 0 : this.time)
    }
    this.bursts.update(dt)
    this.renderer.render(this.scene, this.camera)
  }
}
