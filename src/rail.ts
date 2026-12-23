import { coach, exhaust, locomotive } from './express'
import { prop, shape } from './props'
import * as T from 'three'
import { Game, track, circumference, climb, treeZ, Pad, smooth, clamp, paw, stop, trainSpeed } from './game'
import { pawLoad, pawTravel } from './cat'
import {
  tin,
  texture,
  shade,
  mesh,
  skin,
  cord,
  iron,
  brass,
  wood,
  pane,
  mat,
  group,
  ball,
  cyl,
  box,
  batch,
  tube,
  v,
  put,
} from './geo'

const wrapping = ['berry', 'evergreen', 'kraft'].map((name) => {
  const m = mat(0xfff5e6, 0.63)
  m.map = texture(name)
  m.bumpMap = m.map
  m.bumpScale = 0.00015
  return m
})
const satin = mat(0xc99a54, 0.52, 0.29)
const crease = mat(0x411912)
const velvet = mat(0x801115, 0.65)
for (const ribbon of [satin, velvet]) {
  ribbon.map = texture('twill', 3, 0.69)
  ribbon.bumpMap = ribbon.map
  ribbon.bumpScale = 0.00024
  ribbon.side = T.DoubleSide
}

// The route and tree flatten their gift groups after setting the final
// angles. Keep the mount transforms and instance the free ends separately.
type Parcel = { mount: T.Group; pad: Pad; ribbon: T.Material; sculpted: boolean }
const parcels = new WeakMap<T.Object3D, Parcel[]>()

function instances(scene: T.Scene, geometry: T.BufferGeometry, material: T.Material, count: number) {
  const set = new T.InstancedMesh(geometry, material, count)
  set.instanceMatrix.setUsage(T.DynamicDrawUsage)
  set.castShadow = set.receiveShadow = true
  scene.add(set)
  return set
}

function parcelMotion(scene: T.Scene) {
  const packages = parcels.get(scene) ?? []
  const tail = new T.PlaneGeometry(1, 1, 6, 22)
  const { position, uv } = tail.attributes
  for (let i = 0; i < position.count; i++) {
    const edge = uv.getX(i) - 0.5
    const t = 1 - uv.getY(i)
    const curl = t * t
    const cut = t - (0.5 - Math.abs(edge)) * 0.42 * t ** 6
    const turn = 0.86 * curl
    position.setXYZ(
      i,
      0.084 * edge * Math.cos(turn) + 0.072 * curl,
      -0.245 * cut,
      0.041 * Math.sin(t * 2.5) + curl * (0.043 + 0.084 * edge * Math.sin(turn)),
    )
  }
  tail.computeVertexNormals()
  const end = new T.Object3D()
  const sets = [satin, velvet].map((mat) => {
    const matches = packages.filter((p) => p.ribbon === mat)
    const tails = instances(scene, tail, mat, matches.length)
    tails.name = 'Free ribbon ends'
    return { tails, matches }
  })
  return (g: Game) => {
    for (const { tails, matches } of sets) {
      matches.forEach(({ mount, pad, sculpted }, index) => {
        const { x, y, z, w, d } = pad
        const rider = g.grounded && g.pad === pad
        const hit = rider ? Math.sin((Math.PI * g.squash) / 0.14) : 0
        const turn = mount.rotation.y
        // The sculpted package has a recessed lip below its raised bow.
        const height = sculpted ? y * 0.9 : y
        const lip = sculpted ? d * 0.456 : d * 0.5 + 0.0015
        // The box compresses from the lid down, keeping the base planted.
        const sink = 0.00083 * hit
        if (mount.parent === scene) mount.scale.y = 1 - sink / y
        const dx = g.position.x - x
        const dz = g.position.z - z
        const near = smooth(1 - Math.hypot(dx, dz) / 0.47)
        const draft = near * (g.mode === 'slide' ? 0.3 : g.mode === 'train' ? 0.23 : 0)
        const phase = x * 31 + z * 11
        const breeze = 0.027 * Math.sin(g.time * (2.3 + w) + phase) + 0.012 * Math.sin(g.time * 4.1 - z * 9)
        const latch = pad.kind === 'station' && g.leverOn ? smooth((g.time - g.pulledAt) / 0.24) : 0
        const flex = breeze + 0.21 * hit + draft + 0.14 * Math.sin(Math.PI * latch)
        end.position.set(x, height - sink, z)
        end.rotation.set(-0.042 - flex, turn, 0.13 + 0.29 * flex + draft * Math.sin(phase), 'YXZ')
        end.position.x += Math.sin(turn) * lip
        end.position.z += Math.cos(turn) * lip
        end.scale.setScalar(w)
        end.updateMatrix()
        tails.setMatrixAt(index, end.matrix)
      })
      tails.instanceMatrix.needsUpdate = true
    }
  }
}

