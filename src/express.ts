import * as T from 'three'
import { ball, box, brass, cyl, glow, iron, mat, pane, red, texture, tube, v } from './geo'
import { Game, smooth, track, trainSpeed } from './game'
import { prop } from './props'

const enamel = new T.MeshPhysicalMaterial({
  color: 0x104539, roughness: 0.36, metalness: 0.36, clearcoat: 0.54, clearcoatRoughness: 0.23,
})
const nickel = mat(0xb9b2a5, 0.27, 0.8)
const polished = mat(0xffc465, 0.24, 0.76)
const glass = mat(0xfdc16b, 0.19, 0.21)
glass.emissive.set(0xffae42)
const enamelRed = mat(0x871c19, 0.29, 0.36)

export function locomotive(body: T.Group) {
  const scratches = texture('polish', 2, 2)
  scratches.colorSpace = T.NoColorSpace
  for (const finish of [enamel, enamelRed, polished, nickel]) {
    finish.bumpMap = scratches
    finish.bumpScale = 0.000024
  }
  // Retain the curved cab and pilot of the sculpt. Fit the boiler along the centreline.
  prop(body, 'engine', (x, y) => {
    if (y < -0.24) return x > 0.41 ? iron : null
    if (x > -0.095) return null
    return y > 0.33 ? iron : enamelRed
  }, v(0, 0.098, 0), v(0.299, 0.177, 0.132)).rotation.y = Math.PI / 2
  box(body, iron, 0, 0.058, 0, 0.127, 0.016, 0.277, 0.003)
  box(body, enamelRed, 0, 0.055, -0.14, 0.136, 0.018, 0.013, 0.002)
  function barrel(material: T.Material, y: number, z: number, radius: number, depth: number) {
    cyl(body, material, 0, y, z, radius, depth, radius, 48).rotation.x = Math.PI / 2
  }
  barrel(enamel, 0.1, -0.04, 0.041, 0.152)
  barrel(iron, 0.1, -0.11, 0.042, 0.039)
  for (const z of [-0.128, -0.091, -0.05, -0.01, 0.023]) barrel(polished, 0.1, z, 0.043, 0.003)
  barrel(polished, 0.1, -0.13, 0.035, 0.004)
  barrel(iron, 0.1, -0.133, 0.032, 0.004)
  barrel(polished, 0.1, -0.137, 0.012, 0.005)
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8
    ball(body, nickel, Math.cos(a) * 0.029, 0.1 + Math.sin(a) * 0.029, -0.135, 0.0017, 0.0017, 0.0017, 8)
  }
  // Flared stack, regulator dome, whistle and lamp.
  cyl(body, iron, 0, 0.155, -0.097, 0.014, 0.045, 0.018)
  cyl(body, iron, 0, 0.179, -0.097, 0.023, 0.024, 0.014)
  cyl(body, polished, 0, 0.19, -0.097, 0.024, 0.005)
  cyl(body, iron, 0, 0.193, -0.097, 0.02, 0.002)
  cyl(body, brass, 0, 0.148, -0.032, 0.017, 0.026, 0.019)
  ball(body, polished, 0, 0.16, -0.032, 0.017, 0.009, 0.017)
  cyl(body, polished, 0, 0.15, 0.006, 0.004, 0.041)
  cyl(body, brass, 0, 0.168, 0.006, 0.006, 0.012)
  barrel(brass, 0.149, -0.128, 0.015, 0.021)
  barrel(polished, 0.149, -0.14, 0.016, 0.004)
  ball(body, pane, 0, 0.149, -0.143, 0.012, 0.012, 0.004)
  box(body, glass, 0, 0.124, 0.086, 0.091, 0.056, 0.071, 0.002)
  for (const side of [-1, 1]) {
    const x = side * 0.053
    for (const y of [0.064, 0.068]) box(body, polished, side * 0.063, y, 0, 0.003, 0.0015, 0.273)
    tube(body, polished, [v(x, 0.125, 0.039), v(x, 0.121, -0.09), v(x, 0.11, -0.114), v(x, 0.068, -0.119)], 0.002)
    for (const z of [-0.085, -0.029, 0.012]) {
      cyl(body, nickel, side * 0.042, 0.122, z, 0.0016, 0.024).rotation.z = Math.PI / 2
    }
    for (const z of [0.047, 0.084, 0.122]) {
      box(body, polished, side * 0.065, 0.133, z, 0.0025, 0.057, 0.0025)
    }
    for (const y of [0.101, 0.162]) box(body, polished, side * 0.065, y, 0.085, 0.002, 0.003, 0.079)
    cyl(body, iron, x, 0.055, -0.149, 0.008, 0.01).rotation.x = Math.PI / 2
    for (let k = 0; k < 7; k++) {
      ball(body, polished, side * 0.065, 0.056, k * 0.038 - 0.114, 0.0017, 0.0017, 0.0017, 7)
    }
  }
}

