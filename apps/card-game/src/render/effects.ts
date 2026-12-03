import * as THREE from "three"

/** Pooled particle bursts (hits, knock-outs). */
export class Bursts {
  private readonly count = 240
  private readonly pos = new Float32Array(this.count * 3)
  private readonly col = new Float32Array(this.count * 3)
  private readonly vel = new Float32Array(this.count * 3)
  private readonly life = new Float32Array(this.count)
  private next = 0
  readonly points: THREE.Points
  constructor() {
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3))
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3))
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.007, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.points.frustumCulled = false
  }
  spawn(at: THREE.Vector3, color: number, n = 40): void {
    const c = new THREE.Color(color)
    for (let k = 0; k < n; k++) {
      const i = this.next
      this.next = (this.next + 1) % this.count
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(0.05 + Math.random() * 0.08)
      this.pos.set([at.x, at.y, at.z], i * 3)
      this.vel.set([dir.x, dir.y, dir.z], i * 3)
      this.col.set([c.r, c.g, c.b], i * 3)
      this.life[i] = 0.6 + Math.random() * 0.4
    }
  }
  update(dt: number): void {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i]! <= 0) { this.pos[i * 3 + 1] = -1e3; continue }
      this.life[i]! -= dt
      this.vel[i * 3 + 1]! -= 0.12 * dt
      for (let a = 0; a < 3; a++) this.pos[i * 3 + a]! += this.vel[i * 3 + a]! * dt
      const fade = Math.max(0, this.life[i]!)
      for (let a = 0; a < 3; a++) this.col[i * 3 + a]! *= 0.985 + 0.015 * fade
    }
    this.points.geometry.attributes.position!.needsUpdate = true
    this.points.geometry.attributes.color!.needsUpdate = true
  }
}
