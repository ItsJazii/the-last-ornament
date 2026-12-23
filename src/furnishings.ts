import { prop } from './props'
import { smooth, type Game } from './game'
import { hangingCloth } from './upholstery'
import * as T from 'three'
import {
  v,
  batch,
  glow,
  mesh,
  box,
  ball,
  cyl,
  tube,
  group,
  brass,
  wood,
  mat,
  scanned,
  cloth,
  texture,
  red,
  shade,
} from './geo'

// A draught from the window, with a short wake behind moving objects.
// The wake is sampled in their moving frame so a pause or seek is exact.
export function draft(time: number, x: number, z: number, g?: Game) {
  const phase = time - 0.86 * z + 0.47 * x
  const gust = 0.52 + 0.26 * Math.sin(phase * 0.43) + 0.22 * Math.cos(phase * 0.93)
  const air = gust * (Math.sin(phase * 1.79) + 0.37 * Math.sin(3.39 * phase + x))
  if (!g || g.outside) return air
  const train = g.mode === 'train'
  const slide = g.mode === 'slide' && !g.slideReady
  if (!train && !slide && !g.running && g.grounded) return air
  const dx = x - g.position.x,
    dz = z - g.position.z
  const sin = Math.sin(g.facing),
    cos = Math.cos(g.facing)
  const behind = dz * cos - dx * sin
  const side = dx * cos + dz * sin
  const radius = train ? 0.76 : slide ? 0.5 : 0.32
  const wake = smooth(1 - Math.abs(side) / radius) * smooth(1 - Math.abs(behind - 0.11) / radius)
  return air + wake * (train ? 3.6 : 2.3) * Math.cos(behind * 11 + side * 3.4)
}

function turned(p: T.Object3D, m: T.Material, profile: number[][], x = 0, y = 0, z = 0) {
  return mesh(
    p,
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      48,
    ),
    m,
    x,
    y,
    z,
  )
}

// A pale midrib and branching veins follow the UVs of each curved blade.
function leafVeins() {
  const paper = document.createElement('canvas')
  paper.width = 128
  paper.height = 256
  const pen = paper.getContext('2d')!
  pen.fillStyle = '#c9cec2'
  pen.fillRect(0, 0, 128, 256)
  pen.strokeStyle = '#edf0cf'
  for (const side of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const y = 244 - 26 * j + 4 * side
      pen.lineWidth = 1.6 - j * 0.11
      pen.beginPath()
      pen.moveTo(64, y)
      pen.quadraticCurveTo(64 + 52 * side, y - 19, 64 + 63 * side, y - 49)
      pen.stroke()
    }
  }
  pen.fillStyle = '#ffffdd'
  pen.fillRect(62.5, 0, 3, 256)
  const map = new T.CanvasTexture(paper)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Poinsettias. Each shoot has its own inclination and bract rosette.
