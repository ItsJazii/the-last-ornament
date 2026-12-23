import { prop } from './props'
import * as T from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import {
  ball,
  batch,
  box,
  brass,
  cyl,
  glow,
  group,
  iron,
  mat,
  mesh,
  put,
  scanned,
  shade,
  texture,
  tube,
  v,
} from './geo'
import { iceRoute, keyNames, piers, floeX } from './crossing'
import { smooth, type Game, dt, gravity, jump } from './game'

function current(scene: T.Scene) {
  const water = new Reflector(new T.PlaneGeometry(12, 16), {
    textureWidth: 864,
    textureHeight: 486,
    multisample: 0,
  })
  const program = water.material as T.ShaderMaterial
  const flow = iceRoute().map(() => new T.Vector4())
  const splash = new T.Vector4()
  const footprint = new T.Vector4()
  program.uniforms.footprint = { value: footprint }
  program.uniforms.flow = { value: flow }
  program.uniforms.splash = { value: splash }
  program.uniforms.time = { value: 0 }
  program.uniforms.ripples = { value: texture('polish') }
  program.vertexShader =
    'varying vec2 riverUV;\n' +
    program.vertexShader.replace('vUv = textureMatrix', 'riverUV = position.xy; vUv = textureMatrix')
  program.fragmentShader = `
    varying vec2 riverUV;
    uniform sampler2D tDiffuse, ripples;
    uniform float time;
    uniform vec4 flow[${flow.length}], splash, footprint;
    varying vec4 vUv;
    void main(){
      vec2 p = riverUV * vec2(.31, 1.36);
      float a = texture2D(ripples,p+vec2(time*.043,time*.08)).r;
      float b = texture2D(ripples,p.yx*.63-vec2(.062*time,0.)).r;
      vec2 warp = vec2(.009*sin(p.y*49.+time+a*9.),.084*(a-b));
      // The reflector plane faces up and its local Y points upstream.
      vec2 world = vec2(riverUV.x, -2. - riverUV.y);
      int row = int(clamp(floor(-world.y / .336 + .5), 0., ${flow.length - 1}.));
      vec4 ice = flow[row];
      vec2 wake = world - ice.xy;
      float trailing = clamp(.5 - 10. * wake.x * ice.z, 0., 1.);
      float r = length(wake * vec2(.85, 1.));
      float band = (1. - smoothstep(.09,.165,abs(wake.y))) * (1. - smoothstep(.095,.32,r));
      float crest = band * (.11 + trailing) * ice.w * sin(173. * r - time * 9. + a * 3.);
      // The wave leaves each submerged edge, rounding the corners as
      // it propagates. The low side pushes more water than the high side.
      vec2 local = world - splash.xy;
      vec2 edge = local - clamp(local, -footprint.xy, footprint.xy);
      vec2 normal = edge / max(.002, length(edge));
      float dip = clamp(.56 + dot(normal, footprint.zw), .1, 1.);
      float d = length(edge) - .014 - splash.z * .43 + .021 * (a - b);
      float pulse = splash.w * dip * (1. - smoothstep(.0,.068,abs(d))) * sin(140. * d + b * 2.1);
      warp += .063 * wake * crest + .016 * normal * pulse;
      vec3 reflection = texture2D(tDiffuse,vUv.xy/vUv.w+warp).rgb;
      gl_FragColor = vec4(vec3(.011,.031,.047)+reflection*.56 + vec3(.064,.102,.117) * max(0.,crest + .26 * pulse),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  put(scene, water, 0, 0, -2).rotation.x = -Math.PI / 2
  return (g: Game, landing: number, launch: number, platform: T.Group) => {
    const time = g.riverTime
    program.uniforms.time.value = time
    for (let i = 0; i < flow.length; i++) {
      const pad = g.ice[i]
      const speed = (floeX(i, time + dt) - floeX(i, time - dt)) / (2 * dt)
      flow[i].set(pad.x, pad.z, speed, Math.abs(speed) * 2.4)
    }
    const age = g.grounded ? landing : launch
    const strength = g.grounded ? 1.14 * smooth((0.3 - age) / 0.18) : 0.62 * smooth((0.69 - age) / 0.43)
    const origin = floeX(g.index, time - Math.max(0, age) * 0.65)
    footprint.set(g.pad.w * 0.47, g.pad.d * 0.47, -8 * platform.rotation.z, 8 * platform.rotation.x)
    splash.set(origin, g.pad.z, age, g.pad.kind === 'ice' ? strength * smooth(age / 0.06) : 0)
    if (g.position.y < 0.045 && !g.grounded) {
      const entry = smooth((0.045 - g.position.y) / 0.057)
      footprint.set(0.016, 0.01, 0, -0.14)
      splash.set(g.position.x, g.position.z, entry * 0.085, entry * 1.4)
    }
  }
}

function letter(parent: T.Object3D, label: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffe2a2'
  ctx.textAlign = 'center'
  ctx.font = 'bold 102px Georgia'
  ctx.fillText(label, 64, 100)
  const material = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true })
  mesh(parent, new T.PlaneGeometry(0.032, 0.032), material, 0, 0.025, 0.016).castShadow = false
}

function beacon(scene: T.Scene, x: number, z: number, key: number) {
  const post = group(scene, x, 0.08, z)
  const glass = mat(0xffac57, 0.19, 0.26)
  glass.emissive.set(0xff9b32)
  prop(
    post,
    'signal',
    (x, y, z) => {
      if (y > 0.028 && y < 0.29 && Math.hypot(x, z) < 0.34) return glass
      return y > 0.291 || y < -0.151 ? iron : brass
    },
    v(0, 0.104, 0),
    v(0.093, 0.212, 0.093),
  )
  cyl(post, glass, 0, 0.14, 0, 0.024, 0.047, 0.022, 12)
  cyl(post, brass, 0, 0.209, 0, 0.002, 0.024)
  batch(post)
  const plate = group(post, 0, 0.209)
  box(plate, iron, 0, 0.025, 0.009, 0.046, 0.042, 0.009, 0.004)
  for (const y of [0.005, 0.045]) box(plate, brass, 0, y, 0.014, 0.046, 0.002, 0.002)
  batch(plate)
  letter(plate, keyNames[key])
  const ray = glow(post, 0, 0.15, 0.024, 0.268, 0xffab45)
  const phase = z * 4 + key * 2.31
  return (g: Game, row: number, impact: number) => {
    const time = g.riverTime
    const active = g.mode === 'signal' && row === g.signals && key === g.signal.lit
    const lit = row < g.signals
    const progress = !lit ? 0 : g.index === piers[row] ? 1 - g.landingHold / 0.35 : 1
    const lower = smooth((progress - 0.042 * key) / 0.91)
    const age = active ? (g.signal.clock % 39) * dt : 0
    const strike = Math.sin(age * 34) * Math.exp(-age * 9) * smooth((0.25 - age) / 0.08)
    const wind = gust(time, x, z)
    const jolt = impact * smooth(1 - Math.abs(x - g.position.x) / 0.37)
    const fall = Math.sin(lower * Math.PI) * (key - 0.85)
    // Flex at the base, then the little brass sign rings independently.
    post.position.y = 0.08 - 0.276 * lower
    post.visible = lower < 1
    post.rotation.x = -0.036 * jolt + 0.012 * strike + 0.006 * wind
    post.rotation.z = -0.013 * wind + 0.019 * fall + 0.032 * strike * Math.sin(phase)
    plate.rotation.z = 0.022 * wind - 0.108 * strike + 0.045 * jolt
    plate.rotation.y = 0.048 * Math.sin(phase + time * 2.7) * wind + 0.12 * strike
    const flame = 1 + 0.052 * Math.sin(time * 14.5 + phase) + 0.033 * Math.sin(time * 23.1 - phase)
    glass.emissiveIntensity = (active ? 7 + 2 * strike : lit ? 1.7 : 0.058) * flame
    ray.material.opacity = (active ? 0.91 : lit ? 0.36 : 0) * flame * (1 - lower)
    ray.scale.setScalar(0.268 * (1 + 0.23 * strike))
  }
}

// Gusts advect across the channel. Short reeds respond to fast eddies and
// displaced water, the crowns of the spruces lag behind the same front.
function gust(time: number, x: number, z: number) {
  const phase = 1.72 * time - 2.5 * x + z * 1.91
  return 0.28 + 0.52 * Math.sin(phase) + 0.26 * Math.sin(phase * 0.47 + z) + 0.14 * Math.sin(phase * 2.27 - x)
}

function bankPlants(plants: T.Group, trees: T.Group[]) {
  // Precompute bind weights in world space once. Snow caps and crossed
  // needle cards inherit the same trunk and branch displacement.
  type Span = {
    start: number
    weights: Float32Array
    reach: Float32Array
    material: T.Material
    phase: number
  }
  const counts = new Map<T.Material, number>()
  const roots = plants.children.map((root) => {
    const tree = root.name === 'spruce'
    const spans: Span[] = []
    root.traverse((part) => {
      if (!(part instanceof T.Mesh)) return
      const position = part.geometry.attributes.position
      const offset = counts.get(part.material) ?? 0
      counts.set(part.material, offset + position.count)
      spans.push({
        start: offset,
        weights: new Float32Array(position.count),
        reach: new Float32Array(position.count),
        material: part.material,
        phase: tree ? part.parent!.position.y * 11 : position.getY(position.count - 1) * 71,
      })
    })
    return { tree, origin: root.position, scale: root.scale.y, spans }
  })
  batch(plants)
  const buffers = new Map<T.Material, { position: T.BufferAttribute; rest: T.TypedArray }>()
  for (const part of plants.children) {
    const mesh = part as T.Mesh<T.BufferGeometry, T.Material>
    const position = mesh.geometry.getAttribute('position') as T.BufferAttribute
    position.setUsage(T.DynamicDrawUsage)
    buffers.set(mesh.material, { position, rest: position.array.slice() })
  }
  for (const { tree, origin, scale, spans } of roots) {
    for (const { start, weights, reach, material } of spans) {
      const { position } = buffers.get(material)!
      for (let j = 0; j < weights.length; j++) {
        const i = start + j
        const height = (position.getY(i) - origin.y) / scale
        const radius = Math.hypot(position.getX(i) - origin.x, position.getZ(i) - origin.z)
        weights[j] = (height / (tree ? 2.4 : 0.18)) ** 2
        reach[j] = tree ? smooth((radius / scale - 0.04) / 0.54) : weights[j]
      }
    }
  }
  return (g: Game, impact: number) => {
    const time = g.riverTime
    for (const tree of trees) {
      const { x, z } = tree.position
      const wind = gust(time - 0.36, x, z)
      tree.rotation.z = -0.016 * wind
      tree.rotation.x = 0.009 * wind + 0.003 * Math.sin(time * 2.37 + z)
    }
    for (const { tree, origin, scale, spans } of roots) {
      const { x, z } = origin
      const wind = gust(time - (tree ? 0.27 * scale : 0), x, z)
      const wave = tree ? 0 : impact * smooth(1 - Math.hypot(x - g.pad.x, z - g.pad.z) / 0.65)
      const sway = scale * (tree ? 0.048 : 0.027) * wind + Math.sign(x) * wave * 0.043
      const cross = 0.36 * sway + 0.006 * Math.sin(2.81 * time - z + x)
      for (const { start, weights, reach, material, phase } of spans) {
        const { position, rest } = buffers.get(material)!
        const vertices = position.array
        const local = Math.sin(5.1 * time - z * 4 + phase)
        const bend = 0.009 * local * wind
        for (let j = 0; j < weights.length; j++) {
          const k = 3 * (start + j)
          vertices[k] = rest[k] + sway * weights[j] + bend * reach[j]
          vertices[k + 1] = rest[k + 1] - (0.006 * wind * wind + bend) * reach[j]
          vertices[k + 2] = rest[k + 2] + cross * weights[j]
        }
      }
    }
    for (const { position } of buffers.values()) position.needsUpdate = true
  }
}

function banks(scene: T.Scene, snow: T.MeshStandardMaterial) {
  let seed = 761
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const woods = group(scene)
  const plants = group(scene)
  const trees: T.Group[] = []
  const spruce = mat(0xabc7ab)
  spruce.map = texture('sprig.png')
  spruce.side = T.DoubleSide
  spruce.alphaTest = 0.48
  const bark = scanned('oak', 0x72574b)
  const berry = mat(0xc52a23, 0.41)
  const votive = mat(0xffba51)
  votive.emissive.set(0xff943a).multiplyScalar(3.1)
  const rock = scanned('brick', 0x797068)
  const drift = snow.clone()
  drift.bumpMap = texture('fleece', 5, 23)
  const edge = (z: number, side: number) =>
    0.56 + 0.078 * Math.sin(z * 4 + side * 2) + 0.036 * Math.cos(9 * z) + 0.027 * Math.sin(14 * z * side)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      prop(
        woods,
        'bank',
        (_, y) => (y < -0.294 ? rock : snow),
        v(side * (0.77 + 0.062 * Math.sin(j)), 0.121, 0.63 - 0.806 * j),
        v(0.528, 0.32, 0.822),
      ).rotation.y = 0.086 * Math.sin(j * 2.8)
      const tall = 1.53 + 0.64 * Math.sin(8 * j + side)
      const crown = group(scene, side * (1.33 + 0.26 * Math.cos(j)), 0.242, 0.74 - 0.79 * j)
      trees.push(crown)
      prop(
        crown,
        'spruce',
        (_, y) => (y < -0.361 ? bark : snow),
        v(0, tall / 2, 0),
        v(0.91, tall, 0.94),
      ).rotation.y = j * 1.92
    }
    const bank = new T.PlaneGeometry(2, 9, 58, 250).rotateX(-Math.PI / 2)
    const positions = bank.attributes.position
    for (let k = 0; k < positions.count; k++) {
      const z = positions.getZ(k) - 3
      const t = positions.getX(k) * side + 1
      const x = edge(z, side) + t
      const slope = 0.38 * (1 - Math.exp(-3 * t))
      const hill = 0.09 * Math.sin(5 * x + z * 2) + 0.043 * Math.sin(9 * z + side * x * 9)
      const rime = 0.008 * Math.cos(z * 32 + 21 * x) + 0.003 * random()
      positions.setXYZ(k, x * side, slope + hill * Math.min(1, t * 3) + rime - 0.018, z)
    }
    bank.computeVertexNormals()
    mesh(woods, bank, drift)
    for (let i = 0; i < 53; i++) {
      const z = 1 - i * 0.16
      const x = side * (edge(z, side) + random() * 0.081)
      const h = 0.038 + random() * 0.076
      ball(woods, rock, x, -0.009, z, 0.12, h, 0.14, 12)
      ball(woods, snow, x + side * 0.016, h * 0.74, z, 0.111, h * 0.54, 0.126, 15)
      if (i % 5 === (side === 1 ? 1 : 3) && z > -4.24) {
        const foot = group(woods, x - side * 0.056, h, z)
        cyl(foot, brass, 0, 0.023, 0, 0.047, 0.016, 0.051, 6)
        cyl(foot, votive, 0, 0.073, 0, 0.034, 0.085, 0.034, 6)
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 3
          cyl(foot, brass, 0.035 * Math.sin(a), 0.075, 0.035 * Math.cos(a), 0.003, 0.091)
        }
        cyl(foot, brass, 0, 0.136, 0, 0.015, 0.044, 0.057, 6)
        ball(foot, snow, 0, 0.155, 0, 0.035, 0.016, 0.036)
        glow(scene, x - side * 0.09, h + 0.07, z, 0.35, 0xff942c, 0.54)
      }
      if (random() < 0.42) {
        const stem = group(plants, x - side * 0.075, 0, z)
        for (let j = 0; j < 14; j++) {
          const lean = 0.09 * (random() - 0.52)
          const high = 0.041 + random() * 0.14
          const tip = v(lean, high, random() * 0.07)
          if (j % 3 === 0) ball(stem, berry, tip.x, tip.y, tip.z, 0.0075, 0.008, 0.0075, 7)
          tube(
            stem,
            bark,
            [v(), v(lean * 0.37, high * 0.55, 0.006), tip],
            0.0012,
            4,
            3,
          )
        }
      }
      if (i % 4) continue
      const tree = group(plants, x + side * (0.33 + random() * 0.67), 0.13, z)
      tree.name = 'spruce'
      tree.scale.setScalar(0.56 + random() * 0.95)
      cyl(tree, bark, 0, 1.2, 0, 0.014, 2.4, 0.074, 9)
      for (let j = 0; j < 62; j++) {
        const a = j * 2.4
        const length = 0.52 * (1 - j / 75) * (0.7 + 0.3 * random())
        const branch = group(tree, 0, 0.24 + j * 0.033, 0)
        branch.rotation.set(0, a, -0.19 - random() * 0.39, 'YXZ')
        for (const angle of [0.38, 1.48]) {
          const needles = mesh(
            branch,
            new T.PlaneGeometry(length * 1.51, length * 0.57),
            spruce,
            length * 0.52,
            0,
            0,
          )
          needles.rotation.x = angle
          needles.castShadow = false
        }
        if (random() > 0.46)
          ball(branch, snow, length * 0.53, 0.04, 0, length * 0.53, 0.023, length * 0.14, 7)
      }
    }
  }
  batch(woods)
  const sway = bankPlants(plants, trees)
  const cabin = group(scene, 0, 0.02, -5.12)
  const siding = scanned('oak', 0xac7653, 3, 1)
  const amber = mat(0xffc17d)
  amber.emissive.set(0xff9c3c).multiplyScalar(2.1)
  box(cabin, snow, 0, -0.13, 0, 4, 0.42, 1.74, 0.16)
  prop(
    cabin,
    'cabin',
    (_, y) => (y > 0.148 ? snow : siding),
    v(0, 1.071, -0.584),
    v(2.248, 2.027, 2.75),
  ).rotation.y = -Math.PI / 2
  for (const side of [-1, 1]) {
    for (const level of [0, 1]) {
      const centre = side * (level ? 0.255 : 0.674)
      const height = level ? 1.175 : 0.565
      const front = level ? 0.371 : 0.485
      for (const dx of [-0.081, 0.081])
        for (const dy of [-0.084, 0.084])
          box(cabin, amber, centre + dx, height + dy, front, 0.138, 0.143, 0.026)
      glow(scene, centre, height, -5.12 + front + 0.041, 0.665, 0xffbe6a, 0.42)
    }
  }
  batch(cabin)
  for (const x of [-0.75, 0, 0.75]) glow(scene, x, 0.77, -4.48, 1.15, 0xff8f25, 0.52)
  return sway
}

// The lateral trajectory belongs to the simulation. Solve the plane height
// through the planted boot, then blend back to free heave on takeoff.
function rockIce(platform: T.Group, i: number, g: Game, impact: number, recoil: number) {
  const pad = g.ice[i]
  const time = g.riverTime
  const p = g.position
  const dx = p.x - pad.x
  const dz = p.z - pad.z
  const load = g.index === i ? impact - 0.66 * recoil : 0
  const pressure = g.index === i && g.grounded ? smooth((0.3 - g.landingHold) / 0.095) : 0
  const pin =
    smooth(1 - Math.abs(p.y - pad.y) / 0.06) *
    smooth((pad.w * 0.5 + 0.052 - Math.abs(dx)) / 0.044) *
    smooth((pad.d * 0.5 + 0.052 - Math.abs(dz)) / 0.044)
  const swell = time * (2.7 + 0.23 * Math.sin(i)) + i * 3.37
  const roll = 0.013 * Math.sin(swell) + 0.007 * Math.sin(swell * 1.83 + i)
  const pitch = 0.018 * Math.cos(swell + pad.x * 6)
  // The foot first drives the near edge down. The opposite edge follows
  // as the ice takes the full weight, then springs back on release.
  platform.rotation.x = pitch - (0.064 + 0.43 * dz) * load - pressure * dz * 0.29
  platform.rotation.z = roll - pressure * dx * (0.21 + 0.46 * impact) + 0.027 * load * Math.sin(i)
  const heave =
    0.0027 * Math.sin(swell - 0.91) + 0.0012 * Math.cos(swell * 1.35) + 0.008 * recoil * Number(i === g.index)
  const anchored =
    dz * Math.tan(platform.rotation.x) - (dx * Math.tan(platform.rotation.z)) / Math.cos(platform.rotation.x)
  platform.position.set(pad.x, pad.y + heave * (1 - pin) + anchored * pin, pad.z)
}

function pierMotion(platform: T.Group, oak: T.Material) {
  const deck = platform.children.find((part) => (part as T.Mesh).material === oak) as T.Mesh
  const boards = deck.geometry.getAttribute('position') as T.BufferAttribute
  boards.setUsage(T.DynamicDrawUsage)
  const timber = boards.array.slice()
  const support = Float32Array.from({ length: boards.count }, (_, i) =>
    smooth((0.215 - Math.abs(timber[3 * i])) / 0.11),
  )
  const cable = platform.children.find((part) => (part as T.Mesh).material === iron) as T.Mesh
  const position = cable.geometry.getAttribute('position') as T.BufferAttribute
  const rest = position.array.slice()
  position.setUsage(T.DynamicDrawUsage)
  // Every point on the same cable ring shares the same falloff.
  // Expand the travelling wave once so it needs only two trig calls per pier.
  const weights = new Float32Array(position.count)
  const sinPhase = new Float32Array(position.count)
  const cosPhase = new Float32Array(position.count)
  for (let i = 0; i < position.count; i++) {
    const t = (Math.floor(i / 7) % 13) / 12
    const phase = rest[3 * i] * 9 + platform.position.z
    weights[i] = 4 * t * (1 - t)
    sinPhase[i] = Math.sin(phase)
    cosPhase[i] = Math.cos(phase)
  }
  let settled = true
  return (g: Game, impulse: number) => {
    const time = g.riverTime
    // Short elastic wave across the planks, with the piling ends restrained.
    if (impulse || !settled) {
      const localZ = g.position.z - platform.position.z
      for (let i = 0; i < boards.count; i++) {
        const dx = timber[3 * i] - g.position.x
        const dz = timber[3 * i + 2] - localZ
        const distance = Math.sqrt(dx * dx + dz * dz)
        const bend = support[i] * smooth(1 - distance / 0.26) * Math.sin(29 * distance)
        boards.array[3 * i + 1] = timber[3 * i + 1] - 0.0018 * impulse * bend
      }
      boards.needsUpdate = true
      settled = !impulse
    }
    const wind = gust(time, 0, platform.position.z)
    const sinTime = Math.sin(time * 7.2)
    const cosTime = Math.cos(time * 7.2)
    const vertices = position.array
    for (let i = 0; i < position.count; i++) {
      const vibration = sinPhase[i] * cosTime + cosPhase[i] * sinTime
      const swing = 0.002 * wind + 0.001 * vibration + impulse * 0.007
      vertices[3 * i] = rest[3 * i] + weights[i] * swing
      vertices[3 * i + 1] = rest[3 * i + 1] + weights[i] * impulse * 0.005
    }
    position.needsUpdate = true
  }
}

function powder(scene: T.Scene) {
  const particles = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(36 * 3), 3)
  particles.setAttribute('position', position.setUsage(T.DynamicDrawUsage))
  const puff = put(
    scene,
    new T.Points(
      particles,
      new T.PointsMaterial({
        size: 0.0026,
        color: 0xe3f4ff,
        transparent: true,
        depthWrite: false,
      }),
    ),
  )
  puff.frustumCulled = false
  return (g: Game, landing: number) => {
    puff.visible = landing >= 0 && g.pad.kind === 'ice'
    if (!puff.visible) return
    puff.position.copy(g.position)
    puff.material.opacity = 0.87 * smooth(g.landingHold / 0.13)
    for (let i = 0; i < position.count; i++) {
      const t = Math.max(0, landing - (i % 4) * 0.008)
      const spread = 0.018 + t * (0.14 + (i % 7) * 0.042)
      const angle = i * 2.4 + g.index
      const h = t * (0.25 + (i % 9) * 0.049 - 2.45 * t)
      position.setXYZ(i, Math.cos(angle) * spread, Math.max(0, h), Math.sin(angle) * spread - t * 0.09)
    }
    position.needsUpdate = true
  }
}

export function winter(room: T.Scene) {
  const scene = new T.Scene()
  scene.environment = room.environment
  scene.environmentIntensity = 0.156
  scene.background = new T.Color(0x233c61)
  scene.fog = new T.FogExp2(0x566481, 0.144)
  put(scene, new T.DirectionalLight(0x80baff, 1.3), -1, 1, -2)
  const fill = put(scene, new T.PointLight(0xffb960, 0.137, 1.07, 2))
  for (const index of piers) {
    put(scene, new T.PointLight(0xffac4c, 0.22, 1.19), 0, 0.39, -0.336 * index - 0.19)
  }
  const water = current(scene)
  const distant = new T.MeshBasicMaterial({ map: texture('winter'), fog: false })
  mesh(scene, new T.PlaneGeometry(22, 9.6), distant, 0, 2.25, -8).castShadow = false
  const snow = mat(0xe4efff, 0.79)
  snow.color.set(0xaac3e0)
  snow.bumpMap = texture('fleece', 2, 2)
  snow.bumpScale = 0.0018
  const sway = banks(scene, snow)
  const oak = scanned('oak', 0xad7050, 1, 0.65)
  const ice = mat(0x87c2d5, 0.22, 0.21)
  ice.bumpMap = texture('vellum')
  ice.bumpScale = 0.0017
  const frost = snow.clone()
  frost.vertexColors = true
  frost.bumpScale = 0.00052
  const bells: ReturnType<typeof beacon>[][] = []
  const snowDust = powder(scene)
  const cables = new Map<number, ReturnType<typeof pierMotion>>()
  const pads = iceRoute().map((pad, i) => {
    const platform = group(scene, pad.x, pad.y, pad.z)
    if (pad.kind === 'ice') {
      const floe = prop(
        platform,
        'floe',
        (_, y) => (y > 0.21 ? frost : ice),
        v(0, -0.048, 0),
        v(pad.w, 0.097, pad.d),
      )
      // The exported peaks sit well above the snow on which Pip stands.
      // Pack down the top while retaining the broken ice along the sides.
      for (const part of floe.children) {
        const geometry = (part as T.Mesh).geometry
        const positions = geometry.attributes.position
        const colors = new T.BufferAttribute(new Float32Array(3 * positions.count), 3)
        for (let j = 0; j < positions.count; j++) {
          const x = positions.getX(j)
          const y = positions.getY(j)
          const z = positions.getZ(j)
          const edge = smooth((Math.max(Math.abs(x), Math.abs(z)) - 0.325) / 0.164)
          const powder = smooth((y - 0.207) / 0.173) * (1 - edge * 0.44)
          colors.setXYZ(j, 0.55 + 0.62 * powder, 0.72 + 0.38 * powder, 0.87 + 0.16 * powder)
          if (y < 0) continue
          const surface = 0.494 + (y - 0.31) * (0.18 + 0.41 * edge) - 0.046 * edge
          positions.setY(j, y < 0.2 ? (y * surface) / 0.2 : surface)
        }
        geometry.setAttribute('color', colors)
        geometry.computeVertexNormals()
      }
      floe.rotation.y = (i % 2) * Math.PI + 0.08 * Math.sin(i)
    } else {
      prop(platform, 'pier', oak, v(0, -0.012, 0), v(0.277, 0.139, 0.459)).rotation.y = Math.PI / 2
      for (let j = 0; j < 7; j++) {
        const z = (j - 3) * 0.039
        box(platform, oak, 0, -0.014, z, 0.45, 0.028, 0.038, 0.002)
        for (const x of [-0.185, 0.185]) cyl(platform, brass, x, 0.0003, z, 0.003, 0.001, 0.003, 8)
      }
      for (const side of [-1, 1]) {
        for (const z of [-0.099, 0.099]) {
          cyl(platform, oak, side * 0.211, -0.04, z, 0.017, 0.192)
          cyl(platform, brass, side * 0.211, 0.042, z, 0.018, 0.008)
          ball(platform, snow, side * 0.211, 0.056, z, 0.021, 0.009, 0.02)
        }
        tube(
          platform,
          iron,
          [v(side * 0.21, 0.046, 0.1), v(side * 0.21, 0.021, 0), v(side * 0.21, 0.046, -0.1)],
          0.002,
        )
      }
      if (i) bells.push([-0.134, 0, 0.134].map((x, key) => beacon(scene, x, pad.z - 0.112, key)))
    }
    batch(platform)
    if (pad.kind === 'pier') cables.set(i, pierMotion(platform, oak))
    return platform
  })
  const contact = shade(scene, 0, 0, 0, 0.12, 0.082)
  const flat = contact.quaternion.clone()
  const flakes = new T.BufferGeometry()
  const coords = new Float32Array(2100 * 3)
  let seed = 1973
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const fall = coords.map(() => random())
  const drift = new Float32Array(coords.length / 3).map(() => random())
  flakes.setAttribute('position', new T.BufferAttribute(coords, 3))
  scene.add(
    new T.Points(
      flakes,
      new T.PointsMaterial({ size: 0.0032, opacity: 0.69, transparent: true, depthWrite: false }),
    ),
  )
  let lastWind = -Infinity
  return (g: Game) => {
    const time = g.riverTime
    const lowering = g.signals > 0 && piers[g.signals - 1] === g.index
    const landing = g.landingHold > 0 && !lowering ? 0.3 - g.landingHold : -1
    const launch = g.grounded ? -1 : (jump - g.vy) / gravity
    const impact =
      landing < 0 ? 0 : Math.sin(24 * landing) * Math.exp(-6 * landing) * smooth(g.landingHold / 0.085)
    const recoil =
      launch < 0 ? 0 : Math.sin(17 * launch) * Math.exp(-5 * launch) * smooth((0.7 - launch) / 0.2)
    // The bank vegetation moves slowly. Sample it at 30 Hz while
    // the ice, water and planks under Holly update every frame.
    if (time < lastWind || time - lastWind >= 1 / 30 - 1e-6) {
      sway(g, impact - 0.58 * recoil)
      lastWind = time
    }
    snowDust(g, landing)
    pads.forEach((platform, i) => {
      const swing = cables.get(i)
      if (swing) swing(g, g.index === i ? impact - recoil : 0)
      else rockIce(platform, i, g, impact, recoil)
    })
    water(g, landing, launch, pads[g.index])
    const p = g.position
    const nearest = g.next && Math.abs(p.z - g.next.z) < Math.abs(p.z - g.pad.z) ? g.index + 1 : g.index
    contact.quaternion.multiplyQuaternions(pads[nearest].quaternion, flat)
    contact.position.set(p.x, g.pad.y + 0.001, p.z)
    contact.material.opacity = 0.76 * Math.max(0, 1 - (p.y - g.pad.y) * 10)
    contact.visible = p.y >= g.pad.y
    fill.position.set(0.09, 0.28, p.z + 0.04)
    bells.forEach((row, i) => {
      for (const ring of row) ring(g, i, g.index === piers[i] ? impact : 0)
    })
    for (let i = 0; i < coords.length; i += 3) {
      const phase = time * (0.12 + 0.15 * fall[i]) + fall[i + 1]
      const z = 1 - fall[i + 2] * 7
      const x = 4 * drift[i / 3] - 2
      const wind = gust(time, x, z)
      coords[i] = x + 0.088 * wind + 0.046 * Math.sin(phase * 6.6 + i)
      coords[i + 1] = 2 * (Math.ceil(phase) - phase)
      coords[i + 2] = z + 0.041 * wind + 0.027 * Math.cos(phase * 9.7 + i)
    }
    flakes.attributes.position.needsUpdate = true
    return scene
  }
}