export function gift(scene: T.Object3D, p: Pad, i: number, bow = false) {
  const { x, y, z, w, d } = p
  const g = group(scene, x, 0, z)
  const paper = wrapping[i % 3]
  const ribbon = i % 3 === 2 ? velvet : satin
  const root = scene.parent ?? scene
  if (!parcels.has(root)) parcels.set(root, [])
  parcels.get(root)!.push({ mount: g, pad: p, ribbon, sculpted: bow && i % 2 === 0 })
  if (bow && i % 2 === 0) {
    prop(g, 'gift', (x) => (x > 0.356 ? ribbon : paper), v(0, y * 0.55, 0), v(y * 1.1, w, d)).rotation.z =
      Math.PI / 2
    return g
  }
  const base = box(g, paper, 0, y * 0.48, 0, w * 0.99, y * 0.96, d * 0.99, 0.003)
  const lid = box(g, paper, 0, y - 0.014, 0, w, 0.028, d, 0.002)
  for (const part of [base, lid]) {
    const { uv, position, normal } = part.geometry.attributes
    for (let j = 0; j < uv.count; j++) {
      const top = Math.abs(normal.getY(j)) > 0.7
      const u = Math.abs(normal.getX(j)) > 0.7 ? position.getZ(j) : position.getX(j)
      const v = top ? position.getZ(j) : position.getY(j) + part.position.y
      uv.setXY(j, 0.5 + u * 3.88, v * 3.88)
    }
  }
  for (const side of [-1, 1]) {
    box(g, ribbon, w * 0.5 * side, y / 2, 0, 0.003, y, d * 0.119, 0.0007)
    box(g, ribbon, 0, y / 2, d * 0.5 * side, w * 0.119, y, 0.003, 0.0007)
    for (const edge of [-1, 1]) {
      const hem = i % 3 === 2 ? satin : velvet
      const stripeX = side * w * 0.049,
        stripeZ = side * d * 0.049
      box(g, hem, edge * w * 0.501, y * 0.5, stripeZ, 0.0032, y, 0.00089)
      box(g, hem, stripeX, y * 0.5, edge * d * 0.501, 0.00089, y, 0.0032)
      box(g, hem, stripeX, y + 0.00087, edge * d * 0.28, 0.00089, 0.00016, d * 0.44)
      box(g, hem, edge * w * 0.28, y + 0.00057, stripeZ, w * 0.44, 0.00016, 0.00089)
    }
    if (bow) {
      // Fold a single wide strip, returning to the knot with a half twist.
      const strip = new T.PlaneGeometry(1, 1, 32, 7)
      const { position, uv } = strip.attributes
      for (let j = 0; j < position.count; j++) {
        const a = uv.getX(j) * Math.PI
        const edge = uv.getY(j) - 0.5
        const span = (0.286 + side * 0.032) * Math.sin(a)
        const lift = 0.041 + 0.135 * Math.sin(a) + 0.068 * Math.sin(2 * a)
        position.setXYZ(
          j,
          side * w * (span + 0.015 * edge * Math.sin(2 * a)),
          y + w * (lift + 0.019 * edge * Math.sin(3 * a) + 0.026 * edge ** 2),
          w * (0.113 * edge + 0.044 * Math.sin(2 * a)),
        )
      }
      strip.computeVertexNormals()
      mesh(g, strip, ribbon)
    }
  }
  box(g, ribbon, 0, y, 0, w, 0.001, d * 0.119)
  box(g, ribbon, 0, y + 0.0003, 0, w * 0.119, 0.001, d)
  if (bow) {
    box(g, ribbon, 0, y + 0.051 * w, 0, 0.113 * w, 0.097 * w, 0.127 * w, 0.028 * w)
    for (const side of [-1, 1]) {
      const fold = box(
        g,
        ribbon,
        w * side * 0.136,
        y + 0.008 * w,
        w * 0.105,
        w * 0.284,
        0.004,
        w * 0.077,
        0.001,
      )
      fold.rotation.y = -side * 0.53
    }
  }
  // Shadow line below the overhanging lip.
  box(g, crease, 0, y - 0.029, 0, w * 0.994, 0.0022, d * 0.994)
  return batch(g)
}
// The exported toy has a rigid, capped hoop. Open the centre of the upper
// cap to give the stretched hide room to flex below the lip.
function prepareDrum(drum: T.Group) {
  prop(
    drum,
    'drum',
    (x, y, z) => {
      if (y > 0.338 && Math.hypot(x, z) < 0.469) return null
      if (Math.abs(y) > 0.356) return brass
      return Math.hypot(x, z) > 0.47 ? cord : tin
    },
    v(0, -0.047, 0),
    v(0.19, 0.091, 0.19),
  )
  const rim = new T.RingGeometry(0.087, 0.09265, 72)
  mesh(drum, rim.rotateX(-Math.PI / 2), brass, 0, -0.00149)
  for (const height of [-0.0009, -0.012, -0.078, -0.088]) {
    const ring = new T.TorusGeometry(0.092, 0.0015, 6, 64)
    mesh(drum, ring.rotateX(Math.PI / 2), brass, 0, height)
  }
  cord.map = texture('twill', 3, 12)
  cord.bumpMap = cord.map
  cord.bumpScale = 0.00041
  cord.color.set(0xffe5b1)
  // Make the lacing follow the heads of the studs and wrap behind each one.
  for (let j = 0; j < 20; j++) {
    const angle = (j * Math.PI) / 10
    const x = 0.093 * Math.cos(angle),
      z = -0.093 * Math.sin(angle)
    const h = j % 2 ? -0.008 : -0.083
    ball(drum, brass, x, h, z, 0.0057, 0.0057, 0.0057, 9)
    const collar = new T.TorusGeometry(0.0056, 0.00083, 5, 10)
    mesh(drum, collar, brass, x, h, z).rotation.y = angle + Math.PI / 2
  }
  batch(drum)
  skin.map = texture('vellum')
  skin.color.set(0xfff9ef)
  skin.roughnessMap = texture('polish')
  skin.roughnessMap.colorSpace = T.NoColorSpace
  skin.roughness = 1
  skin.bumpMap = skin.map
  skin.bumpScale = 0.00034
}