// The stem bends from the soil and the blade yields from its petiole.
export function planters(scene: T.Scene, walls: T.Group) {
  const clay = mat(0xa94826, 0.73)
  const glaze = mat(0x296260, 0.32)
  const soil = mat(0x291913, 0.98)
  const stem = mat(0x53602a)
  const pollen = mat(0xffc549, 0.66)
  const foliage = mat(0xffffff, 0.61)
  foliage.side = T.DoubleSide
  foliage.vertexColors = true
  foliage.map = leafVeins()
  foliage.bumpMap = foliage.map
  foliage.bumpScale = 0.00024
  const plants = [
    [-1.46, 0.79, 1.04],
    [1.28, 1.25, 0.87],
    [-1.93, -1.51, 1.52],
  ]
  const updates = plants.map(([x, z, size], index) => {
    const pot = group(walls, x, 0.003, z)
    pot.scale.setScalar(size)
    const ceramic = index === 1 ? glaze : clay
    turned(pot, ceramic, [
      [0, 0],
      [0.092, 0],
      [0.104, 0.005],
      [0.108, 0.018],
      [0.101, 0.018],
      [0.094, 0.009],
      [0.068, 0.009],
      [0.096, 0.121],
      [0.103, 0.126],
      [0.103, 0.146],
      [0.098, 0.151],
      [0.091, 0.15],
      [0.089, 0.127],
    ])
    for (const h of [0.128, 0.142])
      mesh(pot, new T.TorusGeometry(0.103, 0.0015, 5, 48), brass, 0, h, 0).rotation.x = Math.PI / 2
    cyl(pot, soil, 0, 0.131, 0, 0.09, 0.009, 0.09, 40)
    for (let j = 1; j <= 36; j++) {
      const r = 0.0135 * Math.sqrt(j)
      ball(
        pot,
        j % 7 ? soil : clay,
        r * Math.cos(2.4 * j),
        0.135,
        r * Math.sin(2.4 * j),
        0.006,
        0.003,
        0.005,
        6,
      )
    }
    shade(scene, x, 0.005, z, size * 0.47, size * 0.47, 0.96)
    const crown = group(scene, x, 0.138 * size + 0.003, z)
    crown.name = 'Poinsettia ' + (index + 1)
    crown.scale.setScalar(size)
    const shoots = group(crown)
    const points: number[] = [],
      colors: number[] = [],
      uv: number[] = [],
      triangles: number[] = []
    const blades: { start: number; length: number; phase: number; rate: number }[] = []
    const segments = 10
    for (let branch = 0; branch < 6; branch++) {
      const angle = branch * 2.4 + index * 1.62
      const reach = branch ? 0.104 + 0.029 * Math.cos(branch * 4.1) : 0.014
      const top = v(
        reach * Math.sin(angle),
        branch ? 0.25 + 0.05 * Math.sin(angle * 2) : 0.344,
        reach * Math.cos(angle),
      )
      const base = v(top.x * 0.24, -0.006, top.z * 0.24)
      const elbow = v(top.x * 0.91, top.y * 0.49, top.z * 0.91)
      const path = new T.CatmullRomCurve3([base, elbow, top])
      mesh(shoots, new T.TubeGeometry(path, 9, 0.0031, 5), stem)
      for (let j = 0; j < 7; j++)
        ball(
          shoots,
          pollen,
          top.x + 0.008 * Math.sin(j * 2.4),
          top.y + 0.003,
          top.z + 0.008 * Math.cos(j * 2.4),
          0.003,
          0.005,
          0.003,
          6,
        )
      for (let j = 0; j < 14; j++) {
        const bract = j >= 7
        const a = angle + j * 2.399
        const origin = path.getPoint(bract ? 0.96 + 0.006 * (j - 7) : 0.21 + j * 0.11)
        const length = (bract ? 0.092 - 0.008 * (j - 7) : 0.142) * (1 + 0.17 * Math.cos(4.3 * a))
        const color = new T.Color(bract ? (index === 1 ? 0xffe6ac : 0xdf1620) : 0x468338)
        color.multiplyScalar(0.76 + 0.21 * Math.sin(3.8 * a))
        const start = points.length / 3
        const rise = (bract ? 0.21 : 0.39) + 0.21 * Math.sin(2.3 * a)
        for (let row = 0; row <= segments; row++) {
          const u = row / segments
          const breadth = Math.pow(Math.sin(Math.PI * u), 0.83) * (0.29 + 0.038 * Math.sin(16 * u))
          for (let col = -2; col <= 2; col++) {
            const edge = col / 2
            const across = edge * breadth * length
            const along = u * length
            const cup = breadth * (0.21 * Math.abs(edge) + 0.15 * edge * Math.sin(6 * u + a))
            const drop = (bract ? 0.18 : 0.78) * u * u
            points.push(
              origin.x + along * Math.cos(a) - across * Math.sin(a),
              origin.y + length * (rise * u + cup - drop),
              origin.z + along * Math.sin(a) + across * Math.cos(a),
            )
            const light = 0.56 + 0.58 * u + 0.08 * edge
            colors.push(light * color.r, light * color.g, light * color.b)
            uv.push((edge + 1) * 0.5, u)
            if (row && col > -2) {
              const k = points.length / 3 - 1
              triangles.push(k - 6, k - 5, k, k - 6, k, k - 1)
            }
          }
        }
        blades.push({ start, length, phase: a, rate: 2.1 + 0.74 * Math.cos(a * 4) })
      }
    }
    batch(shoots)
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(triangles)
    geometry.computeVertexNormals()
    const leaves = mesh(crown, geometry, foliage)
    const parts = [...(shoots.children as T.Mesh[]), leaves].map((part) => {
      const pos = part.geometry.attributes.position
      const rest = pos.clone()
      const bending = new Float32Array(pos.count)
      for (let i = 0; i < pos.count; i++) bending[i] = (Math.max(0, rest.getY(i)) / 0.344) ** 2
      return { pos, rest: rest.array, bending }
    })
    const pos = geometry.attributes.position
    return (time: number, g?: Game) => {
      const wind = draft(time, x, z, g)
      const cross = draft(time - 0.31, x - 0.18, z + 0.03, g)
      for (const { pos, rest, bending } of parts) {
        const vertices = pos.array
        for (let i = 0; i < bending.length; i++) {
          vertices[3 * i] = rest[3 * i] + bending[i] * wind * 0.008
          vertices[3 * i + 2] = rest[3 * i + 2] + bending[i] * cross * 0.005
        }
        pos.needsUpdate = true
      }
      for (const blade of blades) {
        const flutter = Math.sin(time * blade.rate + blade.phase + cross * 0.59)
        const bend = blade.length * (0.047 * wind * Math.cos(blade.phase) + 0.039 * flutter)
        for (let row = 1; row <= segments; row++) {
          const lift = bend * (row / segments) ** 2
          const first = blade.start + row * 5
          for (let i = first; i < first + 5; i++) pos.setY(i, points[i * 3 + 1] + lift)
        }
      }
    }
  })
  return (time: number, g?: Game) => {
    for (const move of updates) move(time, g)
  }
}

