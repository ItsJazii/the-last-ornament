import { prop } from './props'
import * as T from 'three'
import { Game, climb, treeZ, smooth, summit, boost, jump, gravity } from './game'
import { v, mesh, put, group, brass, iron, wood, mat, texture, cyl, tube, batch, glow, shade } from './geo'
import { gift } from './rail'

let seed = 149
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
function radius(y: number) {
  return 0.627 - 0.318 * y
}
// Sample the fixed-step game analytically. Repeated draws, scrubbing and
// restarting a checkpoint never integrate a second kick into a spring.
class Draft {
  foot = v()
  body = v()
  time = 0
  landing = 0
  release = 0

  sample(g: Game) {
    this.time = g.time
    this.foot.copy(g.pad)
    this.body.copy(g.position)
    this.body.y += 0.083
    this.landing = g.landingHold > 0 && !g.retry ? 0.3 - g.landingHold : -1
    this.release =
      !g.grounded && g.mode === 'climb'
        ? ((g.pad.kind === 'drum' || g.pad.kind === 'rest' ? boost : jump) - g.vy) / gravity
        : -1
  }

  // A pressure pulse at the drum and the recoil when it throws Pip clear.
  // Propagation delay, decay and frequency differ with distance and mass.
  impulse(point: T.Vector3, frequency: number) {
    const distance = point.distanceTo(this.foot)
    if (distance >= 0.52) return 0
    const delay = distance * 0.17
    const hit = this.landing - delay
    const lift = this.release - delay
    const impact =
      hit > 0 ? Math.sin(frequency * hit) * Math.exp(-5 * hit) * smooth((0.3 - this.landing) / 0.13) : 0
    const recoil =
      lift > 0 ? Math.sin(frequency * lift) * Math.exp(-3.8 * lift) * smooth((0.72 - this.release) / 0.24) : 0
    return smooth(1 - distance / 0.52) * (impact - 0.67 * recoil)
  }

  // Wire tension distributes a local tug across neighbouring clips.
  wire(point: T.Vector3, out: T.Vector3) {
    const wind = this.wind(point, 0)
    const pulse = this.impulse(point, 18)
    const brush = smooth(1 - point.distanceTo(this.body) / 0.23)
    out.set(0.0017 * wind, -0.008 * pulse - 0.004 * brush, 0.0011 * wind)
    if (brush > 0) out.addScaledVector(away.subVectors(point, this.body), brush * 0.18)
  }

  wind(point: T.Vector3, phase: number) {
    const wave = this.time * 1.61 - point.x * 3.1 - point.y * 2.4 + point.z * 1.7
    return (
      Math.sin(wave) * (0.52 + 0.28 * Math.sin(wave * 0.41 + point.y)) + 0.23 * Math.sin(2.39 * wave + phase)
    )
  }
}

class Bough {
  tip: T.Vector3
  offset = v()
  phase: number
  flutter = 0

  constructor(tip: T.Vector3) {
    this.tip = tip
    this.phase = 37 * tip.x + 18 * tip.z - 11 * tip.y
  }

  flex(draft: Draft, stiffness = 1) {
    const wind = draft.wind(this.tip, this.phase)
    const kick = draft.impulse(this.tip, 23 + 5 * Math.sin(this.phase))
    const distance = this.tip.distanceTo(draft.body)
    const brush = smooth(1 - distance / 0.205)
    this.offset.set(
      0.004 * wind,
      0.0018 * wind - 0.036 * kick - 0.009 * brush,
      0.002 * wind + 0.004 * kick * Math.sin(this.phase),
    )
    if (brush > 0) this.offset.addScaledVector(away.subVectors(this.tip, draft.body), brush * 0.56)
    this.offset.multiplyScalar(stiffness)
    this.flutter = 0.0012 * Math.sin(this.phase + 7.3 * draft.time) * wind + kick * 0.005
  }
}
const away = v()

