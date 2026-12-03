import * as THREE from "three"

/** A monster model: geometry built in code (no downloaded assets) plus code-driven animation. */
export type Action = "strike" | "hit" | "ko" | "revive" | "summon"

export interface MonsterView {
  readonly root: THREE.Group
  /** Head height in metres, for labels and effects. */
  readonly height: number
  shield(on: boolean): void
  doubt(on: boolean): void
  play(action: Action): void
  update(dt: number, time: number): void
}

const H = 0.07 // overall height, metres

function std(color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...extra })
}

function questionMark(): THREE.Sprite {
  const c = document.createElement("canvas")
  c.width = c.height = 128
  const g = c.getContext("2d")!
  g.font = "bold 110px system-ui, sans-serif"
  g.textAlign = "center"; g.textBaseline = "middle"
  g.lineWidth = 10; g.strokeStyle = "#1b1030"; g.strokeText("?", 64, 70)
  g.fillStyle = "#ffe066"; g.fillText("?", 64, 70)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }))
  s.scale.setScalar(0.03)
  s.visible = false
  return s
}

function contactShadow(radius: number): THREE.Mesh {
  const c = document.createElement("canvas")
  c.width = c.height = 64
  const g = c.getContext("2d")!
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32)
  grad.addColorStop(0, "rgba(0,0,0,0.55)"); grad.addColorStop(1, "rgba(0,0,0,0)")
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.0005
  return m
}