export function tablescape(scene: T.Scene, room: T.Group, x: number, z: number) {
  const table = group(room, x, 0, z)
  prop(table, 'table', wood, v(0, 0.3595, 0), v(0.715, 0.719, 0.715))
  cyl(table, brass, 0, 0.698, 0, 0.359, 0.004, 0.359, 64)
  const china = mat(0xf0e3cb, 0.26)
  china.map = texture('hide')
  const cocoa = mat(0x351709, 0.19)
  const cup = group(table, 0.153, 0.719, 0.161)
  turned(cup, china, [
    [0, 0],
    [0.063, 0],
    [0.081, 0.007],
    [0.086, 0.012],
    [0.081, 0.016],
    [0.05, 0.009],
    [0, 0.005],
  ])
  turned(cup, china, [
    [0.031, 0.005],
    [0.032, 0.012],
    [0.038, 0.014],
    [0.05, 0.034],
    [0.056, 0.082],
    [0.052, 0.088],
    [0.049, 0.084],
    [0.047, 0.063],
    [0.036, 0.017],
    [0, 0.018],
  ])
  const drink = cyl(scene, cocoa, x + 0.153, 0.798, z + 0.161, 0.049, 0.001)
  const sugar = mat(0xffeed2, 0.95)
  const marshmallows = Array.from({length: 5}, (_, i) => {
    const a = 2.4 * i
    const r = 0.015 * Math.sqrt(i)
    const piece = box(drink, sugar, r * Math.cos(a), 0.003, r * Math.sin(a), 0.016, 0.016, 0.017, 0.005)
    piece.rotation.y = a
    return piece
  })
  const steam = Array.from({ length: 4 }, () => glow(scene, 0, 0, 0, 0.025, 0xffefd8, 0))
  for (const [y, radius] of [[0.083, 0.0555], [0.087, 0.0527]]) {
    mesh(cup, new T.TorusGeometry(radius, 0.0008, 8, 64), brass, 0, y, 0).rotation.x = Math.PI / 2
  }
  tube(
    cup,
    china,
    [v(0.05, 0.067, 0), v(0.082, 0.07, 0), v(0.075, 0.041, 0), v(0.045, 0.022, 0)],
    0.006,
    20,
    8,
  )
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    for (const shift of [-1, 1]) {
      ball(
        cup,
        red,
        0.054 * Math.cos(a + shift * 0.07),
        0.059,
        0.054 * Math.sin(a + shift * 0.07),
        0.004,
        0.005,
        0.004,
        8,
      )
    }
  }
  shade(scene, x + 0.153, 0.72, z + 0.161, 0.234, 0.233)
  const binding = scanned('hide', 0x772719)
  const pages = cloth(0xe1c39a, 'linen')
  for (let i = 0; i < 2; i++) {
    const book = group(table, 0.204, 0.723 + 0.035 * i, -0.09)
    book.rotation.y = i * 0.32 - 0.16
    for (const y of [0, 0.031]) box(book, i ? binding : wood, 0, y, 0, 0.135, 0.004, 0.195, 0.002)
    box(book, pages, 0, 0.016, 0, 0.129, 0.027, 0.186)
    box(book, i ? binding : wood, 0.065, 0.016, 0, 0.01, 0.035, 0.195, 0.005)
    for (const t of [-0.08, -0.074, 0.063, 0.08]) box(book, brass, 0.0701, 0.016, t, 0.001, 0.026, 0.002)
  }
  // A pull chain terminating in a hollow brass finial under the shade.
  const chain = group(scene, x + 0.117, 1.17, z + 0.072)
  tube(chain, brass, [v(), v(0.002, -0.183, 0.002), v(0.003, -0.243, 0.002)], 0.0018)
  turned(
    chain,
    brass,
    [
      [0.011, 0],
      [0.014, 0.003],
      [0.009, 0.012],
      [0.004, 0.022],
    ],
    0.003,
    -0.263,
    0.002,
  )
  batch(chain)
  const bookmark = group(scene, x + 0.248, 0.777, z + 0.002)
  const silk = cloth(0x9d1f25, 'twill')
  box(bookmark, silk, 0, -0.022, 0.004, 0.018, 0.047, 0.001).rotation.x = -0.15
  ball(bookmark, brass, 0, -0.046, 0.0075, 0.005)
  return (t: number, g?: Game) => {
    const air = draft(t, x, z, g)
    const train = g?.mode === 'train' ? smooth(1 - Math.hypot(x - g.position.x, z - g.position.z) / 1.7) : 0
    chain.rotation.z = 0.009 * air + (0.005 + 0.04 * train) * Math.sin(6.11 * t + x)
    chain.rotation.x = 0.005 * Math.cos(5.87 * t + z)
    bookmark.rotation.x = -0.09 - 0.063 * air
    bookmark.rotation.z = 0.096 * draft(t - 0.14, x + 0.24, z, g)
    drink.rotation.z = train * 0.018 * Math.sin(18.7 * t)
    drink.rotation.x = train * 0.012 * Math.sin(23.3 * t)
    marshmallows.forEach((piece,i) => {
      piece.position.y = 0.003 + (0.0005 + 0.001 * train) * Math.sin(2.3*t + i)
      piece.rotation.z = 0.18 * Math.cos(t + i)
    })
    steam.forEach((wisp, i) => {
      const rise = (0.41 * t + 0.25 * i + Math.abs(x)) % 1
      const drift = rise * (0.02 * air + 0.013 * Math.sin(8 * rise - 2.6 * t + x))
      wisp.position.set(x + 0.153 + drift, 0.804 + 0.134 * rise, z + 0.161 + 0.006 * Math.cos(t + i))
      wisp.scale.set(0.016 + 0.044 * rise, 0.057 + 0.046 * rise, 1)
      wisp.material.opacity = 0.11 * Math.sin(Math.PI * rise) ** 2
    })
  }
}

