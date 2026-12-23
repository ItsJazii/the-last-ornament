import { prop, shape } from './props'
import { draft, library, mantel, planters, tablescape } from './furnishings'
import { hangingCloth } from './upholstery'
import type { Game } from './game'
import * as T from 'three'
import {
  v,
  put,
  scanned,
  lit,
  cloth,
  texture,
  mat,
  brass,
  iron,
  red,
  wood,
  ball,
  box,
  cyl,
  tube,
  batch,
  group,
  mesh,
  glow,
  radial,
  shade,
} from './geo'

function fairyLights(scene: T.Scene, wall: T.Group) {
  const wire = mat(0x302c16, 0.51)
  const bulbs = [0xffc465, 0xffe2a7, 0xff9042].map(color => {
    const glass = mat(color, 0.21)
    glass.emissive.set(color).multiplyScalar(5)
    return glass
  })
  const positions: number[] = []
  const colors: number[] = []
  function hang(start: T.Vector3, end: T.Vector3, dips: number, sag: number, spacing: number) {
    const steps = Math.round(start.distanceTo(end) / spacing)
    const points = []
    for (let i = 0; i <= steps; i++) {
      const position = start.clone().lerp(end, i / steps)
      const u = (i * dips / steps) % 1
      position.y -= sag * 4 * u * (1 - u)
      points.push(position)
      const {x, y, z} = position
      const tone = (i * 7 + Math.floor(i / 4)) % 5
      const glass = bulbs[tone < 3 ? 0 : tone - 2]
      cyl(wall, brass, x, y - 0.004, z, 0.0045, 0.009, 0.005, 6)
      ball(wall, glass, x, y - 0.016, z, 0.007, 0.011, 0.007, 8)
      positions.push(x, y - 0.016, z)
      colors.push(1, tone === 4 ? 0.23 : 0.44, 0.09)
    }
    tube(wall, wire, points, 0.002, steps * 2, 4)
  }
  hang(v(-2.19, 0.77, 1.11), v(-2.19, 0.77, 2.91), 3, 0.189, 0.085)
  hang(v(-2.582, 2.15, -1.79), v(-2.582, 2.15, 1.79), 4, 0.228, 0.095)
  hang(v(-1.9, 1.73, -2.61), v(1.9, 1.73, -2.61), 3, 0.27, 0.105)
  hang(v(2.356, 1.123, -2.12), v(2.356, 1.123, -0.18), 3, 0.104, 0.081)
  hang(v(-2.8, 2.42, 3.32), v(2.8, 2.42, 3.32), 4, 0.29, 0.12)

  // A single additive pass for the soft halos. The glass itself stays solid.
  const halos = new T.BufferGeometry()
  halos.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const tint = new T.Float32BufferAttribute(colors, 3)
  halos.setAttribute('color', tint)
  put(scene, new T.Points(halos, new T.PointsMaterial({
    size: 0.29, transparent: true, map: radial(), vertexColors: true,
    blending: T.AdditiveBlending, depthWrite: false,
  })))
  return (time: number, note: number, pulse: number) => {
    for (let i = 0; i < tint.count; i++) {
      const shimmer = 0.51 + 0.14 * Math.sin(time * 1.8 + i * 2.4) + 0.1 * Math.sin(time + i)
      const level = shimmer + (i % 5 === note ? pulse * 1.6 : 0)
      tint.setXYZ(i, level, level * colors[3*i+1], level * colors[3*i+2])
    }
    tint.needsUpdate = true
  }
}