function shieldBubble(radius: number, color: number): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 color; uniform float time; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.5); float pulse = 0.75 + 0.25*sin(time*6.0); gl_FragColor = vec4(color * f * pulse, f * 0.9); }`,
  })
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat)
  m.position.y = radius * 0.8
  m.visible = false
  return m
}

/** Shared animation logic; each monster supplies its body and an optional idle function. */
class Animated implements MonsterView {
  readonly root = new THREE.Group()
  readonly body = new THREE.Group()
  private readonly bubble: THREE.Mesh
  private readonly mark = questionMark()
  private readonly materials: THREE.MeshStandardMaterial[] = []
  private action: { name: Action; t0: number } | null = null
  private time = 0
  private knocked = false
  constructor(readonly height: number, shieldColor: number, private readonly idle: (body: THREE.Group, t: number, dt: number) => void) {
    this.bubble = shieldBubble(height * 0.75, shieldColor)
    this.mark.position.y = height + 0.02
    this.root.add(contactShadow(height * 0.45), this.body, this.bubble, this.mark)
  }
  collectMaterials(): void {
    this.body.traverse((o) => {
      const m = (o as THREE.Mesh).material
      if (m instanceof THREE.MeshStandardMaterial) this.materials.push(m)
    })
    for (const m of this.materials) m.userData.emissive0 = m.emissive.clone()
  }
  shield(on: boolean): void { this.bubble.visible = on }
  doubt(on: boolean): void { this.mark.visible = on }
  play(name: Action): void {
    if (name === "revive") { this.knocked = false; this.action = { name: "summon", t0: this.time }; return }
    this.action = { name, t0: this.time }
    if (name === "ko") this.knocked = true
  }
  update(dt: number, time: number): void {
    this.time = time
    ;(this.bubble.material as THREE.ShaderMaterial).uniforms.time!.value = time
    const b = this.body
    b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); b.scale.setScalar(1)
    for (const m of this.materials) m.emissive.copy(m.userData.emissive0 as THREE.Color)
    this.idle(b, time, dt)
    const a = this.action
    if (!a) { if (this.knocked) this.koPose(1); return }
    const u = (time - a.t0) / ({ strike: 0.45, hit: 0.4, ko: 1.2, summon: 0.6, revive: 0.6 } as const)[a.name]
    if (u >= 1) { this.action = null; if (this.knocked) this.koPose(1); return }
    if (a.name === "strike") { b.position.z += 0.04 * Math.sin(Math.PI * u); b.rotation.x += 0.5 * Math.sin(Math.PI * u) }
    if (a.name === "hit") {
      const k = Math.sin(Math.PI * u)
      b.scale.set(1 + 0.18 * k, 1 - 0.25 * k, 1 + 0.18 * k)
      b.position.z -= 0.012 * k
      for (const m of this.materials) m.emissive.lerp(new THREE.Color(0xff2a2a), k * 0.8)
    }
    if (a.name === "summon") { const e = 1 - Math.pow(1 - u, 3); b.scale.setScalar(Math.max(0.01, e)); b.rotation.y += (1 - e) * Math.PI * 2 }
    if (a.name === "ko") this.koPose(u)
  }
  private koPose(u: number): void {
    const e = Math.min(1, u)
    this.body.rotation.z = (Math.PI / 2) * e
    this.body.position.y = -0.01 * e
    this.body.scale.multiplyScalar(1 - 0.35 * e)
  }
}

// ---- Pumpkin King ---------------------------------------------------------------------------

export function pumpkinKing(): MonsterView {
  let light!: THREE.PointLight
  const m = new Animated(H, 0xffb347, (b, t) => {
    b.position.y = 0.002 * Math.sin(t * 2.2)
    b.rotation.y = 0.08 * Math.sin(t * 1.3)
    light.intensity = 0.02 + 0.012 * Math.sin(t * 23) * Math.sin(t * 7.3)
  })
  const R = 0.026
  const geo = new THREE.SphereGeometry(R, 48, 24)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const phi = Math.atan2(v.z, v.x)
    v.x *= 1.15 + 0.07 * Math.cos(10 * phi); v.z *= 1.15 + 0.07 * Math.cos(10 * phi); v.y *= 0.85
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  const pumpkin = new THREE.Mesh(geo, std(0xff7a1a, { roughness: 0.45, emissive: 0x2a0d00 }))
  pumpkin.position.y = R * 0.9
  const glow = std(0xffd23f, { emissive: 0xffc23a, emissiveIntensity: 2 })
  const tri = (x: number, y: number, s: number, flip = false) => {
    const sh = new THREE.Shape()
    if (flip) { sh.moveTo(-s, s * 0.4); sh.lineTo(s, s * 0.4); sh.lineTo(0, -s * 0.8) }
    else { sh.moveTo(-s, -s * 0.5); sh.lineTo(s, -s * 0.5); sh.lineTo(0, s * 0.8) }
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(sh), glow)
    mesh.position.set(x, R * 0.9 + y, R * 1.12)
    return mesh
  }
  const mouth = new THREE.Shape()
  mouth.moveTo(-0.016, 0.003)
  for (let i = 0; i <= 6; i++) mouth.lineTo(-0.016 + (i * 0.032) / 6, i % 2 ? -0.001 : 0.004)
  mouth.quadraticCurveTo(0, -0.016, -0.016, 0.003)
  const mouthMesh = new THREE.Mesh(new THREE.ShapeGeometry(mouth), glow)
  mouthMesh.position.set(0, R * 0.9 - 0.008, R * 1.08)
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.004, 0.012, 8), std(0x4b3b1a))
  stem.position.y = R * 0.9 + R * 0.85 + 0.004
  stem.rotation.z = 0.25
  const crown = new THREE.Group()
  const gold = std(0xffd700, { metalness: 0.8, roughness: 0.25 })
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.003, 0.009, 6), gold)
    const a = (i / 5) * Math.PI * 2
    spike.position.set(Math.cos(a) * 0.009, 0, Math.sin(a) * 0.009)
    crown.add(spike)
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.0015, 6, 20), gold)
  band.rotation.x = Math.PI / 2
  band.position.y = -0.004
  crown.add(band)
  crown.position.y = R * 0.9 + R * 0.85 + 0.002
  light = new THREE.PointLight(0xff9a2e, 0.02, 0.15)
  light.position.set(0, R * 0.9, R * 0.6)
  m.body.add(pumpkin, tri(-0.009, 0.007, 0.005), tri(0.009, 0.007, 0.005), tri(0, 0, 0.003, true), mouthMesh, stem, crown, light)
  m.collectMaterials()
  return m
}

// ---- Wisp (ghost) ---------------------------------------------------------------------------

export function wisp(): MonsterView {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 20; i++) {
    const u = i / 20
    const y = H * (1 - u)
    const r = u < 0.35 ? Math.sin((u / 0.35) * (Math.PI / 2)) * 0.02 : 0.02 + (u - 0.35) * 0.012
    pts.push(new THREE.Vector2(Math.max(0.0005, r), y))
  }
  const geo = new THREE.LatheGeometry(pts, 40)
  const base = Float32Array.from((geo.attributes.position as THREE.BufferAttribute).array as Float32Array)
  const sheet = new THREE.Mesh(geo, std(0xf4f1ff, { transparent: true, opacity: 0.85, emissive: 0x6f5bd6, emissiveIntensity: 0.35, side: THREE.DoubleSide }))
  const eye = std(0x140a24, { emissive: 0x7cf9ff, emissiveIntensity: 0.6 })
  const mkEye = (x: number) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 12, 8), eye); e.scale.set(1, 1.5, 0.6); e.position.set(x, H * 0.78, 0.0175); return e }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.003, 0.0012, 6, 12), eye)
  mouth.position.set(0, H * 0.66, 0.019)
  const m = new Animated(H, 0x7cf9ff, (b, t) => {
    b.position.y = 0.012 + 0.005 * Math.sin(t * 2.6)
    b.rotation.z = 0.06 * Math.sin(t * 1.7)
    const p = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const y = base[i * 3 + 1]!
      if (y > H * 0.3) continue
      const x = base[i * 3]!, z = base[i * 3 + 2]!
      const a = Math.atan2(z, x)
      p.setY(i, y + 0.004 * Math.sin(a * 6 + t * 5) * (1 - y / (H * 0.3)))
    }
    p.needsUpdate = true
  })
  m.body.add(sheet, mkEye(-0.007), mkEye(0.007), mouth)
  m.collectMaterials()
  return m
}

// ---- Mummy ----------------------------------------------------------------------------------

export function mummy(): MonsterView {
  const linen = std(0xd9cba3, { roughness: 0.9 })
  const linenDark = std(0xb8a77d, { roughness: 0.95 })
  const ribbons: THREE.Mesh[] = []
  const m = new Animated(H, 0xf0e6c8, (b, t) => {
    b.position.y = 0.0015 * Math.abs(Math.sin(t * 2))
    b.rotation.z = 0.05 * Math.sin(t * 2)
    ribbons.forEach((r, i) => { r.rotation.x = 0.4 + 0.3 * Math.sin(t * 3 + i) })
  })
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.03, 8, 16), linen)
  torso.position.y = 0.031
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), linen)
  head.position.y = 0.06
  m.body.add(torso, head)
  for (let i = 0; i < 9; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.0145 - (i > 6 ? 0.003 : 0), 0.0016, 6, 24), i % 2 ? linen : linenDark)
    band.rotation.x = Math.PI / 2 + (i % 3 - 1) * 0.25
    band.position.y = 0.012 + i * 0.0058
    m.body.add(band)
  }
  const glowEye = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 10, 8), std(0x111111, { emissive: 0xb6ff3b, emissiveIntensity: 2 }))
  glowEye.position.set(0.004, 0.062, 0.0105)
  const arm = (x: number) => { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.004, 0.022, 6, 8), linen); a.rotation.x = Math.PI / 2.3; a.position.set(x, 0.042, 0.014); return a }
  for (let i = 0; i < 2; i++) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(0.004, 0.02), new THREE.MeshStandardMaterial({ color: 0xd9cba3, side: THREE.DoubleSide, roughness: 1 }))
    r.position.set(i ? -0.012 : 0.013, 0.03 + i * 0.012, -0.004)
    ribbons.push(r)
    m.body.add(r)
  }
  m.body.add(glowEye, arm(-0.016), arm(0.016))
  m.collectMaterials()
  return m
}

// ---- Hex Witch ------------------------------------------------------------------------------

export function hexWitch(): MonsterView {
  const sparks = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(24 * 3), 3)),
    new THREE.PointsMaterial({ color: 0x7dff6b, size: 0.003, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  let broom!: THREE.Group
  const m = new Animated(H, 0x7dff6b, (b, t) => {
    b.position.y = 0.002 * Math.sin(t * 2)
    broom.position.y = 0.02 + 0.004 * Math.sin(t * 3)
    broom.rotation.z = 0.15 * Math.sin(t * 1.5)
    const p = sparks.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const a = t * 2 + (i / p.count) * Math.PI * 2
      p.setXYZ(i, Math.cos(a) * 0.026, 0.03 + 0.02 * Math.sin(a * 3 + i), Math.sin(a) * 0.026)
    }
    p.needsUpdate = true
  })
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.045, 24, 1, true), std(0x3b1466, { side: THREE.DoubleSide }))
  cloak.position.y = 0.0225
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 16, 12), std(0x8fd16a))
  head.position.y = 0.05
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.0025, 0.009, 8), std(0x7cbf58))
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.049, 0.013)
  const eyes = std(0x111111, { emissive: 0xffe066, emissiveIntensity: 1.5 })
  const eye = (x: number) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 8, 6), eyes); e.position.set(x, 0.053, 0.0095); return e }
  const hatMat = std(0x16101f, { roughness: 0.5 })
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.0015, 32), hatMat)
  brim.position.y = 0.058
  const cone1 = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.011, 0.016, 16), hatMat)
  cone1.position.y = 0.066
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.014, 16), hatMat)
  tip.position.set(0.004, 0.079, 0); tip.rotation.z = -0.6
  const bandHat = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.0012, 6, 24), std(0x7dff6b, { emissive: 0x2c6b22 }))
  bandHat.rotation.x = Math.PI / 2; bandHat.position.y = 0.06
  broom = new THREE.Group()
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.05, 6), std(0x6b4423))
  stick.rotation.z = Math.PI / 2
  const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.014, 10), std(0xc9a24a))
  bristles.rotation.z = Math.PI / 2; bristles.position.x = 0.03
  broom.add(stick, bristles)
  broom.position.set(0, 0.02, -0.018)
  m.body.add(cloak, head, nose, eye(-0.004), eye(0.004), brim, cone1, tip, bandHat, broom, sparks)
  m.collectMaterials()
  return m
}

export const MONSTER_BUILDERS: ReadonlyArray<() => MonsterView> = [pumpkinKing, wisp, mummy, hexWitch]