export function library(wall: T.Group, pine: T.Material) {
  prop(wall, 'bookcase', pine, v(-2.981, 1.111, -2.36), v(0.623, 2.222, 1.03))
  const colors = [0x7a271c, 0x502d1a, 0x153932, 0x322028, 0x573b24, 0x253343]
  const books = colors.map((c) => scanned('hide', c, 0.18, 0.65))
  const gilding = mat(0xb88842, 0.58, 0.43)
  const labels = mat(0x251816, 0.73)
  const leaves = cloth(0xc3a16a, 'linen')
  for (const z of [-1.84, 0, 1.84]) {
    box(wall, pine, -2.95, 1.068, z, 0.66, 2.162, 0.04)
    box(wall, wood, -2.621, 1.066, z, 0.052, 2.11, 0.085, 0.011)
  }
  box(wall, pine, -2.936, 2.163, 0, 0.697, 0.08, 3.8, 0.018)
  for (let i = 0; i < 5; i++) {
    const y = i * 0.423
    box(wall, pine, -2.96, y, 0, 0.65, 0.036, 3.67)
    box(wall, wood, -2.635, y - 0.013, 0, 0.045, 0.055, 3.66, 0.009)
    for (const offset of [-1.84, 0]) {
      const stack = (i + (offset === 0 ? 1 : 0)) % 3 === 0
      const start = offset + 0.044
      const end = offset + 1.787
      let cursor = start
      if (stack) {
        for (let j = 0; j < 5; j++) {
          const volume = group(wall, -2.85, y + 0.053 + 0.067 * j, cursor + 0.154)
          volume.rotation.y = 0.07 * Math.sin(j * 45 + i)
          box(volume, books[(i + j) % 6], 0, 0, 0, 0.276, 0.064, 0.296, 0.003)
          box(volume, leaves, 0.14, 0, 0, 0.003, 0.051, 0.286)
        }
        cursor += 0.335
      }
      for (let j = 0; cursor < end - 0.046; j++) {
        const phase = 11 * i + 33.78 * j + offset
        const w = Math.min(end - cursor, 0.054 + 0.023 * Math.sin(phase))
        const h = 0.271 + 0.053 * Math.cos(phase * 0.32) + 0.046 * Math.sin(phase * 0.19)
        const book = group(wall, -2.693 + 0.027 * Math.sin(phase * 0.66), y + 0.02, cursor + w / 2)
        const leather = books[Math.floor((Math.sin(phase * 1.739) + 1) * 2.99)]
        box(book, leather, -0.148, h / 2, 0, 0.29, h, w - 0.002)
        cyl(book, leather, -0.003, h / 2, 0, w * 0.469, h, w * 0.469, 10).scale.x = 0.34
        const face = w * 0.16 - 0.003
        for (const t of [0.022, h - 0.021, h * 0.565, h * 0.825])
          box(book, gilding, face, t, 0, 0.002, 0.002, w * 0.76)
        if (j % 4 !== 1) {
          box(book, labels, face, 0.706 * h, 0, 0.002, 0.045, w * 0.71)
          for (const t of [-0.006, 0, 0.006])
            box(book, gilding, face + 0.001, 0.706 * h + t, 0, 0.002, 0.0016, t === 0 ? w * 0.34 : w * 0.53)
        }
        cursor += w
      }
    }
  }
}

