import { prop, shape } from './props'
import * as T from 'three'
import { bindPadding, hangingCloth, mohair, upholstered, welt } from './upholstery'
import { draft } from './furnishings'
import {
  v,
  put,
  scanned,
  texture,
  mesh,
  brass,
  iron,
  wood,
  red,
  mat,
  cloth,
  ball,
  box,
  cyl,
  group,
  tube,
  batch,
  glow,
  shade,
} from './geo'
import {
  Game,
  boost,
  gravity,
  sofa,
  station,
  lever,
  handleLength,
  ribbon,
  ribbonWidth,
  sparks,
  track,
  trainSparks,
  climb,
  socket,
  summit,
  smooth,
} from './game'
import { gift } from './rail'
import { star } from './pip'

function satin(scene: T.Scene) {
  const coords = [],
    uv = [],
    idx = []
  const across = 48,
    along = 288
  // Continue the same fabric and normals over the back of the armrest.
  const turn = 44
  function drapePoint(j: number, offset: number) {
    if (j >= 0) return ribbon(j / along, offset)
    const t = -j / turn
    const over = smooth((t - 0.57) / 0.43)
    return {
      x: -1.91 - 0.33 * Math.sin(t * 1.57) - 0.048 * over,
      y: 0.62 - 0.286 * over + 0.0013 * t * Math.sin(offset * 148),
      z: 1.062 + offset,
    }
  }
  for (let j = -turn; j <= along; j++) {
    for (let i = 0; i <= across; i++) {
      const u = i / across
      const p = drapePoint(j, (u * 2 - 1) * ribbonWidth)
      coords.push(p.x, p.y + 0.001, p.z)
      uv.push(u, j / along)
      const k = (j + turn) * (across + 1) + i
      if (j > -turn && i) idx.push(k - across - 2, k - across - 1, k - 1, k - 1, k - across - 1, k)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(idx)
  geometry.computeVertexNormals()
  const weave = texture('twill', 0.9, 8.5)
  const fabric = new T.MeshPhysicalMaterial({
    color: 0xa41120,
    map: weave,
    bumpMap: weave,
    bumpScale: 0.00029,
    side: T.DoubleSide,
    roughness: 0.48,
    sheen: 0.45,
    sheenColor: 0xff5243,
    sheenRoughness: 0.58,
    specularIntensity: 0.39,
    anisotropy: 0.69,
    anisotropyRotation: Math.PI / 2,
  })
  mesh(scene, geometry, fabric).name = 'Satin slide'
  prop(scene, 'ribbon', fabric, v(-2.367, 0.433, 1.063), v(0.201, 0.201, 0.234))
  const gold = mat(0xffc976, 0.39, 0.46)
  const edge = group(scene)
  for (const side of [-1, 1]) {
    for (const [offset, thickness] of [
      [0.119, 0.0024],
      [0.112, 0.0015],
      [0.107, 0.0007],
    ]) {
      const points = Array.from({ length: along + turn + 1 }, (_, i) => {
        const p = drapePoint(i - turn, side * offset)
        return v(p.x, p.y + 0.0019, p.z)
      })
      tube(edge, offset === 0.119 ? red : gold, points, thickness, along + turn, 6)
    }
    for (let i = 0; i < 184; i++) {
      const q = ribbon((i + 0.5) / 184, side * 0.101)
      const stitch = ball(edge, gold, q.x, q.y + 0.002, q.z, 0.00072, 0.00054, 0.00255, 6)
      stitch.rotation.y = -q.yaw
    }
  }
  batch(edge)
  edge.traverse((o) => (o.castShadow = false))
  // Bind the merged cords and gold stitches to the nearest fabric row.
  // TubeGeometry spaces rings by arc length, unlike the slide parameter.
  const surface = geometry.attributes.position
  const rest = surface.clone()
  const normals = geometry.attributes.normal
  const restNormals = normals.clone()
  const width = across + 1
  const rows = turn + along + 1
  const lift = new Float32Array(surface.count)
  // Invert the fixed x/z grid once. Only y changes, so the height
  // gradient gives the new surface normal without rebuilding triangles.
  const gradient = new Float32Array(surface.count * 4)
  for (let k = 0; k < surface.count; k++) {
    const left = k % width ? k - 1 : k
    const right = k % width < across ? k + 1 : k
    const prev = k >= width ? k - width : k
    const next = k < surface.count - width ? k + width : k
    const ux = rest.getX(right) - rest.getX(left),
      uz = rest.getZ(right) - rest.getZ(left)
    const vx = rest.getX(next) - rest.getX(prev),
      vz = rest.getZ(next) - rest.getZ(prev)
    const det = ux * vz - uz * vx
    if (Math.abs(det) < 1e-8) continue
    const inv = restNormals.getY(k) / det
    gradient[k * 4] = vz * inv
    gradient[k * 4 + 1] = -uz * inv
    gradient[k * 4 + 2] = -vx * inv
    gradient[k * 4 + 3] = ux * inv
  }
  // Reject whole stretches of ribbon before projecting a stitch onto
  // individual rows. Bound every column to include the folded end.
  const blocks: { start: number; end: number; bounds: T.Box3 }[] = []
  const point = v()
  for (let start = 0; start < rows; start += 8) {
    const end = Math.min(start + 8, rows)
    const bounds = new T.Box3()
    for (let i = start * width; i < end * width; i++) {
      bounds.expandByPoint(point.fromBufferAttribute(rest, i))
    }
    blocks.push({ start, end, bounds })
  }
  const trim = edge.children.map((part) => {
    const attr = (part as T.Mesh).geometry.attributes.position
    const links = new Uint16Array(attr.count)
    for (let i = 0; i < attr.count; i++) {
      const x = attr.getX(i),
        y = attr.getY(i),
        z = attr.getZ(i)
      point.set(x, y, z)
      let best = Infinity
      for (const { start, end, bounds } of blocks) {
        if (bounds.distanceToPoint(point) ** 2 > best) continue
        for (let row = start; row < end; row++) {
          const k = row * width + across / 2
          const dx = x - rest.getX(k),
            dz = z - rest.getZ(k)
          // Project across the row before comparing distances on a bend.
          const u =
            (dx * (rest.getX(k + across / 2) - rest.getX(k)) +
              dz * (rest.getZ(k + across / 2) - rest.getZ(k))) /
            (ribbonWidth * ribbonWidth)
          const col = Math.round((Math.max(-1, Math.min(1, u)) * across) / 2)
          const d =
            (x - rest.getX(k + col)) ** 2 + (y - rest.getY(k + col)) ** 2 + (z - rest.getZ(k + col)) ** 2
          if (d < best) {
            best = d
            links[i] = k + col
          }
        }
      }
    }
    return { attr, rest: attr.clone(), links }
  })
  for (const t of [0.22, 0.65]) {
    const q = ribbon(t)
    put(scene, new T.PointLight(0xffc98b, 0.066, 0.79), q.x + 0.12, q.y + 0.38, q.z - 0.12)
  }
  const edgeWeight = Array.from({ length: width }, (_, i) => ((i * 2) / across - 1) ** 4)
  return (g: Game) => {
    const sliding = g.mode === 'slide'
    const tail = g.mode === 'station' ? smooth(g.squash / 0.14) : 0
    const air = draft(g.time, -1.38, 1.4, g)
    for (let row = 0; row < rows; row++) {
      const t = (row - turn) / along
      const behind = g.slide - t
      const travel = (sliding ? 1 : tail) * smooth((0.29 - behind) / 0.24)
      const pressure = sliding ? smooth(1 - Math.abs(behind) / 0.036) : 0
      const wake = travel * Math.sin(behind * 66 - 0.65) * smooth(behind / 0.04)
      const free = smooth((t - 0.04) / 0.12) * smooth((1 - t) / 0.11)
      const gust =
        free * (0.0019 * air * Math.sin(14 * t - 3.1 * g.time) + 0.0012 * Math.sin(27 * t - 4.7 * g.time))
      for (let col = 0; col < width; col++) {
        const k = row * width + col
        const acrossBoots = ((col * 2) / across - 1) * ribbonWidth - g.lateral
        const load = pressure ? pressure * smooth(1 - Math.abs(acrossBoots) / 0.061) : 0
        const ripple = wake * (0.0019 + edgeWeight[col] * 0.0033)
        const trough = pressure * smooth(1 - Math.abs(acrossBoots) / 0.097)
        lift[k] = (gust * edgeWeight[col] + ripple) * (1 - load) - 0.003 * trough + 0.0034 * load
        surface.setY(k, rest.getY(k) + lift[k])
      }
    }
    for (let k = 0; k < lift.length; k++) {
      const du = lift[k % width < across ? k + 1 : k] - lift[k % width ? k - 1 : k]
      const dv = lift[k < lift.length - width ? k + width : k] - lift[k >= width ? k - width : k]
      normals.setX(k, restNormals.getX(k) - du * gradient[k * 4] - dv * gradient[k * 4 + 1])
      normals.setZ(k, restNormals.getZ(k) - du * gradient[k * 4 + 2] - dv * gradient[k * 4 + 3])
    }
    surface.needsUpdate = normals.needsUpdate = true
    for (const { attr, rest, links } of trim) {
      for (let i = 0; i < links.length; i++) attr.setY(i, rest.getY(i) + lift[links[i]])
      attr.needsUpdate = true
    }
  }
}
// batch() concatenates meshes in traversal order within each material.
// Keep the corresponding vertex intervals for moving lids and loose bows.
function wrapParcels(parcels: T.Group, heights: number[]) {
  const cursors = new Map<T.Material, number>()
  const boxes = parcels.children.map((parcel, index) => {
    const parts: { material: T.Material; start: number; end: number; top: number }[] = []
    parcel.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const start = cursors.get(o.material) ?? 0
      const end = start + o.geometry.attributes.position.count
      parts.push({ material: o.material, start, end, top: -Infinity })
      cursors.set(o.material, end)
    })
    return { parts, x: parcel.position.x, z: parcel.position.z, height: heights[index], loaded: false }
  })
  const buffers = new Map<T.Material, { pos: T.BufferAttribute; rest: T.BufferAttribute }>()
  for (const part of batch(parcels).children as T.Mesh<T.BufferGeometry, T.Material>[]) {
    const pos = part.geometry.attributes.position as T.BufferAttribute
    buffers.set(part.material, { pos, rest: pos.clone() })
  }
  for (const box of boxes) {
    for (const part of box.parts) {
      const { rest } = buffers.get(part.material)!
      for (let i = part.start; i < part.end; i++) part.top = Math.max(part.top, rest.getY(i))
    }
  }
  return (g: Game) => {
    const onSlide = g.mode === 'slide'
    const stationLoad =
      g.mode === 'station' && g.grounded && !g.pulling ? 0.00125 * Math.sin((Math.PI * g.squash) / 0.14) : 0
    for (const box of boxes) {
      const { parts, x, z, height } = box
      const dx = g.position.x - x,
        dz = g.position.z - z
      const crossing = onSlide ? smooth(1 - Math.hypot(dx, dz) / 0.34) : 0
      const dent = x === station.x ? stationLoad : 0.0021 * crossing
      const flexLid = dent > 0 || box.loaded
      box.loaded = dent > 0
      const air = draft(g.time, x, z, g)
      const flap = air * 0.0023 + crossing * 0.0037 * Math.sin(dx * 29)
      const minY = height + (flexLid ? -0.07 : 0.002)
      for (const { material, start, end, top } of parts) {
        if (top < minY) continue
        const { pos, rest } = buffers.get(material)!
        for (let i = start; i < end; i++) {
          const y = rest.getY(i)
          if (y < minY) continue
          const bow = smooth((y - height - 0.002) / 0.036)
          const lid = smooth((y - height + 0.07) / 0.039)
          const bias = x === station.x ? 0 : 9 * ((rest.getX(i) - x) * dx + (rest.getZ(i) - z) * dz)
          pos.setX(i, rest.getX(i) + bow * flap)
          pos.setY(i, y - dent * lid * (1 + bias) - bow * flap * (rest.getX(i) - x) * 6)
        }
        pos.needsUpdate = true
      }
    }
    return stationLoad
  }
}