function windowWall(scene: T.Scene, wall: T.Group) {
  const night = lit(0xfcffff)
  night.map = texture('winter')
  night.color.multiplyScalar(1.37)
  mesh(wall, new T.PlaneGeometry(10, 4.4), night, 0, 1.77, -4.72)
  const snow = new T.BufferGeometry()
  const dots: number[] = []
  const seed = (i: number) => T.MathUtils.euclideanModulo(43758.5453 * Math.sin(i * 12.9898), 1)
  for (let i = 0; i < 1500; i++) dots.push(seed(i) * 8 - 4, seed(i + 1500) * 3.7, -3.15 - seed(i + 3000))
  const pos = new T.Float32BufferAttribute(dots, 3)
  snow.setAttribute('position', pos)
  put(scene, new T.Points(snow, new T.PointsMaterial({ color: 0xd2edff, size: 0.011 })))
  prop(
    wall,
    'window',
    (_, y, z) => (Math.abs(z) > 0.421 || y > 0.43 || y < -0.468 ? wood : null),
    v(0, 1.677, -2.968),
    v(0.264, 3.34, 5.39),
  ).rotation.y = -Math.PI / 2
  const walnut = scanned('oak', 0x724b3a, 0.6, 1.8, 0.61, 0.29)
  for (let i = -2; i <= 2; i++) {
    for (const s of [-1, 1]) box(wall, wood, i * 1.17 + s * 0.048, 1.68, -2.912, 0.017, 3.4, 0.036, 0.006)
    for (let j = 0; j < 6; j++)
      box(wall, walnut, i * 1.17, 0.247 + j * 0.493, -2.906, 1.17, 0.017, 0.031, 0.003)
  }
  const drapes = [-1, 1].map((side) => {
    box(wall, wood, side * 2.95, 1.6, -3.03, 1.26, 3.6, 0.12)
    const curtain = prop(scene, 'curtain', matVelvet, v(side * 2.13, 1.83, -2.695), v(0.35, 3.14, 1.49))
    curtain.rotation.y = -Math.PI / 2
    curtain.scale.z = side
    const billow = hangingCloth(curtain)
    curtain.traverse((o) => (o.castShadow = false))
    return (t: number, g?: Game) => {
      const air = draft(t, side * 2.13, -2.69, g)
      const phase = t * (1.72 + 0.13 * side) + 4 * side
      billow(0.032 * air, 0.019 * Math.sin(phase), 0.017 * Math.cos(phase))
    }
  })
  for (let i = -6; i <= 6; i++)
    box(wall, walnut, i * 0.39, 1.68, -2.97, i % 3 ? 0.034 : 0.09, 3.4, 0.104, 0.007)
  for (let i = 0; i < 7; i++) box(wall, walnut, 0, 0.247 + i * 0.493, -2.959, 5, 0.043, 0.083, 0.008)
  // Fine reflected bars of warm light in the lower window glass.
  const glass = new T.MeshPhysicalMaterial({
    color: 0x8499b8,
    metalness: 0.61,
    roughness: 0.19,
    transparent: true,
    opacity: 0.091,
    depthWrite: false,
  })
  const pane = mesh(scene, new T.PlaneGeometry(4.75, 3.15), glass, 0, 1.8, -3.021)
  pane.castShadow = false
  box(wall, walnut, 0, 0.19, -2.82, 5, 0.021, 0.062, 0.006)
  box(wall, walnut, 0, 0.048, -2.82, 5, 0.086, 0.063, 0.005)
  for (let i = -18; i <= 18; i++)
    box(wall, walnut, i * 0.137, 0.287, -3.078, 0.164, 0.035 + 0.012 * Math.sin(i * 11), 0.12, 0.015)
  box(wall, wood, 0, 0.12, -2.94, 5, 0.24, 0.17)
  box(wall, walnut, 0, 0.241, -2.92, 5, 0.04, 0.31, 0.009)
  return (t: number, g?: Game) => {
    for (const move of drapes) move(t, g)
    for (let i = 0; i < pos.count; i++) {
      const fall = t * (0.12 + 0.071 * (i % 4))
      const drift = 0.11 * Math.sin(4 * fall + i) + 0.076 * Math.cos(t * 1.31 + dots[i * 3])
      pos.setX(i, dots[i * 3] + drift)
      pos.setY(i, T.MathUtils.euclideanModulo(dots[i * 3 + 1] - fall, 3.7))
    }
    pos.needsUpdate = true
  }
}
const matVelvet = scanned('mohair', 0x7b1420, 4, 5)
function hearth(scene: T.Scene, wall: T.Group) {
  const bricks = scanned('brick', 0xd9aa86, 0.59, 0.9, 0.81, 1.16)
  const hearth = group(wall, 2.965, 0, -1.15)
  hearth.rotation.y = -Math.PI / 2
  box(hearth, mat(0x261612), 0, 1.63, 0, 1.93, 3.3, 0.29)
  box(hearth, bricks, 0, 2.15, 0.167, 1.946, 2.41, 0.153, 0.021)
  const stone = scanned('brick', 0xf6d4b9, 1.6, 1.2, 0.86, 0.58)
  prop(
    hearth,
    'fireplace',
    (x, y, z) => {
      if (y < -0.416) return iron
      if (Math.abs(z) > 0.354 || y > 0.387) return wood
      return x < -0.029 ? bricks : stone
    },
    v(0, 0.576, 0.262),
    v(0.654, 1.152, 2.162),
  ).rotation.y = -Math.PI / 2
  box(hearth, iron, 0, 0.049, 0.336, 1.21, 0.094, 0.47, 0.012)
  const bark = scanned('oak', 0x613d29, 2, 2)
  prop(
    hearth,
    'logs',
    (_, y) => (y < -0.07 ? iron : bark),
    v(0, 0.165, 0.376),
    v(0.351, 0.221, 0.895),
  ).rotation.y = Math.PI / 2
  const fire = group(scene, 2.965, 0, -1.15)
  fire.rotation.y = -Math.PI / 2
  const stockings = mantel(hearth, fire)
  const clock = { value: 0 }
  // Two moving layers, each sampled in the rising air above the logs.
  for (const layer of [0, 1]) {
    const tongues = new T.ShaderMaterial({
      uniforms: { clock, layer: { value: layer } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        varying vec2 coord;
        void main(){
          coord = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }
      `,
      fragmentShader: `
        varying vec2 coord;
        uniform float clock,layer;
        float hash(vec2 p) {
          vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
          a+=dot(a,a.yzx+33.33);
          return fract((a.x+a.y)*a.z);
        }
        float noise(vec2 p){
          vec2 cell=floor(p);
          vec2 f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),
                     mix(hash(cell+vec2(0,1)),hash(cell+1.),f.x),f.y);
        }
        void main(){
          float y=coord.y;
          float t=clock*(1.2+.32*layer)+56.*layer;
          vec2 p=coord*vec2(10.,3.)-vec2(0.,t*2.);
          p.x+=(noise(p*.51)-.5)*(.71+y*3.);
          float turbulence=noise(p)+.5*noise(p*2.34)+.23*noise(p*5.2);
          float edge=abs(2.*coord.x-1.);
          float heat=1.18-.84*y-.33*edge-.62*turbulence-.15*layer;
          float mask=smoothstep(.02,.21,heat)*(1.-smoothstep(.65,1.,edge));
          mask*=smoothstep(.0,.09,y)*(1.-smoothstep(.66,.94,y));
          vec3 fire=mix(vec3(1.2,.063,.003),vec3(4.6,1.22,.072),smoothstep(.06,.31,heat));
          fire+=vec3(2.2,2.1,.65)*smoothstep(.31,.54,heat);
          gl_FragColor=vec4(fire*.68,mask);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
    const flames = mesh(fire, new T.PlaneGeometry(1.065, 0.787), tongues, 0, 0.492, 0.289 + 0.066 * layer)
    flames.castShadow = flames.receiveShadow = false
  }
  const aura = glow(fire, 0, 0.342, 0.472, 1.23, 0xff640e, 0.47)
  const coals = group(fire)
  const ember = mat(0x74310f, 1)
  ember.emissive.set(0xff4105).multiplyScalar(1.35)
  for (let j = 0; j < 110; j++) {
    const x = 0.396 * Math.sin(j * 3.83)
    ball(
      coals,
      j % 3 ? ember : iron,
      x,
      0.098 + 0.004 * Math.sin(j),
      0.436 + 0.042 * Math.sin(1.54 * j),
      0.013,
      0.009,
      0.014,
      6,
    )
  }
  batch(coals).traverse((o) => (o.castShadow = false))
  const light = put(scene, new T.PointLight(0xff9443, 4, 4.3), 2.16, 0.57, -1.1)
  const candles: Array<(time: number, air: number) => void> = []
  for (let j = -3; j <= 3; j++) {
    if (j === 0) continue
    const h = 0.159 + 0.068 * Math.cos(j * 4 + 0.32)
    cyl(hearth, matCream, j * 0.28, 1.154 + h / 2, 0.32, 0.04, h)
    cyl(hearth, iron, j * 0.28, 1.159 + h, 0.32, 0.002, 0.015)
    const wick = group(fire, j * 0.28, 1.16 + h, 0.32)
    ball(wick, litGold, 0, 0.024, 0, 0.011, 0.027, 0.011, 9).castShadow = false
    const bloom = glow(wick, 0, 0.026, 0, 0.33)
    candles.push((time, air) => {
      const flicker = Math.cos(time * (13.2 + 0.73 * j) + j * 4) + 0.52 * Math.sin(time * 24.2 - j)
      wick.rotation.z = 0.26 * air + 0.069 * flicker
      wick.scale.y = 1 + 0.126 * flicker
      bloom.material.opacity = 0.51 + 0.085 * flicker
    })
  }
  return (time: number, g?: Game) => {
    clock.value = time
    stockings(time, g)
    const air = draft(time, 2.6, -1.15, g)
    for (const move of candles) move(time, air)
    const flare = Math.sin(time * 9 + air) * 0.23 + 0.23 * Math.cos(time * 13)
    light.intensity = 3.12 + flare
    ember.emissiveIntensity = 1.03 + 0.38 * flare + 0.12 * Math.sin(time * 2.3)
    aura.material.opacity = 0.47 + flare * 0.22
  }
}
const matCream = mat(0xffce89),
  litGold = lit(0xffe8ab)
export function room(scene: T.Scene) {
  const walls = group(scene)
  const pine = mat(0x70402b, 0.43)
  pine.map = texture('oak', 2, 1)
  const floor = scanned('floor', 0xe5b691, 1.5, 1.5, 0.465, 0.46)
  box(walls, floor, 0, -0.022, 0, 7, 0.041, 7.2)
  const paper = cloth(0x563e2b, 'linen', 5)
  for (const s of [-1, 1]) {
    box(walls, paper, s * 3.45, 1.64, 0, 0.18, 3.5, 7.22)
    box(walls, pine, s * 3.34, 0.445, 0, 0.1, 0.92, 7.2)
    for (let j = -11; j <= 11; j++) box(walls, wood, 3.28 * s, 0.42, j * 0.32, 0.04, 0.9, 0.027)
    box(walls, wood, s * 3.28, 0.88, 0, 0.105, 0.066, 7)
  }
  box(walls, paper, 0, 1.63, 3.67, 7, 3.5, 0.122)
  prop(
    walls,
    'room',
    (_, y, z) => (y > 0.414 && Math.abs(z) < 0.49 ? pine : null),
    v(0, 1.805, 0),
    v(7.71, 3.89, 7.82),
  ).rotation.y = -Math.PI / 2
  const tick = mantelClock(scene, walls)
  // Candle houses along the skirting, visible from the ribbon.
  const pottery = [mat(0x983a29), mat(0xf0c78e), mat(0x2e5447)]
  const slate = mat(0x363539)
  const candle = lit(0xffb955)
  candle.color.multiplyScalar(3)
  const icing = cloth(0xfff6dd, 'fleece')
  for (let i = 0; i < 6; i++) {
    const x = -1.42 + i * 0.334
    const h = 0.177 + 0.046 * Math.sin(i * 7.8)
    const cottage = group(walls, x, 0, 2.887 + 0.075 * Math.cos(i * 2.8))
    cottage.rotation.y = 0.14 * Math.sin(i * 2)
    box(cottage, pottery[i%3], 0, h/2, 0, 0.214, h, 0.186, 0.005)
    box(cottage, pottery[i%3], 0, h, 0, 0.15, 0.15, 0.182).rotation.z = Math.PI / 4
    box(cottage, slate, 0.067, h + 0.076, 0.035, 0.035, 0.124, 0.035, 0.003)
    for (const side of [-1, 1]) {
      const roof = group(cottage, side * 0.062, h + 0.059, 0)
      roof.rotation.z = -side * Math.PI / 4
      box(roof, slate, 0, 0, 0, 0.184, 0.015, 0.22, 0.002)
      box(roof, icing, 0, 0.011, 0, 0.184, 0.015, 0.22, 0.007)
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        box(cottage, candle, side * 0.061 + dx * 0.012, h * 0.54 + dy * 0.014, -0.094, 0.019, 0.022, 0.003)
      }
    }
    box(cottage, wood, 0, 0.049, -0.094, 0.046, 0.098, 0.006)
    glow(scene, x, h * 0.58, cottage.position.z - 0.116, 0.35, 0xff912c, 0.26)
    shade(scene, x, 0.001, cottage.position.z, 0.39, 0.39)
  }
  const wreath = finishJoinery(scene, walls, pine)
  const snow = windowWall(scene, walls)
  const fire = hearth(scene, walls)
  const twinkle = fairyLights(scene, walls)
  const plants = planters(scene, walls)
  // Library, reading light and turned side table.
  library(walls, pine)
  const tables: Array<(t: number, g?: Game) => void> = []
  for (const x of [-2.26, 1.97]) {
    const z = x > 0 ? 1.63 : 0.49
    tables.push(tablescape(scene, walls, x, z))
    const shadeMat = cloth(0xc98547, 'linen', 2)
    shadeMat.emissive.set(0xf18d37)
    shadeMat.emissiveMap = texture('linen', 4, 1)
    prop(walls, 'lamp', (_, y) => (y > 0.08 ? shadeMat : brass), v(x, 1.074, z), v(0.479, 0.71, 0.479))
    put(scene, new T.PointLight(0xffbf70, 2.14, 3.06), x, 1.036, z)
    glow(scene, x, 1.076, z, 0.73, 0xff9441, 0.35)
    shade(scene, x, 0.001, z, 0.91, 0.91)
  }
  batch(walls)
  walls.traverse((o) => (o.castShadow = false))
  const rug = scanned('pile', 0xf4e4d8, 5.6, 7.1, 0.93, 1.24)
  rug.bumpMap = rug.map
  rug.bumpScale = 0.0012
  rug.map = texture('rug')
  const carpet = shape('rug', 0.007, 2.91, 2.22)
    .rotateZ(Math.PI / 2)
    .rotateY(Math.PI / 2)
  const { uv, position } = carpet.attributes
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, position.getX(i) / 2.22 + 0.5, position.getZ(i) / 2.91 + 0.5)
  mesh(scene, carpet, rug, 0.854, -0.0005, -0.194)
  for (const sign of [-1, 1]) {
    shade(scene, sign * 2.91, 0.0002, 0, 1.77, 7.32, 0.84)
    shade(scene, sign * 1.781, 0.0047, 1.67, 1.52, 3.1, 0.66)
  }
  shade(scene, 0, 0.004, -2.47, 6.25, 1.51, 0.77)
  shade(scene, -1.45, 0.004, 1.274, 1.213, 1.2, 0.74)
  shade(scene, -0.61, 0.004, 1.987, 1.824, 1.1, 0.87)
  // Cold light pools beneath the sill, grazing the polished floorboards.
  put(scene, new T.PointLight(0x8ec1ff, 2.62, 3.31), -0.74, 1.46, -2.67)
  const fringe = group(scene)
  const yarn = cloth(0xc6ab85, 'linen')
  for (const side of [-1, 1]) {
    for (let i = 0; i < 334; i++) {
      const x = -0.254 + i * 0.00665
      const z = -0.194 + side * 1.455
      const end = z + side * (0.041 + 0.005 * Math.sin(i * 44))
      tube(
        fringe,
        yarn,
        [
          v(x, 0.002, z),
          v(x + 0.003 * Math.sin(i), 0.001, z + side * 0.012),
          v(x + 0.008 * Math.sin(i * 0.1), 0, end),
        ],
        0.0024,
        4,
        4,
      )
    }
  }
  batch(fringe).traverse((o) => (o.castShadow = false))
  const tassels = (fringe.children[0] as T.Mesh).geometry.attributes.position
  const rest = tassels.clone()
  const free = new Float32Array(rest.count)
  for (let i = 0; i < rest.count; i++) {
    const extension = Math.abs(rest.getZ(i) + 0.194) - 1.455
    free[i] = T.MathUtils.smoothstep(extension, 0, 0.042)
  }
  let disturbed = false
  return (t: number, _delta: number, final: number, g?: Game, note = -1, pulse = 0) => {
    twinkle(t, note, pulse)
    snow(t, g)
    fire(t, g)
    plants(t, g)
    tick(t, final)
    wreath(t, g)
    for (const move of tables) move(t, g)
    // The engine passes over the loose pile twice along this run.
    const passing = g?.mode === 'train'
    if (passing || disturbed) {
      const tuftSize = rest.count / (334 * 2)
      for (let start = 0; start < rest.count; start += tuftSize) {
        const x = rest.getX(start),
          z = rest.getZ(start)
        const air = passing ? draft(t, x, z, g) - draft(t, x, z) : 0
        for (let i = start; i < start + tuftSize; i++) {
          tassels.setX(i, rest.getX(i) + free[i] * air * 0.0019)
          tassels.setY(i, rest.getY(i) + free[i] * Math.abs(air) * 0.0012)
        }
      }
      tassels.needsUpdate = true
      disturbed = passing
    }
  }
}

