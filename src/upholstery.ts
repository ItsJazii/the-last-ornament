import * as T from 'three'
import { batch, mesh, tube, v, texture } from './geo'
import { boost, gravity, jump, smooth, type Game, type Pad } from './game'

export function mohair() {
  const normal = texture('mohair-n', 1.13)
  normal.colorSpace = T.NoColorSpace
  return new T.MeshPhysicalMaterial({
    color: 0x245879,
    map: texture('mohair', 1.13),
    normalMap: normal,
    normalScale: new T.Vector2(0.87, 0.87),
    vertexColors: true,
    sheen: 0.49,
    sheenColor: 0x749399,
    sheenRoughness: 0.7,
    roughness: 0.92,
  })
}

// Keep a regular grid across the broad panels. A bevel alone only has
// vertices around the edges and cannot hold the creases in the stuffing.
export function upholstered(
  parent: T.Object3D,
  material: T.Material,
  size: T.Vector3,
  centre: T.Vector3,
  radius: number,
  seed: number,
  crown: number,
) {
  const half = size.clone().multiplyScalar(0.5)
  const core = half.clone().subScalar(radius)
  const segments = size.toArray().map((span) => Math.ceil(span / 0.008))
  const geometry = new T.BoxGeometry(size.x, size.y, size.z, ...segments)
  const { position } = geometry.attributes
  const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const p = v(),
    nearest = v(),
    n = v()
  const lower = core.clone().negate()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    nearest.copy(p).clamp(lower, core)
    n.subVectors(p, nearest).normalize()
    const u = p.x / half.x,
      w = p.z / half.z
    const dx = half.x - Math.abs(p.x),
      dz = half.z - Math.abs(p.z)
    const crease = (edge: number, along: number, phase: number) => {
      const wave = along * 61 + 1.26 * Math.sin(along * 29 + seed) + phase + seed
      const fold = Math.sin(wave + edge * 16) + 0.6 * Math.sin(wave * 2.31 - edge * 23)
      return Math.exp(-edge * 21) * (0.0017 * fold - 0.0035 * Math.exp(-fold * fold * 11))
    }
    const fold = crease(dx, p.z, u * 1.13) + crease(dz, p.x, w * 4)
    const loft = (1 - u * u) * (1 - w * w)
    const side = Math.max(Math.abs(n.x), Math.abs(n.z))
    const waist = Math.exp(-((p.y / 0.009) ** 2))
    const relief = radius + fold + Math.abs(n.y) * loft * crown + side * (0.005 - 0.006 * waist)
    p.copy(nearest).addScaledVector(n, relief)
    position.setXYZ(i, p.x, p.y, p.z)
    const light =
      (1 + fold * 29) *
      (1 - 0.31 * side * waist) *
      (1 - 0.39 * Math.exp(-dx * 28) - 0.34 * Math.exp(-dz * 31))
    colors.setXYZ(i, light, light, light)
  }
  geometry.setAttribute('color', colors)
  geometry.computeVertexNormals()
  return mesh(parent, geometry, material, centre.x, centre.y, centre.z)
}

// Piping follows the rounded rectangle at the stitching line.
export function welt(
  parent: T.Object3D,
  fabric: T.Material,
  width: number,
  depth: number,
  radius: number,
  y: number,
  thickness: number,
) {
  const points = []
  for (let i = 0; i < 4; i++) {
    const x = (i === 0 || i === 3 ? 1 : -1) * (width / 2 - radius)
    const z = (i < 2 ? 1 : -1) * (depth / 2 - radius)
    for (let j = 0; j <= 10; j++) {
      const a = ((i + j / 10) * Math.PI) / 2
      points.push(v(x + radius * Math.cos(a), y, z + radius * Math.sin(a)))
    }
  }
  points.push(points[0])
  return tube(parent, fabric, points, thickness, 164, 6)
}