function drumhead(body: T.Group, pad: Pad, hinge: T.Group, inward: T.Vector3) {
  const membrane = new T.RingGeometry(0, 0.088, 64, 12).rotateX(-Math.PI / 2)
  mesh(body, membrane, skin)
  const position = membrane.getAttribute('position') as T.BufferAttribute
  position.setUsage(T.DynamicDrawUsage)
  const tension = Float32Array.from({ length: position.count }, (_, i) => {
    const radius = Math.hypot(position.getX(i), position.getZ(i)) / 0.088
    return (1 - radius * radius) ** 2
  })
  const across = v(-inward.z, 0, inward.x)
  let atRest = true
  return (g: Game) => {
    const active = g.mode === 'climb' && g.pad === pad
    const age = active ? 0.3 - g.landingHold : 0.3
    if (age >= 0.3 && atRest) return
    atRest = age >= 0.3
    // The rim hangs from the branch. Give it a delayed kick around the
    // hook, then let it ring back after the rider leaves the skin.
    const press = active ? Math.sin((g.squash / 0.14) * Math.PI) : 0
    const release = Math.max(0, age - 0.14)
    const decay = smooth(1 - release / 0.16)
    const rebound = Math.sin(release * (77 + pad.note * 2)) * decay
    const depth = 0.0035 * press - 0.00079 * rebound
    const dx = clamp((g.position.x - pad.x) / 0.088, -1, 1)
    const dz = clamp((g.position.z - pad.z) / 0.088, -1, 1)
    const eccentric = dx * across.x + dz * across.z
    const sway = Math.sin(release * (32 + pad.note * 0.7)) * decay
    const swing = 0.0063 * press - (0.014 + 0.009 * Math.abs(eccentric)) * sway
    hinge.rotation.set(across.x * swing, 0.026 * eccentric * (press - sway), across.z * swing)
    for (let i = 0; i < position.count; i++) {
      const offset = (dx * position.getX(i) + dz * position.getZ(i)) / 0.088
      position.setY(i, -depth * tension[i] * (1 + 1.34 * offset * press))
    }
    position.needsUpdate = true
    membrane.computeVertexNormals()
  }
}