export function mantel(hearth: T.Group, fire: T.Group) {
  const wool = cloth(0xb32124, 'broadcloth')
  const fur = cloth(0xffe6ba, 'mohair')
  const pine = mat(0x223718, 0.85)
  const berries = mat(0x9f0c12, 0.4)
  const stockings = [-0.87, -0.634, 0.697].map((x) => {
    const sock = group(fire, x, 1.076, 0.528)
    sock.rotation.z = 0.13 * Math.sin(x * 11)
    tube(sock, wool, [v(0, 0, -0.02), v(0.021, 0.026, 0.014), v(0.041, -0.055, 0.01)], 0.006)
    cyl(sock, wool, 0, -0.186, 0, 0.075, 0.253, 0.064, 16).scale.z = 0.4
    ball(sock, wool, -0.042, -0.311, 0, 0.114, 0.06, 0.034).rotation.z = 0.26
    ball(sock, fur, -0.136, -0.332, 0, 0.045, 0.057, 0.032)
    cyl(sock, fur, 0, -0.071, 0, 0.083, 0.075, 0.079, 18).scale.z = 0.51
    ball(hearth, brass, x, 1.076, 0.528, 0.017)
    const flex = hangingCloth(sock)
    return (t: number, air: number) => {
      const eddy = Math.sin((3.4 + x * 0.6) * t + x * 9.8)
      sock.rotation.z = 0.13 * Math.sin(x * 11) + 0.021 * air + 0.009 * eddy
      sock.rotation.x = -0.032 + 0.013 * Math.cos(t * 2.91 - x * 8)
      flex(0.003 * air, 0.0025 * eddy, 0.0014 * Math.sin(4.7 * t + x * 5.2))
    }
  })
  for (let i = 0; i <= 100; i++) {
    const x = -1 + i * 0.02
    const y = 1.155 + 0.019 * Math.sin(i * 0.15)
    for (const s of [-1, 1]) {
      const leaf = ball(
        hearth,
        pine,
        x,
        y + 0.024 * Math.cos(i * 32),
        0.472 + 0.021 * s,
        0.073,
        0.019,
        0.028,
        7,
      )
      leaf.rotation.set(0, s * 0.67, 0.421 * Math.sin(i))
    }
    if (i % 4 === 0) ball(hearth, i % 3 ? berries : brass, x, y + 0.014, 0.514, 0.019, 0.019, 0.019, 10)
  }
  return (t: number, g?: Game) => {
    const updraft = draft(t, 2.4, -1.15, g)
    for (const swing of stockings) swing(t, updraft)
  }
}
