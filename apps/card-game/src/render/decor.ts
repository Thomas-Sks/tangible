import * as THREE from "three"

const mat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra })

function tombstone(): THREE.Group {
  const g = new THREE.Group()
  const stone = mat(0x6d6a78)
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.006), stone)
  slab.position.y = 0.013
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 20, 1, false, 0, Math.PI), stone)
  top.rotation.set(Math.PI / 2, 0, Math.PI / 2)
  top.position.y = 0.026
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.012, 0.001), mat(0x3a3742))
  cross.position.set(0, 0.018, 0.0032)
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.003, 0.001), mat(0x3a3742))
  arm.position.set(0, 0.021, 0.0032)
  const moss = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), mat(0x3f6b2a))
  moss.scale.set(1.6, 0.4, 1)
  moss.position.set(-0.008, 0.001, 0.003)
  g.add(slab, top, cross, arm, moss)
  g.rotation.z = (Math.random() - 0.5) * 0.25
  return g
}

function miniPumpkin(size: number): THREE.Group {
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 10), mat(0xff7a1a, { roughness: 0.5, emissive: 0x3a1200 }))
  body.scale.y = 0.8
  body.position.y = size * 0.8
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.12, size * 0.18, size * 0.5, 6), mat(0x4b3b1a))
  stem.position.y = size * 1.6
  g.add(body, stem)
  return g
}

function candle(): { group: THREE.Group; flame: THREE.Mesh; light: THREE.PointLight } {
  const group = new THREE.Group()
  const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.003, 0.014, 10), mat(0xf1e6c8))
  wax.position.y = 0.007
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.0018, 0.006, 8), new THREE.MeshBasicMaterial({ color: 0xffc04a }))
  flame.position.y = 0.0175
  const light = new THREE.PointLight(0xff9a3a, 0.004, 0.12)
  light.position.y = 0.02
  group.add(wax, flame, light)
  return { group, flame, light }
}

function bone(): THREE.Group {
  const g = new THREE.Group()
  const m = mat(0xe8e0cc)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.014, 6), m)
  shaft.rotation.z = Math.PI / 2
  g.add(shaft)
  for (const x of [-0.007, 0.007]) for (const z of [-0.0013, 0.0013]) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 8, 6), m)
    k.position.set(x, 0, z)
    g.add(k)
  }
  g.position.y = 0.0015
  return g
}

/** A little graveyard around each monster, in the card's frame (x right, y up, z toward the viewer). */
export class Graveyard {
  readonly root = new THREE.Group()
  private readonly flames: Array<{ flame: THREE.Mesh; light: THREE.PointLight; seed: number }> = []
  private readonly mist: THREE.Mesh
  constructor(accent: number) {
    const place = (o: THREE.Object3D, x: number, z: number, rotY = 0) => { o.position.x = x; o.position.z = z; o.rotation.y = rotY; this.root.add(o) }
    place(tombstone(), -0.05, -0.045, 0.3)
    place(tombstone(), 0.052, -0.04, -0.35)
    place(miniPumpkin(0.007), -0.06, 0.02)
    place(miniPumpkin(0.005), 0.062, 0.028)
    place(miniPumpkin(0.004), 0.045, -0.062)
    place(bone(), -0.03, 0.055, 0.8)
    for (const [x, z] of [[-0.035, -0.06], [0.07, -0.005]] as const) {
      const c = candle()
      place(c.group, x, z)
      this.flames.push({ flame: c.flame, light: c.light, seed: Math.random() * 10 })
    }
    // Glowing ground mist in the player's colour.
    const c = document.createElement("canvas")
    c.width = c.height = 128
    const g = c.getContext("2d")!
    const col = new THREE.Color(accent)
    const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64)
    grad.addColorStop(0, `rgba(${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0},0.45)`)
    grad.addColorStop(1, "rgba(0,0,0,0)")
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
    this.mist = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    this.mist.rotation.x = -Math.PI / 2
    this.mist.position.y = 0.0008
    this.root.add(this.mist)
  }
  update(time: number): void {
    for (const f of this.flames) {
      const k = 0.8 + 0.2 * Math.sin(time * 17 + f.seed) * Math.sin(time * 5.3 + f.seed)
      f.flame.scale.set(1, k, 1)
      f.light.intensity = 0.004 * k
    }
    this.mist.rotation.z = time * 0.08
    this.mist.scale.setScalar(1 + 0.05 * Math.sin(time * 0.9))
  }
}