const wheelbase = 0.184
const coachLength = 0.312
const wheelRadius = 0.026
const railTop = 0.015
const sections = 17
const sectionLength = circumference / sections

// A steel axle carries both wheels. The rivets and eccentric pins turn
// with it. Instance the two finishes, leaving suspension travel to the body.
function runningGear(scene: T.Scene, cars: T.Group[]) {
  const axle = new T.Group()
  cyl(axle, iron, 0, 0, 0, 0.0036, 0.094).rotation.z = Math.PI / 2
  for (const side of [-1, 1]) {
    const x = side * 0.043
    prop(axle, 'wheel', iron, v(x, 0, 0), v(0.014, 0.052, 0.052))
    cyl(axle, brass, x + side * 0.007, 0, 0, 0.009, 0.005).rotation.z = Math.PI / 2
    ball(axle, iron, x + side * 0.01, 0.004, 0, 0.002, 0.002, 0.002, 8)
    const ring = new T.TorusGeometry(0.0215, 0.0009, 5, 32)
    mesh(axle, ring, brass, x + side * 0.006, 0, 0).rotation.y = Math.PI / 2
  }
  batch(axle)
  const wheelSets = axle.children.map((part) => {
    const wheel = part as T.Mesh<T.BufferGeometry, T.Material>
    const set = instances(scene, wheel.geometry, wheel.material, cars.length * 2)
    set.name = 'Wheelsets'
    // The instanced bounds follow the moving train.
    set.boundingSphere = new T.Sphere(v(), 0.68)
    return set
  })
  const pinShape = new T.CylinderGeometry(0.0046, 0.0046, 0.022, 12).rotateZ(Math.PI / 2)
  const pins = instances(scene, pinShape, brass, 4)
  pins.boundingSphere = new T.Sphere(v(), 0.14)
  const rods = [-1, 1].map(() => box(scene, brass, 0, 0, 0, 0.0045, 0.006, 1))
  const links = cars.slice(1).map(() => box(scene, iron, 0, 0, 0, 0.014, 0.006, 1))
  const axlePose = new T.Object3D()
  const first = v(),
    last = v()
  const ends = [v(), v()]
  const pin = new T.Matrix4()
  function span(link: T.Mesh, a: T.Vector3, b: T.Vector3) {
    link.position.lerpVectors(a, b, 0.5)
    link.lookAt(b)
    link.scale.z = a.distanceTo(b)
  }
  function placeAxle(sample: ReturnType<typeof track>, index: number, engine: boolean, angle: number) {
    axlePose.position.set(sample.x, railTop + wheelRadius, sample.z)
    axlePose.rotation.set(angle, sample.angle - Math.PI / 2, 0, 'YXZ')
    axlePose.updateMatrix()
    for (const set of wheelSets) set.setMatrixAt(index, axlePose.matrix)
    if (!engine) return
    // Quarter the locomotive cranks so one side drives the other through
    // dead centre. Join their actual pins, including through the bend.
    for (let j = 0; j < 2; j++) {
      const x = (j ? 1 : -1) * 0.061
      pin.makeTranslation(x, j * 0.013, (1 - j) * 0.013).premultiply(axlePose.matrix)
      pins.setMatrixAt(2 * (index % 2) + j, pin)
      last.setFromMatrixPosition(pin)
      if (index % 2 === 0) ends[j].copy(last)
      else span(rods[j], ends[j], last)
    }
  }

  return (travel: number) => {
    for (let i = 0; i < cars.length; i++) {
      const centre = travel + (i - 1) * coachLength
      const engine = i === cars.length - 1
      const spin = -centre / wheelRadius
      placeAxle(track(centre - wheelbase / 2), i * 2, engine, spin)
      placeAxle(
        track(centre + wheelbase / 2),
        i * 2 + 1,
        engine,
        engine ? spin : spin - wheelbase / wheelRadius,
      )
      if (i > 0) {
        cars[i - 1].localToWorld(first.set(0, 0.049, -0.125))
        cars[i].localToWorld(last.set(0, 0.049, 0.125))
        span(links[i - 1], first, last)
      }
    }
    for (const set of wheelSets) {
      set.boundingSphere!.center.lerpVectors(cars[0].position, cars[3].position, 0.5)
      set.instanceMatrix.needsUpdate = true
    }
    pins.boundingSphere!.center.copy(cars[3].position)
    pins.instanceMatrix.needsUpdate = true
  }
}