function mantelClock(scene: T.Scene, wall: T.Group) {
  const frame = group(wall, 2.604, 1.37, -1.15)
  frame.rotation.y = -Math.PI / 2
  prop(frame, 'clock', wood, v(0, 0.016, -0.053), v(0.171, 0.483, 0.443)).rotation.y = -Math.PI / 2
  for (const [index, material] of [wood, brass, matCream].entries()) {
    cyl(
      frame,
      material,
      0,
      0,
      0.034 * index,
      0.202 - index * 0.022,
      0.112 - index * 0.038,
      0.202 - index * 0.022,
      60,
    ).rotation.x = Math.PI / 2
  }
  for (let i = 0; i < 60; i++) {
    const a = (i * Math.PI) / 30
    box(
      frame,
      iron,
      0.139 * Math.sin(a),
      0.139 * Math.cos(a),
      0.088,
      i % 5 ? 0.002 : 0.007,
      i % 5 ? 0.009 : 0.025,
      0.002,
    ).rotation.z = -a
  }
  box(frame, iron, 0, 0.042, 0.091, 0.009, 0.091, 0.003)
  ball(frame, brass, 0, 0, 0.102, 0.014)
  const hand = group(scene, 2.51, 1.37, -1.15)
  hand.rotation.order = 'YXZ'
  hand.rotation.y = -Math.PI / 2
  box(hand, iron, 0, 0.05, 0, 0.004, 0.151, 0.004)
  const seconds = group(scene, 2.505, 1.37, -1.15)
  seconds.rotation.order = 'YXZ'
  seconds.rotation.y = -Math.PI / 2
  box(seconds, red, 0, 0.045, 0, 0.0023, 0.181, 0.002)
  ball(seconds, brass, 0, -0.037, 0, 0.008)
  return (t: number, final: number) => {
    const midnight = T.MathUtils.smoothstep(final, 1.4, 4.15)
    hand.rotation.z = 0.105 * (1 - midnight)
    const beat = t % 1
    const tick = Math.floor(t) + T.MathUtils.smoothstep(beat, 0, 0.085)
    const target = Math.ceil((t - final + 4.15) / 60) * 60
    seconds.rotation.z = (-Math.PI / 30) * T.MathUtils.lerp(tick, target, midnight)
  }
}