// Shared by the seat, welt and the two fabrics on the embroidered pillow.
// Bake rotations into pad space once. Never deform a shared prop geometry.
export function bindPadding(root: T.Group, pad: Pad) {
  const pillow = pad.kind === 'pillow'
  const arm = pad.kind === 'arm'
  const depth = pillow ? 0.081 : arm ? 0.24 : 0.13
  const panels = batch(root).children.map((child) => {
    const { position, normal } = (child as T.Mesh).geometry.attributes
    const rest = position.clone()
    const normals = normal.clone()
    const flex = new Float32Array(position.count)
    for (let i = 0; i < position.count; i++) flex[i] = smooth(1 + rest.getY(i) / depth)
    return { position, normal, rest, normals, flex }
  })
  const boots = Array.from({ length: 2 }, () => ({ x: 0, z: 0, load: 0 }))
  let loaded = false
  return (g: Game, soles: T.Vector3[]) => {
    const slide = arm && g.mode === 'slide'
    const onSofa = g.mode === 'sofa' && (g.pad === pad || (pad.kind === 'seat' && g.pad.kind === 'seat'))
    const x = g.position.x - pad.x
    const z = g.position.z - pad.z
    const near = Math.abs(x) < pad.w / 2 + 0.13 && Math.abs(z) < pad.d / 2 + 0.13
    const compression = g.compression
    // Reconstruct the time since toe-off from the ballistic arc, including
    // the stronger launch from the pillow. No stored velocity or frame dt.
    const age = Math.max(0, ((pillow ? boost : jump) - g.vy) / gravity)
    const spring = Math.exp(-age * 12) * Math.cos(age * 33) * smooth(1 - age / 0.42)
    let load = 0
    if (near && (onSofa || slide)) {
      if (slide) load = smooth((0.18 - g.slide) / 0.08)
      else if (g.grounded) load = pillow ? compression : 1
      else load = pillow ? -0.37 * Math.exp(-age * 12) * Math.sin(age * 33) : 0.65 * spring
    }
    if (!load && !loaded) return
    loaded = !!load
    const cos = Math.cos(g.facing)
    const sin = Math.sin(g.facing)
    // Read the solved boot positions so the depression tracks the heel
    // strike and the weight shift, including across the cushion seams.
    for (const [i, boot] of boots.entries()) {
      const sole = soles[i]
      boot.x = sole.x - pad.x
      boot.z = sole.z - pad.z
      boot.load = g.grounded ? smooth((0.009 - (sole.y - g.position.y)) / 0.009) : 0.4
    }
    const press = load * (pillow ? 0.0112 : arm ? 0.002 : 0.0032 + compression * 0.0016)
    const radius = pillow ? 0.127 : 0.096
    const invRadius2 = 1 / (radius * radius)
    for (const { position, normal, rest, normals, flex } of panels) {
      position.array.set(rest.array)
      normal.array.set(normals.array)
      if (load) {
        for (let i = 0; i < position.count; i++) {
          if (!flex[i]) continue
          const px = rest.getX(i),
            pz = rest.getZ(i)
          const dx = px - x,
            dz = pz - z
          const r2 = (dx * dx + dz * dz) * invRadius2
          if (r2 >= 2.25) continue
          // A shallow raised annulus takes up the displaced stuffing.
          // Differentiate the same field for normals, including at seams.
          const w = 1 - r2 / 2.25
          let sag = w * w * w * (0.58 - r2 * 0.93)
          const slope = -2 * invRadius2 * w * w * (0.93 * w + (0.58 - r2 * 0.93) / 0.75)
          let sx = dx * slope,
            sz = dz * slope
          for (const boot of boots) {
            const u = px - boot.x,
              v = pz - boot.z
            const across = (u * cos + v * sin) * 36
            const along = (v * cos - u * sin) * 24
            const sole = 1 - across * across - along * along
            if (sole <= 0) continue
            const pressure = boot.load * sole
            sag += 0.51 * pressure * sole
            sx -= 2.04 * pressure * (across * 36 * cos - along * 24 * sin)
            sz -= 2.04 * pressure * (across * 36 * sin + along * 24 * cos)
          }
          const scale = press * flex[i]
          const ny = normals.getY(i)
          const bulge = scale * w * w * (1 - flex[i]) * 15
          position.setXYZ(i, px + dx * bulge, rest.getY(i) - scale * sag, pz + dz * bulge)
          normal.setXYZ(i, normals.getX(i) + ny * scale * sx, ny, normals.getZ(i) + ny * scale * sz)
        }
      }
      position.needsUpdate = normal.needsUpdate = true
    }
  }
}

// Two bending modes along hanging fabric. The top seam stays pinned,
// while the phase and weight of each fold vary down to the hem.
export function hangingCloth(root: T.Group) {
  const children = batch(root).children as T.Mesh[]
  const bounds = new T.Box3()
  for (const child of children) {
    child.geometry.computeBoundingBox()
    bounds.union(child.geometry.boundingBox!)
  }
  const span = bounds.getSize(v())
  const panels = children.map((child) => {
    const { position } = (child as T.Mesh).geometry.attributes
    const rest = position.clone()
    const weights = new Float32Array(3 * position.count)
    for (let i = 0; i < position.count; i++) {
      const drop = (bounds.max.y - rest.getY(i)) / span.y
      const fold = 4.1 * drop + (8 * (rest.getZ(i) - bounds.min.z)) / span.z
      weights[i * 3] = drop * drop
      weights[i * 3 + 1] = drop * drop * Math.sin(fold)
      weights[i * 3 + 2] = drop * drop * Math.cos(fold)
    }
    return { position, rest: rest.array, weights }
  })
  return (push: number, ripple: number, twist: number) => {
    for (const { position, rest, weights } of panels) {
      const vertices = position.array
      for (let k = 0; k < weights.length; k += 3) {
        const fold = weights[k + 1] * ripple + weights[k + 2] * twist
        vertices[k] = rest[k] + push * weights[k] + fold
        vertices[k + 2] = rest[k + 2] - 0.46 * fold
      }
      position.needsUpdate = true
    }
  }
}