// Each axle crosses the real section joints at a different time. Use
// distance instead of accumulating spring state so seeks are reversible.
function jointResponse(distance: number) {
  const past = distance - Math.floor(distance / sectionLength) * sectionLength
  const age = past / trainSpeed
  return Math.sin(54 * age) * Math.exp(-14 * age) * smooth(1 - age / 0.4)
}

export async function railway(scene: T.Scene) {
  const drum = new T.Group()
  const rail = group(scene)
  // Bend each generated track section to the exact path sampled by the axles.
  for (let i = 0; i < sections; i++) {
    const section = shape('rail', sectionLength, 0.014, 0.158)
    const pos = section.attributes.position
    const uv = section.attributes.uv
    for (let j = 0; j < pos.count; j++) {
      const d = pos.getX(j) + (i + 0.5) * sectionLength
      const a = track(d)
      const z = pos.getZ(j)
      uv.setXY(j, d * 3, z * 3)
      pos.setXYZ(j, a.x + z * Math.sin(a.angle), 0.006 + pos.getY(j), a.z + z * Math.cos(a.angle))
    }
    section.computeVertexNormals()
    mesh(rail, section, wood)
  }
  for (const side of [-1, 1]) {
    const points = Array.from({ length: 321 }, (_, i) => {
      const a = track((i * circumference) / 320)
      return v(a.x + 0.043 * side * Math.sin(a.angle), 0.012, a.z + 0.043 * side * Math.cos(a.angle))
    })
    tube(rail, brass, points, 0.003, 350)
  }
  batch(rail)
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
  // Lay a narrow shadow along the ties. Each carriage casts a separate
  // soft contact patch that follows its own tangent through the curves.
  const undercarriage = Array.from({ length: 4 }, () => shade(scene, 0, 0.0043, 0, 0.303, 0.543, 0.92))
  function buildCar(engine: boolean) {
    const body = group(scene)
    body.name = engine ? 'engine' : 'car'
    if (engine) locomotive(body)
    else coach(body)
    for (const side of [-1, 1]) {
      cyl(body, brass, 0, 0.05, side * 0.125, 0.006, 0.018)
      for (const end of [-1, 1]) {
        const z = (end * wheelbase) / 2
        box(body, iron, side * 0.031, 0.047, z, 0.009, 0.019, 0.015, 0.002)
        box(body, brass, side * 0.032, 0.052, z, 0.01, 0.002, 0.045, 0.0007)
      }
    }
    if (!engine) {
      const edge = group(body)
      for (const side of [-1, 1]) {
        box(edge, brass, 0.068 * side, 0.1398, 0, 0.015, 0.0011, 0.27, 0.00049)
        box(edge, brass, 0.058 * side, 0.14007, 0, 0.00077, 0.00015, 0.269)
        for (let j = -2; j <= 2; j++) {
          const z = j * 0.051
          const x = side * 0.072
          const arch = Array.from({ length: 11 }, (_, i) => {
            const a = (i * Math.PI) / 10
            return v(x, 0.098 + 0.019 * Math.sin(a), z + 0.017 * Math.cos(a))
          })
          tube(edge, brass, arch, 0.0017, 12, 5)
          box(edge, brass, x, 0.072, z, 0.004, 0.002, 0.036)
        }
        for (let j = -3; j <= 3; j++) {
          ball(edge, brass, 0.066 * side, 0.1404, j * 0.038, 0.00285, 0.00152, 0.00285, 12)
        }
        for (let j = -2; j <= 2; j++) {
          const a = j * 0.054
          box(edge, brass, 0.073 * side, 0.1397, a, 0.009, 0.001, 0.0019, 0.00041)
        }
      }
    }
    return batch(body)
  }
  // The three coaches share their geometry. Suspension and running
  // gear are attached independently after cloning the static bodies.
  const carriage = buildCar(false)
  const cars = [carriage, put(scene, carriage.clone()), put(scene, carriage.clone()), buildCar(true)]
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
  const steam = exhaust(scene, cars[3])
  const roll = runningGear(scene, cars)
  const strip = mat(0xb99142, 0.4, 0.7)
  box(cars[1], strip, 0, 0.14054, -0.092, 0.14, 0.00045, 0.005)
  pane.emissive.set(0xff860d)
  prepareDrum(drum)
  const skins: ReturnType<typeof drumhead>[] = []
  const supports = group(scene)
  climb.forEach((s, i) => {
    if (s.kind === 'gift') {
      gift(scene, s, i)
      shade(scene, s.x, 0.004, s.z, s.w * 2.3, s.d * 2.3)
    }
    if (s.kind === 'drum') {
      const body = put(scene, drum.clone(), s.x, s.y, s.z)
      const inward = v(-s.x, 0, treeZ - s.z).normalize()
      const anchor = v(s.x, s.y, s.z).addScaledVector(inward, 0.09)
      const branch = anchor.clone().addScaledVector(inward, 0.02)
      branch.y += 0.062
      const across = v(-inward.z, 0, inward.x)
      const hook = Array.from({ length: 24 }, (_, j) => {
        const a = (j * Math.PI * 1.62) / 23
        const point = branch.clone().addScaledVector(inward, -0.017 * Math.cos(a))
        point.y += 0.017 * Math.sin(a)
        return point
      })
      hook.unshift(anchor.clone(), anchor.clone().add(v(0, 0.039, 0)))
      const hinge = group(scene, branch.x, branch.y, branch.z)
      hinge.name = 'Drum hook ' + s.note
      hinge.attach(body)
      const hanger = group(hinge, -branch.x, -branch.y, -branch.z)
      tube(hanger, brass, hook, 0.0023, 30, 7)
      ball(hanger, brass, anchor.x, anchor.y, anchor.z, 0.006)
      batch(hanger)
      skins.push(drumhead(body, s, hinge, inward))
      // Extend the load-bearing branch through the curve of the hook.
      const root = v(0, s.y - 0.048, treeZ)
      const middle = root.clone().lerp(branch, 0.64)
      middle.y -= 0.029
      tube(supports, wood, [root, middle, branch, branch.clone().addScaledVector(across, 0.02)], 0.009, 15, 8)
      tube(supports, wood, [branch.clone().addScaledVector(across, -0.02), branch], 0.008, 3, 7)
    }
  })
  batch(supports)
  let animateParcels: ReturnType<typeof parcelMotion> | undefined
  return (g: Game) => {
    animateParcels ??= parcelMotion(scene)
    animateParcels(g)
    const moving = g.rescue ? 0 : g.trainVelocity / trainSpeed
    const pressure = pawLoad(g)
    const contact = paw + pawTravel(g)
    const landing = g.mode === 'train' ? Math.sin((Math.PI * g.squash) / 0.14) : 0
    cars.forEach((o, i) => {
      const d = g.travel + (i - 1) * coachLength
      const front = track(d + wheelbase / 2)
      const rear = track(d - wheelbase / 2)
      const yaw = Math.atan2(rear.x - front.x, rear.z - front.z)
      const bend = Math.sin(front.angle - rear.angle)
      const lead = jointResponse(d + wheelbase / 2) * moving
      const trail = jointResponse(d - wheelbase / 2) * moving
      const bearing = clamp((d - contact) / 0.143, -1, 1)
      const weight = pressure * smooth((0.197 - Math.abs(d - contact)) / 0.083)
      const squash = i === 1 ? landing : 0
      const heave = 0.00043 * (lead + trail) - 0.00042 * weight - 0.00074 * squash
      // Each coupling takes up slack a little after the one ahead.
      const delay = (cars.length - 1 - i) * 0.013
      const surge = (distance: number) => Math.sin(Math.PI * clamp((distance - delay) / 0.13))
      const pitch = 0.0043 * (lead - trail) + 0.0021 * weight * bearing +
        0.012 * (surge(g.travel) - surge(stop - g.travel))
      const bank = moving * (-0.057 * bend + 0.0027 * (lead + trail)) - 0.089 * g.lateral * squash
      o.position.set((front.x + rear.x) / 2, heave, (front.z + rear.z) / 2)
      o.rotation.set(pitch, yaw, bank, 'YXZ')
      undercarriage[i].position.set(o.position.x, 0.0043, o.position.z)
      undercarriage[i].rotation.z = o.rotation.y
    })
    roll(g.travel)
    steam(g)
    strip.emissive.set(0xffbf45).multiplyScalar(g.strip * 3)
    skins.forEach((press) => press(g))
    return cars[1]
  }
}