// Keep the root pinned and bend progressively toward the tip. The vertex
// order is retained by batch() within a material, including tube seams.
function flexBuffer(geometry: T.BufferGeometry) {
  const position = geometry.getAttribute('position') as T.BufferAttribute
  const rest = position.array.slice()
  position.setUsage(T.DynamicDrawUsage)
  return (i: number, branch: Bough, weight: number, flutter = 0) => {
    const k = 3 * i
    position.setXYZ(
      i,
      rest[k] + weight * branch.offset.x,
      rest[k + 1] + weight * branch.offset.y + flutter,
      rest[k + 2] + weight * branch.offset.z,
    )
  }
}

// The crossed sprays share one mipmapped cutout. Close branches have solid needles too.
function canopy(scene: T.Scene) {
  const m = mat(0xa7ab70)
  m.map = texture('sprig.png')
  m.alphaTest = 0.46
  m.side = T.DoubleSide
  const plane = new T.PlaneGeometry(1, 1)
  const sprays = put(scene, new T.InstancedMesh(plane, m, 5000))
  const obj = new T.Object3D()
  const dummy = new T.Object3D()
  const branches: Bough[] = []
  let count = 0
  const trunk = group(scene)
  const trunkHeight = summit.y - 0.024
  cyl(trunk, wood, 0, trunkHeight / 2, treeZ, 0.016, trunkHeight, 0.07)
  for (let j = 0; j < 24; j++) {
    const h = 0.238 + j * 0.067
    for (let i = 0; i < 13; i++) {
      const a = i * 0.483 + j * 2.45 + random() * 0.24
      const length = radius(h) * (0.73 + random() * 0.24)
      const tip = v(Math.cos(a) * length, h + (random() - 0.65) * 0.076, treeZ + Math.sin(a) * length)
      const base = v(0, h + 0.066, treeZ)
      const middle = base.clone().lerp(tip, 0.65)
      middle.y -= 0.062
      branches.push(new Bough(tip))
      tube(trunk, wood, [base, middle, tip], 0.006, 5, 4)
      for (let k = 0; k < 7; k++) {
        const dir = a + (random() - 0.5) * 0.65
        const t = 0.12 + (0.88 * k) / 6
        obj.position.lerpVectors(base, tip, t)
        obj.position.y -= Math.sin(t * Math.PI) * 0.07
        obj.rotation.set(0, -dir, random() * 0.86 - 0.29, 'YXZ')
        const size = Math.min(0.285, length * 0.49) * (0.72 + random() * 0.35)
        obj.scale.set(size, size * 0.59, size * 0.61)
        obj.updateMatrix()
        for (const roll of [-0.5, 1.08]) {
          dummy.rotation.x = roll + random() * 0.42
          dummy.updateMatrix()
          sprays.setMatrixAt(count, new T.Matrix4().multiplyMatrices(obj.matrix, dummy.matrix))
          sprays.setColorAt(count, new T.Color().setScalar(0.23 + 0.97 * t ** 2))
          count++
        }
      }
    }
  }
  batch(trunk)
  trunk.traverse((o) => (o.castShadow = false))
  sprays.count = count
  sprays.receiveShadow = true

  // Resolve overlapping needle cutouts before shading the room and branches.
  // Share the same geometry and instance transforms for identical depth values.
  const depth = new T.InstancedMesh(
    plane,
    new T.MeshBasicMaterial({ map: m.map, alphaTest: m.alphaTest, side: m.side, colorWrite: false }),
    count,
  )
  depth.instanceMatrix = sprays.instanceMatrix
  depth.renderOrder = -2
  scene.add(depth)
  const stems = (trunk.children[0] as T.Mesh).geometry
  const bend = flexBuffer(stems)
  const matrices = sprays.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const bind = matrices.array.slice()
  const trunkVertices = stems.attributes.position.count - branches.length * 30
  return (draft: Draft) => {
    let index = trunkVertices
    let matrix = 12
    for (const branch of branches) {
      branch.flex(draft)
      // Six five-vertex tube rings, followed by seven pairs of crossed sprays.
      for (let j = 0; j <= 5; j++) {
        const weight = (j / 5) ** 2
        for (let k = 0; k < 5; k++) bend(index++, branch, weight)
      }
      for (let j = 0; j < 7; j++) {
        const weight = (0.12 + (0.88 * j) / 6) ** 2
        for (let k = 0; k < 2; k++, matrix += 16) {
          matrices.array[matrix] = bind[matrix] + branch.offset.x * weight
          matrices.array[matrix + 1] = bind[matrix + 1] + (branch.offset.y + branch.flutter) * weight
          matrices.array[matrix + 2] = bind[matrix + 2] + branch.offset.z * weight
        }
      }
    }
    stems.attributes.position.needsUpdate = matrices.needsUpdate = true
  }
}
function needles(scene: T.Scene) {
  const p = [],
    colors = []
  const twigs = group(scene)
  const branches: Bough[] = []
  const stems: { branch: Bough; weights: number[] }[] = []
  const bark = wood.clone()
  bark.color.set(0x906741)
  bark.bumpMap = texture('oak', 3, 1)
  bark.bumpScale = 0.0014
  for (const pad of climb.filter((q) => q.kind === 'drum')) {
    const dir = v(pad.x, 0, pad.z - treeZ).normalize()
    const right = v(dir.z, 0, -dir.x)
    const tip = v(pad.x, pad.y + 0.065, pad.z).addScaledVector(dir, -0.139)
    // A second branch cradles the lower hoop. All the small sprays
    // meet a woody stem, including the ones below the drum.
    const heel = v(pad.x, pad.y - 0.101, pad.z)
    const crotch = heel.clone().addScaledVector(dir, -0.22)
    crotch.y -= 0.032
    const cradle = new Bough(heel)
    // The middle can flex, but pin both the trunk and the drum rim.
    stems.push({
      branch: cradle,
      weights: Array.from(
        { length: 15 * 9 },
        (_, i) => 0.48 * Math.sin(Math.PI * Math.min(1, Math.floor(i / 9) / 12)),
      ),
    })
    tube(
      twigs,
      bark,
      [v(0, pad.y - 0.18, treeZ), crotch, heel, heel.clone().addScaledVector(dir, 0.062)],
      0.011,
      14,
      8,
    )
    for (let i = 0; i < 16; i++) {
      const a = tip.clone().addScaledVector(dir, -0.008 * i)
      const b = a
        .clone()
        .addScaledVector(dir, 0.026)
        .addScaledVector(right, (i % 2 ? 1 : -1) * (0.099 + random() * 0.044))
      if (i >= 8) {
        a.copy(heel).addScaledVector(dir, -0.022 * (i - 8))
        a.y -= 0.005 * (i - 8)
        b.addScaledVector(dir, 0.15)
        b.y = a.y - 0.027
      }
      b.y += random() * 0.039
      const twig = tube(
        twigs,
        bark,
        [
          a,
          a
            .clone()
            .lerp(b, 0.5)
            .add(v(0, -0.009, 0)),
          b,
        ],
        0.0031,
        5,
        6,
      )
      const branch = new Bough(b)
      branches.push(branch)
      stems.push({ branch, weights: Array.from({ length: 6 * 7 }, (_, i) => (Math.floor(i / 7) / 5) ** 2) })
      twig.castShadow = false
      const along = b.clone().sub(a).normalize()
      for (let j = 0; j < 112; j++) {
        const q = (twig.geometry as T.TubeGeometry).parameters.path.getPoint(j / 112)
        const angle = random() * 6.28
        const spread = v(-along.z, 0, along.x)
          .multiplyScalar(Math.cos(angle))
          .add(v(0, Math.sin(angle), 0))
        const end = q
          .clone()
          .addScaledVector(spread, 0.021 + random() * 0.013)
          .addScaledVector(along, 0.016)
        const w = v().crossVectors(spread, along).normalize().multiplyScalar(0.00143)
        const l = q.clone().sub(w),
          r = q.clone().add(w)
        const top = end.clone().addScaledVector(w, 0.55),
          bottom = end.clone().addScaledVector(w, -0.55)
        p.push(
          ...l.toArray(),
          ...r.toArray(),
          ...top.toArray(),
          ...top.toArray(),
          ...bottom.toArray(),
          ...l.toArray(),
        )
        const c = 0.47 + random() * 0.71
        for (const f of [0.43, 0.43, 1, 1, 1, 0.43]) colors.push(c * f * 0.122, c * f * 0.239, c * f * 0.038)
      }
    }
  }
  batch(twigs)
  twigs.traverse((o) => (o.castShadow = false))
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  mesh(
    scene,
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.43 }),
  )
  const barkMesh = (twigs.children[0] as T.Mesh).geometry
  const flexStem = flexBuffer(barkMesh)
  const flexNeedle = flexBuffer(geometry)
  const weights = Array.from({ length: 112 }, (_, j) => (j / 112) ** 2)
  return (draft: Draft) => {
    let index = 0
    for (const { branch, weights } of stems) {
      branch.flex(draft, 0.86)
      for (const weight of weights) flexStem(index++, branch, weight)
    }
    index = 0
    for (const branch of branches) {
      for (let j = 0; j < weights.length; j++) {
        const weight = weights[j]
        const flutter = branch.flutter * (0.4 + weight) * (0.72 + (0.28 * ((j * 37) % 11)) / 10)
        for (let k = 0; k < 6; k++) flexNeedle(index++, branch, weight, k >= 2 && k <= 4 ? flutter : 0)
      }
    }
    geometry.attributes.position.needsUpdate = barkMesh.attributes.position.needsUpdate = true
  }
}
// Each hanging piece has one suspension point. Bake sockets, cords and
// multipart glass relative to it, then submit one instance array per part.
function hangers(scene: T.Scene) {
  type Mount = { pivot: T.Object3D; local: T.Matrix4 }
  // Each material here identifies one shared shape (socket, glass, cap or cord).
  const pieces = new Map<T.Material, { geometry: T.BufferGeometry; mounts: Mount[] }>()
  const swings: {
    pivot: T.Object3D
    point: T.Vector3
    centre: T.Vector3
    length: number
    phase: number
    mass: number
  }[] = []
  const cap = brass.clone()
  const socket = new T.CylinderGeometry(0.005, 0.006, 0.014, 8)
  const thread = new T.CylinderGeometry(0.0011, 0.0011, 1, 5)
  function suspend(point: T.Vector3, length: number, mass: number) {
    const pivot = new T.Object3D()
    pivot.position.copy(point)
    const centre = point.clone()
    centre.y -= length
    swings.push({ pivot, point, centre, length, mass, phase: centre.x * 17 + centre.y * 22 - centre.z * 31 })
    return pivot
  }
  function mount(pivot: T.Object3D, model: T.Object3D) {
    model.updateMatrixWorld()
    model.traverse((part) => {
      if (!(part instanceof T.Mesh)) return
      if (!pieces.has(part.material)) pieces.set(part.material, { geometry: part.geometry, mounts: [] })
      pieces.get(part.material)!.mounts.push({ pivot, local: part.matrixWorld.clone() })
    })
  }
  function string(point: T.Vector3, drop: number, length: number, mass: number) {
    const pivot = suspend(point, length, mass)
    const line = new T.Mesh(thread, brass)
    line.scale.y = drop
    line.position.y = -drop / 2
    mount(pivot, line)
    return pivot
  }
  function bulb(point: T.Vector3, material: T.Material) {
    const pivot = suspend(point, 0.021, 0.48)
    const lamp = new T.Group()
    mesh(lamp, socket, iron, 0, -0.007)
    prop(lamp, 'bulb', material, v(0, -0.018, 0), v(0.016, 0.033, 0.016)).rotation.z = Math.PI
    mount(pivot, lamp)
    return pivot
  }
  function finish() {
    const batches = Array.from(pieces, ([material, { geometry, mounts }]) => {
      const instances = put(scene, new T.InstancedMesh(geometry, material, mounts.length))
      instances.castShadow = instances.receiveShadow = true
      instances.instanceMatrix.setUsage(T.DynamicDrawUsage)
      return { instances, mounts }
    })
    const matrix = new T.Matrix4()
    return (draft: Draft) => {
      for (const { pivot, point, centre, phase, mass, length } of swings) {
        draft.wire(point, pivot.position)
        pivot.position.add(point)
        const frequency = Math.sqrt(9.81 / length)
        const shove = (1.45 * draft.impulse(centre, frequency)) / mass
        const wind = draft.wind(centre, phase) / mass
        const brush = smooth(1 - centre.distanceTo(draft.body) / (0.095 + length * 0.58))
        const dx = centre.x - draft.body.x
        const dz = centre.z - draft.body.z
        const deflect = brush / Math.max(0.058, Math.hypot(dx, dz))
        // Gravity restores the tilt. Torsion of the fine loop is slower.
        pivot.rotation.set(
          -0.024 * wind - 0.34 * shove * Math.cos(phase) - 0.64 * dz * deflect,
          0.038 * wind + 0.27 * draft.impulse(centre, frequency * 0.71) + 0.22 * brush,
          0.053 * wind + 0.45 * shove * Math.sin(phase) + 0.64 * dx * deflect,
          'ZXY',
        )
        pivot.updateMatrix()
      }
      for (const { instances, mounts } of batches) {
        for (let i = 0; i < mounts.length; i++) {
          const { pivot, local } = mounts[i]
          instances.setMatrixAt(i, matrix.multiplyMatrices(pivot.matrix, local))
        }
        instances.instanceMatrix.needsUpdate = true
      }
    }
  }
  return { string, bulb, mount, finish, cap }
}