function finishJoinery(scene: T.Scene, wall: T.Group, pine: T.Material) {
  box(wall, pine, 0, 0.463, 3.55, 7, 0.94, 0.097)
  for (let i = -10; i <= 10; i++) {
    box(wall, wood, i * 0.32, 0.461, 3.483, 0.028, 0.86, 0.047)
  }
  for (const y of [0.068, 0.893, 0.938, 3.25]) {
    box(wall, wood, 0, y, 3.483, 6.68, 0.051, 0.075, 0.009)
  }
  const door = group(wall, 0.46, 0, 3.44)
  prop(door, 'door', wood, v(0, 1.218, 0), v(0.275, 2.436, 1.345)).rotation.y = Math.PI / 2
  ball(door, brass, 0.495, 0.989, -0.167, 0.047)
  const evergreen = mat(0x243516, 0.92)
  mesh(door, new T.TorusGeometry(0.281, 0.068, 9, 56), evergreen, 0, 1.65, -0.217)
  for (let i = 0; i < 92; i++) {
    const a = i * 2.4,
      r = 0.288 + 0.048 * Math.sin(i * 1.25)
    const x = r * Math.sin(a),
      y = 1.65 + r * Math.cos(a)
    ball(door, evergreen, x, y, -0.238, 0.051, 0.104, 0.058, 7).rotation.z = -a + 0.84
    if (i % 4 === 0) ball(door, i % 8 ? red : brass, x, y, -0.292, 0.03, 0.03, 0.03, 10)
  }
  for (const side of [-1, 1])
    ball(door, red, 0.055 * side, 1.366, -0.312, 0.084, 0.045, 0.022).rotation.z = side * 0.32
  const bell = group(scene, 0.46, 1.363, 3.11)
  tube(bell, red, [v(), v(0.014, -0.026, 0), v(0, -0.052, 0)], 0.004)
  cyl(bell, brass, 0, -0.076, 0, 0.016, 0.049, 0.035)
  ball(bell, iron, 0, -0.103, 0, 0.009)
  batch(bell)
  return (t: number, g?: Game) => {
    const wind = draft(t, 0.46, 3.11, g)
    bell.rotation.z = 0.035 * wind + 0.015 * Math.sin(t * 8.2)
    bell.rotation.x = 0.013 * Math.sin(t * 6.9 + 0.48)
  }
}