export function coach(body: T.Group) {
  prop(body, 'car', (_, y) => (y < -0.22 || y > -0.08 ? null : red),
    v(0, 0.084, 0), v(0.14, 0.115, 0.307))
  box(body, iron, 0, 0.056, 0, 0.131, 0.018, 0.264, 0.004)
  box(body, enamelRed, 0, 0.092, 0, 0.14, 0.057, 0.265, 0.004)
  box(body, enamel, 0, 0.128, 0, 0.158, 0.024, 0.285, 0.005)
  for (let j = -1; j <= 1; j++) box(body, enamel, 0, 0.1396, j * 0.089, 0.118, 0.002, 0.087, 0.0009)
  for (const side of [-1, 1]) {
    for (const y of [0.065, 0.069, 0.12, 0.135]) {
      box(body, polished, side * (y > 0.12 ? 0.079 : 0.07), y, 0, 0.002, 0.0016, 0.266)
    }
    for (let j = -2; j <= 2; j++) {
      const z = j * 0.051
      const x = 0.071 * side
      box(body, iron, x, 0.094, z, 0.003, 0.042, 0.036, 0.001)
      box(body, j % 2 ? glass : pane, x * 1.026, 0.094, z, 0.001, 0.037, 0.031)
      box(body, brass, x * 1.039, 0.094, z, 0.001, 0.041, 0.002)
      box(body, brass, x * 1.039, 0.101, z, 0.001, 0.002, 0.033)
      for (const end of [-1, 1]) box(body, brass, x, 0.086, z + 0.017 * end, 0.004, 0.024, 0.002)
    }
  }
}

export function exhaust(scene: T.Scene, body: T.Group) {
  const lamp = glow(body, 0, 0.149, -0.151, 0.119, 0xffc46b)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  for (let i = 0; i < 68; i++) {
    const r = 36 * Math.sqrt(i / 68)
    const x = 64 + Math.cos(i * 2.4) * r
    const y = 64 + Math.sin(i * 2.4) * r
    const grad = ctx.createRadialGradient(x, y, 0, x, y, 16 + 12 * Math.sin(i * 3.7))
    grad.addColorStop(0, '#fff9ed67')
    grad.addColorStop(1, '#fff9ed00')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 128, 128)
  }
  const map = new T.CanvasTexture(canvas)
  const puffs = Array.from({ length: 18 }, () => {
    const material = new T.SpriteMaterial({ map, depthWrite: false, transparent: true })
    const puff = new T.Sprite(material)
    scene.add(puff)
    return puff
  })
  return (g: Game) => {
    lamp.visible = g.leverOn
    const speed = g.trainVelocity / trainSpeed
    puffs.forEach((puff, i) => {
      const age = (g.travel / 0.026 + i) % puffs.length
      puff.visible = speed > 0 && !g.rescue && age * 0.026 < g.travel
      if (!puff.visible) return
      const t = age / puffs.length
      const p = track(g.travel + 0.721 - 0.022 * age)
      puff.position.set(p.x + 0.023 * t * Math.sin(i * 6.9 + t * 4), 0.193 + 0.245 * t, p.z + 0.018 * t * Math.cos(i * 0.67))
      const width = 0.046 + 0.19 * t
      puff.scale.set(width, width * (1.31 + 0.18 * Math.cos(i)), 1)
      puff.material.rotation = i * 1.85 + 2.4 * t
      puff.material.opacity = (0.19 + 0.048 * Math.sin(i * 2.1)) * speed * smooth(1 - t) * smooth(t * 28)
    })
  }
}