// Sample each cable ring once. The same field drives the hanger anchors.
function wireMotion(trim: T.Group) {
  const cables = trim.children.map((part) => {
    const geometry = (part as T.Mesh).geometry
    const position = geometry.getAttribute('position') as T.BufferAttribute
    const ring = (part as T.Mesh).material === brass ? 5 : 6
    const samples = Array.from(
      { length: position.count / ring },
      (_, i) => new Bough(v().fromBufferAttribute(position, i * ring)),
    )
    return { bend: flexBuffer(geometry), samples, position, ring }
  })
  return (draft: Draft) => {
    for (const { bend, samples, position, ring } of cables) {
      let index = 0
      for (const sample of samples) {
        draft.wire(sample.tip, sample.offset)
        for (let j = 0; j < ring; j++) bend(index++, sample, 1)
      }
      position.needsUpdate = true
    }
  }
}

export function fir(scene: T.Scene) {
  seed = 149
  const deepGreen = mat(0x153428, 0.91)
  deepGreen.map = texture('felt', 3)
  const core = group(scene, 0, 0, treeZ)
  prop(core, 'fir', deepGreen, v(0, 0.936, 0), v(0.921, 1.75, 0.938))
  const draft = new Draft()
  const canopyMotion = canopy(scene)
  const needleMotion = needles(scene)
  const rim = put(scene, new T.PointLight(0xffcb82, 0, 0.48), 0, 0, 0)
  const trim = group(scene)
  const ruby = mat(0xaf100a, 0.145, 0.74),
    gold = mat(0xffaf37, 0.16, 0.88)
  for (const metal of [ruby, gold]) {
    metal.name = 'Christmas glass'
    metal.roughnessMap = texture('wear')
    metal.roughnessMap.colorSpace = T.NoColorSpace
    metal.roughness = 0.265
  }
  const wire = mat(0x27251c, 0.49)
  const strands = Array.from({ length: 10 }, () => mat(0x9d6732, 0.32, 0.26))
  const rig = hangers(scene)
  const halos: { sprite: T.Sprite; level: number; pivot: T.Object3D }[] = []
  const path = []
  for (let i = 0; i <= 380; i++) {
    const h = 0.25 + (1.566 * i) / 380,
      theta = i * 0.15
    const r = radius(h) * 0.957
    const x = r * Math.cos(theta),
      z = treeZ + r * Math.sin(theta)
    const y = h + 0.035 * Math.sin(theta * 4)
    path.push(v(x, y, z))
    if (i % 2) continue
    const level = Math.min(8, Math.floor((h - 0.25) * 5.6))
    const k = i % 6 === 0 ? 9 : level
    const pivot = rig.bulb(path[i], strands[k])
    if (i % 4 === 0) halos.push({ sprite: glow(scene, x, y - 0.021, z, 0.101), level: k, pivot })
    if (i % 6 === 0) {
      const a = theta + 0.124
      const u = (r + 0.032) * Math.cos(a),
        w = treeZ + (r + 0.032) * Math.sin(a)
      const size = 0.023 + random() * 0.028
      if (
        climb.some(
          (pad) =>
            Math.abs(y - 0.069 - size - pad.y) < 0.13 &&
            Math.hypot(pad.x - u, pad.z - w) < pad.w / 2 + size + 0.026,
        )
      )
        continue
      const hook = v(u, y - 0.003, w)
      tube(trim, brass, [path[i], hook], 0.0011, 2, 4)
      const length = 0.057 + size * 1.26
      const hanger = rig.string(hook, 0.06, length, 0.63 + 8 * size)
      const glass = i % 18 === 0 ? gold : ruby
      const model = prop(
        new T.Group(),
        'bauble',
        (_, h) => (h > 0.26 ? rig.cap : glass),
        v(0, -length, 0),
        v(size * 2, size * 2.68, size * 2),
      )
      rig.mount(hanger, model)
    }
  }
  tube(trim, wire, path, 0.0024, 880, 5)
  for (const [name, y, angle] of [
    ['horse', 0.819, 1.22],
    ['lantern', 1.244, -0.41],
  ] as const) {
    const r = radius(y) + 0.016
    const x = r * Math.cos(angle),
      z = treeZ + r * Math.sin(angle)
    const hook = v(x, y + 0.034, z)
    tube(trim, brass, [v(x * 0.84, y + 0.04, treeZ + (z - treeZ) * 0.84), hook], 0.0012, 3, 4)
    const pivot = rig.string(hook, 0.055, 0.112, name === 'horse' ? 1.1 : 1.39)
    scene.add(pivot)
    prop(
      pivot,
      name,
      (_, height) => (height > 0.354 ? brass : wood),
      v(0, -0.112, 0),
      v(name === 'horse' ? 0.036 : 0.083, 0.122, 0.11),
    ).rotation.y = -angle
  }
  batch(trim)
  const swing = rig.finish()
  const flexWire = wireMotion(trim)
  const lights = Array.from({ length: 4 }, (_, i) => {
    const a = i * 1.9 + 0.32,
      y = 0.41 + 0.37 * i
    return put(
      scene,
      new T.PointLight(0xffa43e, 0.04, 0.67),
      radius(y) * Math.cos(a),
      y,
      treeZ + radius(y) * Math.sin(a),
    )
  })
  const gifts = group(scene)
  const bows: Bough[] = []
  for (let i = 0; i < 14; i++) {
    const a = 0.967 + i * 0.351
    const r = 0.5 + 0.167 * random()
    const w = 0.143 + random() * 0.071
    const x = r * Math.cos(a),
      z = treeZ + r * Math.sin(a)
    if (climb.slice(1, 3).some((q) => Math.hypot(q.x - x, q.z - z) < 0.268)) continue
    const y = 0.09 + random() * 0.19
    bows.push(new Bough(v(x, y, z)))
    gift(gifts, { kind: 'gift', x, y, z, w, d: w, note: -1 }, i, true).rotation.y = a * 0.35
  }
  // Record the free loops above each lid before merging the paper batches.
  const loops = new Map<T.Material, { index: number; bow: Bough; weight: number }[]>()
  const counts = new Map<T.Material, number>()
  gifts.updateMatrixWorld()
  gifts.children.forEach((parcel, i) => {
    const bow = bows[i]
    parcel.traverse((part) => {
      if (!(part instanceof T.Mesh)) return
      const position = part.geometry.attributes.position
      const start = counts.get(part.material) ?? 0
      counts.set(part.material, start + position.count)
      const point = v()
      for (let j = 0; j < position.count; j++) {
        point.fromBufferAttribute(position, j).applyMatrix4(part.matrixWorld)
        const weight = smooth((point.y - bow.tip.y) / 0.029)
        if (!weight) continue
        if (!loops.has(part.material)) loops.set(part.material, [])
        loops.get(part.material)!.push({ index: start + j, bow, weight })
      }
    })
  })
  batch(gifts)
  const ribbons = gifts.children.flatMap((part) => {
    const { geometry, material } = part as T.Mesh<T.BufferGeometry, T.Material>
    const vertices = loops.get(material)
    return vertices ? [{ vertices, geometry, bend: flexBuffer(geometry) }] : []
  })
  shade(scene, 0, 0.004, treeZ, 2, 2)
  const strength = new Array<number>(10)
  let lastDetail = -Infinity
  return (g: Game, note = -1, pulse = 0) => {
    draft.sample(g)
    const lean = draft.wind(core.position, 0.61)
    core.rotation.z = -0.0013 * lean
    core.rotation.x = 0.0007 * lean
    canopyMotion(draft)
    // Only the tiny individual needles and bow loops move less than a
    // pixel at room distance. Keep the canopy, ornaments and lights live.
    const near = Math.hypot(g.position.x, g.position.z - treeZ) < 1.25
    if (near || g.time < lastDetail || g.time - lastDetail >= 1 / 20 - 1e-6) {
      lastDetail = g.time
      needleMotion(draft)
      for (const bow of bows) bow.flex(draft, 0.31)
      for (const { vertices, geometry, bend } of ribbons) {
        for (const { index, bow, weight } of vertices) bend(index, bow, weight)
        geometry.attributes.position.needsUpdate = true
      }
    }
    flexWire(draft)
    swing(draft)
    rim.intensity = g.mode === 'climb' ? 0.052 : 0
    const p = g.position
    const out = v(p.x, 0, p.z - treeZ).normalize()
    rim.position.set(p.x + 0.094 * out.x, p.y + 0.264, p.z + 0.094 * out.z)
    strands.forEach((m, i) => {
      const wave = smooth((g.final - 1.65 - (8 - i) * 0.28) * 5)
      const active = i === 9 ? 0.94 : i < g.notes ? 1.21 : 0.46 + 0.12 * Math.sin(g.time * 1.58 + i)
      strength[i] = active + wave * 1.5 + (i % 5 === note ? pulse * 1.8 : 0)
      m.emissive.set(0xffad45).multiplyScalar(4 * strength[i])
    })
    for (const { sprite, level, pivot } of halos) {
      sprite.position.set(0, -0.021, 0).applyMatrix4(pivot.matrix)
      sprite.material.opacity = strength[level] * 0.65
    }
    lights.forEach((l, i) => (l.intensity = 0.032 + 0.038 * strength[2 * i]))
  }
}