export function makeRoute(scene: T.Scene, camera: T.Camera) {
  const teal = mohair()
  const pipe = cloth(0x4d8390, 'mohair', 12, 0.25)
  put(scene, new T.PointLight(0xffc17e, 0.49, 1.71), -1.59, 0.927, 1.967)
  const ankles = ['Ankle.L', 'Ankle.R'].map((name) => scene.getObjectByName(name)!)
  const soles = ankles.map(() => v())
  const padding: Array<(g: Game, soles: T.Vector3[]) => void> = []
  const baseFabric = scanned('mohair', 0x214264, 2, 4)
  // Preserve the deformable seat panels and fit the imported frame beneath them.
  const frame = shape('sofa', 1.07, 0.905, 2.18)
  const panel = frame.attributes.position
  for (let i = 0; i < panel.count; i++) {
    const x = panel.getX(i),
      y = panel.getY(i),
      z = panel.getZ(i)
    const seat = smooth((x + 0.23) / 0.15) * smooth((0.89 - Math.abs(z)) / 0.07)
    const lower = seat * 0.129 * smooth((0.29 - y) / 0.17) * smooth((y + 0.36) / 0.27)
    const armrest = smooth((-z - 0.794) / 0.099) * smooth((x + 0.243) / 0.16)
    panel.setY(i, y - lower - armrest * Math.max(0, y - 0.139))
  }
  frame.computeVertexNormals()
  mesh(scene, frame, baseFabric, -2.118, 0.452, 2.03)
  for (const [index, p] of sofa.slice(0, 3).entries()) {
    const pad = group(scene, p.x, p.y, p.z)
    pad.name = 'Seat ' + (index + 1)
    const seat = upholstered(pad, teal, v(0.593, 0.13, p.d - 0.006), v(0, -0.069, 0), 0.043, index * 7, 0.006)
    welt(seat, pipe, 0.598, p.d - 0.002, 0.046, 0, 0.0037)
    padding.push(bindPadding(pad, p))
  }
  const arm = sofa[4]
  const armrest = group(scene, arm.x, arm.y, arm.z)
  const bolster = upholstered(armrest, teal, v(0.25, 0.67, 0.249), v(0, -0.133, 0), 0.076, 3, 0.009)
  bolster.rotation.z = Math.PI / 2
  welt(bolster, pipe, 0.25, 0.234, 0.066, -0.276, 0.0038)
  padding.push(bindPadding(armrest, arm))
  const pillow = sofa[3]
  const spring = group(scene, pillow.x, pillow.y, pillow.z)
  spring.name = 'Spring pillow'
  const knit = scanned('mohair', 0xffe7be, 1.04, 0.81, 0.93, 0.83)
  const applique = cloth(0xb36a21, 'broadcloth', 1.2)
  const cushion = prop(
    spring,
    'pillow',
    (x) => (x > 0.262 ? applique : knit),
    v(0, -0.04, 0),
    v(0.081, 0.289, 0.238),
  )
  cushion.rotation.z = Math.PI / 2
  padding.push(bindPadding(spring, pillow))
  const redVelvet = scanned('mohair', 0xaf2020, 2, 2)

  const back = group(scene, -2.09, 0.426, 1.211)
  prop(back, 'cushion', redVelvet, v(-0.032, 0.153, 0), v(0.124, 0.313, 0.318)).rotation.z = 0.21
  const tartan = scanned('tartan', 0xffefda, 1.7, 1.7, 0.91, 0.56)
  const blanket = prop(scene, 'throw', tartan, v(-2.378, 0.458, 2.964), v(0.602, 0.916, 0.457))
  const flutter = hangingCloth(blanket)
  shade(scene, -1.91, 0.432, 1.321, 0.56, 0.42)
  shade(scene, -2.128, 0.431, 1.27, 0.32, 0.572)
  const ripple = satin(scene)
  // Overlapping box lids catch the cloth at each change of grade.
  const parcels = group(scene)
  const heights = []
  for (const [x, z, w, d, height, pattern, angle, bow] of [
    [-1.34, 1.441, 0.351, 0.382, 0.304, 0, -0.08, 0],
    [-1.026, 1.602, 0.25, 0.293, 0.209, 2, 0.12, 0],
    [-0.674, 1.89, 0.287, 0.344, 0.183, 1, -0.24, 0],
    [-0.392, 2.055, 0.245, 0.28, 0.14, 2, 0.016, 0],
    [-1.375, 1.746, 0.259, 0.215, 0.148, 1, 0.09, 1],
    [-1.214, 1.168, 0.195, 0.173, 0.237, 2, -0.16, 1],
    [-1.081, 1.832, 0.239, 0.181, 0.098, 0, -0.13, 1],
    [-0.753, 2.184, 0.185, 0.212, 0.125, 0, 0.097, 1],
    [-0.479, 2.309, 0.24, 0.17, 0.084, 1, -0.32, 1],
  ]) {
    gift(parcels, { x, z, w, d, y: height, kind: 'gift', note: -1 }, pattern, !!bow).rotation.y = angle
    heights.push(height)
    shade(scene, x, 0.004, z, w * 2.15, d * 2.15, 0.95)
  }
  gift(parcels, station, 1)
  heights.push(station.y)
  const settleParcels = wrapParcels(parcels, heights)
  const sparkles = sparks.map(({ t, offset }) => {
    const q = ribbon(t, offset)
    const obj = group(scene, q.x, q.y + 0.056, q.z)
    const gold = mat(0xffca44)
    gold.emissive.set(0xffc644).multiplyScalar(3)
    star(obj, 0.026, gold)
    glow(obj, 0, 0, 0, 0.148)
    return obj
  })
  const tokens = trainSparks.map(({ distance, lane }) => {
    const { x, z, angle } = track(distance)
    const obj = group(scene, x + lane * Math.sin(angle), 0.206, z + lane * Math.cos(angle))
    const gold = mat(0xffd782)
    gold.emissive.set(0xffa938).multiplyScalar(2.1)
    star(obj, 0.019, gold)
    glow(obj, 0, 0, 0, 0.094)
    return obj
  })
  const base = group(scene, lever.x, lever.y, lever.z)
  prop(base, 'lever', (_, y) => (y < -0.165 ? brass : null), v(0, 0.014, 0), v(0.082, 0.029, 0.086))
  cyl(base, brass, 0, 0.012, 0, 0.031, 0.038).rotation.z = Math.PI / 2
  cyl(base, iron, 0, 0.026, 0, 0.008, 0.045).rotation.z = Math.PI / 2
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const screw = cyl(base, iron, 0.031 * i, 0.009, 0.028 * j, 0.003, 0.002)
      box(base, brass, screw.position.x, 0.0101, screw.position.z, 0.004, 0.0003, 0.00064).rotation.y =
        i * j * 0.73
    }
  const walnut = mat(0x972e1c, 0.27)
  walnut.map = texture('oak', 0.51, 0.32)
  for (const s of [-1, 1]) {
    cyl(base, brass, s * 0.022, 0.026, 0, 0.009, 0.004).rotation.z = Math.PI / 2
    cyl(base, iron, s * 0.024, 0.026, 0, 0.004, 0.002, 0.004, 6).rotation.z = Math.PI / 2
    const scale = Array.from({ length: 21 }, (_, i) => {
      const a = (i - 10) * 0.084
      return v(s * 0.009, 0.026 + 0.022 * Math.cos(a), 0.022 * Math.sin(a))
    })
    tube(base, brass, scale, 0.0015, 22)
    for (let j = 0; j <= 20; j += 2)
      ball(base, iron, scale[j].x, scale[j].y + 0.001, scale[j].z, 0.00087, 0.00087, 0.00087, 7)
  }
  batch(base)
  const handle = group(base, 0, 0.026, 0)
  cyl(handle, brass, 0, handleLength / 2, 0, 0.003, handleLength, 0.0055)
  cyl(handle, brass, 0, handleLength - 0.012, 0, 0.006, 0.005, 0.004)
  ball(handle, walnut, 0, handleLength, 0, 0.013).name = 'Lever knob'
  ball(handle, brass, 0, handleLength + 0.012, 0, 0.004, 0.0016, 0.004)
  shade(scene, lever.x, 0.142, lever.z, 0.176, 0.144)
  const landing = group(scene)
  const crown = group(scene)
  const deckWood = scanned('oak', 0xf5bd8e, 1, 1, 0.52, 0.28)
  const marquetry = mat(0xd89f51, 0.44, 0.49)
  marquetry.map = texture('patina')
  for (const p of [climb[7], summit]) {
    const decks = p === summit ? crown : landing
    const r = p.w / 2
    prop(decks, 'deck', marquetry, v(p.x, p.y - 0.032, p.z), v(p.w, 0.035, p.w))
    cyl(decks, deckWood, p.x, p.y - 0.016, p.z, r, 0.032, r * 0.95, 72)
    for (const radius of [r - 0.009, r - 0.014, 0.078]) {
      const ring = new T.RingGeometry(radius - 0.0013, radius, 80)
      mesh(decks, ring.rotateX(-Math.PI / 2), marquetry, p.x, p.y + 0.00018, p.z)
    }
    for (let j = 0; j < 20; j++) {
      const a = (Math.PI * j) / 10
      const x = p.x + (r - 0.024) * Math.sin(a)
      const z = p.z + (r - 0.024) * Math.cos(a)
      const leaf = ball(decks, marquetry, x, p.y, z, 0.0026, 0.0005, 0.006, 8)
      leaf.rotation.y = a + 0.37
    }
    const moulding = new T.TorusGeometry(r * 0.963, 0.003, 7, 72)
    mesh(decks, moulding.rotateX(-Math.PI / 2), deckWood, p.x, p.y - 0.027, p.z)
    cyl(decks, brass, p.x, p.y - 0.006, p.z, r + 0.002, 0.007, r + 0.002, 56)
    const inlay = star(decks, 0.07, marquetry)
    inlay.position.set(p.x, p.y + 0.001, p.z)
    inlay.rotation.x = -Math.PI / 2
    inlay.scale.z = 0.05
    if (p !== summit)
      tube(
        decks,
        wood,
        [v(0, p.y - 0.17, -1.1), v(p.x * 0.6, p.y - 0.094, p.z), v(p.x, p.y - 0.032, p.z)],
        0.023,
      )
  }
  // Leave the approach from the last drum open. The handrail follows the far edge.
  batch(landing)
  const decks = crown
  const lamps = group(scene)
  const globes = []
  const lights = mat(0xffd790, 0.38)
  lights.emissive.set(0xff9c35)
  for (let i = 0; i <= 16; i++) {
    const a = (i * Math.PI) / 16
    const x = 0.154 * Math.cos(a),
      z = summit.z - 0.154 * Math.sin(a)
    const top = summit.y + 0.037
    if (i % 4 === 0) {
      cyl(decks, deckWood, x, top - 0.018, z, 0.006, 0.038, 0.008)
      for (const height of [0.004, 0.011, 0.031]) cyl(decks, brass, x, summit.y + height, z, 0.0085, 0.003)
      ball(decks, lights, x, top, z, 0.006)
      glow(lamps, x, top, z, 0.042)
    }
    globes.push(v(x, top - 0.005 - 0.004 * Math.abs(Math.sin((i * Math.PI) / 4)), z))
  }
  tube(decks, brass, globes, 0.0014, 64, 6)
  const { x, y, z } = socket
  prop(decks, 'socket', brass, v(x, y - 0.124, z), v(0.098, 0.063, 0.098))
  cyl(decks, iron, x, y - 0.096, z, 0.028, 0.004)
  cyl(decks, brass, x, y - 0.09, z, 0.014, 0.012)
  batch(decks)
  const halo = glow(lamps, x, y - 0.084, z, 0.11)
  const contact = shade(scene, 0, 0, 0, 0.137, 0.085)
  let lastFabric = -Infinity
  return (g: Game) => {
    lights.emissiveIntensity = 1.4 + 1.6 * smooth(g.final - 1.22)
    const impact = g.grounded ? Math.sin((Math.PI * g.squash) / 0.14) : 0
    landing.position.y = g.mode === 'climb' && g.index === 7 ? -0.0018 * impact : 0
    crown.position.y = lamps.position.y = g.mode === 'summit' ? -0.0009 * impact : 0
    if (g.mode === 'sofa' || g.mode === 'slide') {
      ankles.forEach((ankle, i) => ankle.localToWorld(soles[i].set(0, -5, -3)))
    }
    for (const press of padding) press(g, soles)
    const nearFabric = g.mode === 'sofa' || g.mode === 'slide' || g.mode === 'station'
    if (nearFabric || g.time < lastFabric || g.time - lastFabric >= 1 / 20 - 1e-6) {
      lastFabric = g.time
      ripple(g)
      const air = draft(g.time, -2.11, 2.86, g)
      flutter(0.003 * air, 0.0014 * Math.sin(g.time * 2.1), 0.0012 * Math.cos(g.time * 1.64))
    }
    const brace = g.mode === 'sofa' && g.index === 3
    const release = Math.max(0, (boost - g.vy) / gravity)
    const lean = g.grounded ? g.compression : Math.exp(-release * 7) * Math.cos(19 * release)
    back.rotation.z = brace ? 0.027 * lean : 0
    const dent = settleParcels(g)
    base.position.y = lever.y - dent
    handle.rotation.x = g.handleAngle
    sparkles.forEach((o, i) => {
      o.visible = !(g.pickups & (1 << i))
      o.quaternion.copy(camera.quaternion)
      o.rotateY(0.32 * Math.sin(g.time * 2 + i))
    })
    tokens.forEach((token, i) => {
      const ahead = trainSparks[i].distance - g.travel
      token.visible = g.mode === 'train' && !(g.coins & (1 << i)) && ahead > -0.04 && ahead < 0.47
      if (!token.visible) return
      token.quaternion.copy(camera.quaternion)
      token.rotateY(0.46 * Math.sin(4 * g.time + i))
      token.scale.setScalar(smooth((0.47 - ahead) / 0.15))
      token.position.y = 0.196 + 0.005 * Math.sin(5 * g.time + i)
    })
    halo.material.opacity = 0.32 + 0.17 * Math.sin(g.time * 4)
    const p = g.position
    let floor = g.mode === 'train' ? 0.14 : g.mode === 'slide' ? p.y : g.pad.y
    if (g.next && g.next.y <= p.y && Math.hypot(p.x - g.next.x, p.z - g.next.z) < 0.096) floor = g.next.y
    if (g.grounded && g.mode === 'sofa') {
      const squash = Math.sin((g.squash * Math.PI) / 0.14)
      floor -= g.index === 3 ? 0.011 * g.compression : 0.0016 + 0.00154 * squash
    }
    contact.position.set(p.x, floor + 0.0038 - dent, p.z)
    if (g.mode === 'slide') {
      const q = ribbon(g.slide, g.lateral)
      const next = ribbon(Math.min(1, g.slide + 0.002), g.lateral)
      const slope = Math.atan2(next.y - q.y, Math.hypot(next.x - q.x, next.z - q.z))
      const tangent = v(Math.sin(q.yaw), Math.tan(slope), -Math.cos(q.yaw))
      const across = v(Math.cos(q.yaw), q.bank, Math.sin(q.yaw))
      contact.quaternion.setFromUnitVectors(v(0, 0, 1), across.cross(tangent).normalize())
    } else contact.rotation.set(-Math.PI / 2, 0, 0)
    contact.material.opacity = 0.88 * Math.exp(-Math.max(0, p.y - floor) * 10)
    contact.scale.setScalar(1 + Math.max(0, p.y - floor) * 3)
    contact.visible = p.y >= floor - 0.005
  }
}
