import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { asset } from './assets'
import { group, v, mat, batch, tube, shade, put, mesh, texture } from './geo'
import { Game, smooth, clamp, trainSpeed } from './game'
import { bone, skin, groom } from './fur'

const ivory = new T.MeshBasicMaterial({ color: 0xffebd1 })
ivory.transparent = true
ivory.opacity = 0.36
ivory.depthWrite = false

function tuft(parent: T.Group, path: T.Vector3[], radius: number) {
  const strand = tube(parent, ivory, path, radius, 14, 4)
  const points = strand.geometry.attributes.position
  const centre = (strand.geometry as T.TubeGeometry).parameters.path
  for (let j = 0; j < points.count; j++) {
    const t = Math.floor(j / 5) / 14
    const q = v()
      .fromBufferAttribute(points, j)
      .lerp(centre.getPointAt(t), 0.94 * t * t)
    points.setXYZ(j, q.x, q.y, q.z)
  }
}

// The toes, wrist and shoulder share a continuous mesh and coat pattern.
function foreleg(cat: T.Group, portrait: T.Group) {
  const section = (portrait.getObjectByName('Foreleg') as T.Mesh).geometry
  const down = mat(0xf6e6db, 0.98)
  down.map = texture('undercoat')
  down.map.anisotropy = 8
  const surface = mesh(cat, section, down)
  surface.name = 'Foreleg'
  const fluff = groom(cat, section, down, 96000, 0.01, (p) => {
    const around = smooth((p.x - 0.209) / 0.176)
    const flow = v(-0.94 + 0.67 * around, -0.18 - 0.38 * around, 0.07 + 0.92 * around)
    if (p.x < 0.04) flow.z = p.z * 8
    return flow.multiplyScalar(0.55 + 0.45 * smooth((p.x + 0.02) / 0.15))
  })
  return [surface, fluff]
}

// The far paw stays on the rug while the chin lifts with the skull.
function chinAndPaw(root: T.Bone, head: T.Bone) {
  const down = mat(0xffe8da, 0.99)
  down.map = texture('undercoat')
  const geo = new T.SphereGeometry(1, 56, 32)
  const { position, uv } = geo.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    position.setXYZ(i, 0.247 + x * 0.057, 0.081 + y * 0.031, -0.154 + z * 0.052)
    uv.setXY(i, 0.086 + 0.05 * x, 0.5 + 0.42 * y)
  }
  geo.translate(-head.position.x, -head.position.y, -head.position.z)
  geo.setAttribute('_arm', new T.BufferAttribute(new Float32Array(position.count), 1))
  geo.computeVertexNormals()
  mesh(head, geo, down)
  groom(head, geo, down, 18000, 0.007, () => v(-0.12, -0.53, -0.31))

  // A compressed pad supporting the cheek. Three shallow channels divide
  // the toes at the front, fading into the wrist under the jaw.
  const pad = new T.SphereGeometry(1, 128, 56)
  const vertices = pad.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i)
    const y = vertices.getY(i)
    const z = vertices.getZ(i)
    const across = x + 0.285 * z
    let grooves = 0
    for (const centre of [-0.505, -0.3, -0.088]) {
      const distance = (across - centre) / 0.041
      grooves += Math.exp(-distance * distance)
    }
    const valley = grooves * smooth((z - 0.32) / 0.48)
    const height = 0.024 + y * (0.044 - 0.008 * valley)
    vertices.setXYZ(
      i,
      0.255 + x * 0.143,
      Math.max(0.005, height),
      -0.228 + 0.102 * z - 0.012 * valley - 0.024 * x,
    )
    pad.attributes.uv.setXY(i, 0.286 + 0.183 * x - z * 0.071, 0.51 + 0.35 * y + 0.079 * z)
  }
  pad.setAttribute('_arm', new T.BufferAttribute(new Float32Array(vertices.count), 1))
  pad.computeVertexNormals()
  const tucked = down.clone()
  tucked.color.set(0xe4cabb)
  const paw = group(root, 0.255, 0.005, -0.228)
  pad.translate(-paw.position.x, -paw.position.y, -paw.position.z)
  mesh(paw, pad, tucked)
  groom(paw, pad, tucked, 32000, 0.008, () => v(-0.71, -0.33, 0.47))
  return paw
}

// One inhalation is shorter than the exhale. Pauses and small movements
// are offset so neither ear nor the tail moves on the breathing rhythm.
function pulse(t: number, rise: number, fall: number) {
  return smooth(t / rise) * (1 - smooth((t - rise) / fall))
}

// Each inhalation runs slightly ahead of the flank. Let the chest go
// quiet for a moment when a sound interrupts the sleeping rhythm.
function breathAt(t: number) {
  const phase = t + 0.21 * Math.sin(0.74 * t) + 0.12 * Math.sin(1.07 * t)
  const depth = 0.91 + 0.14 * Math.sin(0.43 * t) + 0.08 * Math.sin(0.91 * t)
  return depth * pulse((phase + 3.84) % 3.84, 1.21, 2.36)
}

// Shared by the soft pads and the carriage springs. The paw lands on
// the leading coach and slides over the following roofs as they pass.
export function pawLoad(g: Game) {
  if (g.assisted && !g.rescue) return 0
  const age = Math.max(0, 1.055 - g.untilPaw)
  const settle = smooth(age / 0.12) * (0.79 + 0.21 * Math.cos(12 * age) * Math.exp(-3.1 * age))
  const release = smooth((g.untilPaw + 0.32) / 0.14)
  return settle * release * (1 - smooth(g.scoop / 0.19))
}

// Integrate the pad speed as it grips a seam, rides the carriage and
// coasts to a stop. Unwind more slowly as the shoulder takes the load.
function rideSeam(age: number, duration: number, unwind: number) {
  if (age <= 0) return 0
  const ramp = 0.05
  const moving = Math.min(age, duration)
  const ride = moving < ramp ? (moving * moving) / (2 * ramp) : moving - ramp / 2
  const release = clamp((age - duration) / 0.07)
  const coast = 0.07 * release * (1 - release / 2)
  return trainSpeed * (ride + coast) * (1 - smooth((age - duration - 0.07) / unwind))
}

export function pawTravel(g: Game) {
  if (g.assisted && !g.rescue) return 0
  const until = g.untilPaw
  const seam = rideSeam(-until - 0.18, 0.16, 0.37)
  const lag = 0.057 * wristLagAt(until)
  const grip = rideSeam(0.68 - until, 0.165, 0.62)
  const transfer = g.rescue ? 1 - smooth((0.72 - g.rescue) / 0.28) : 1
  return seam + (grip - lag) * transfer
}

function wristLagAt(until: number) {
  return smooth((1.44 - until) / 0.38) * (1 - smooth((0.51 - until) / 0.73))
}

// The follicles rotate with the muzzle. The long hairs bow behind the
// roots, then overtake them as the head settles back down.
function flexibleFan(fan: T.Group) {
  batch(fan)
  const geometry = (fan.children[0] as T.Mesh).geometry
  const position = geometry.getAttribute('position') as T.BufferAttribute
  position.setUsage(T.DynamicDrawUsage)
  const rest = position.clone()
  const flex = Float32Array.from(
    { length: position.count },
    (_, i) => clamp((Math.abs(rest.getX(i)) - 0.024) / 0.125) ** 2,
  )
  return (pitch: number, yaw: number, roll: number, bend: number, sweep: number) => {
    fan.rotation.set(pitch, yaw, roll)
    for (let i = 0; i < position.count; i++) {
      position.setY(i, rest.getY(i) + flex[i] * bend)
      position.setZ(i, rest.getZ(i) + flex[i] * sweep)
    }
    position.needsUpdate = true
  }
}

export async function sleepingCat(scene: T.Scene) {
  const cat = group(scene, 0.92, 0, -0.25)
  const { scene: portrait } = await new GLTFLoader().loadAsync(asset('models/cat.glb'))
  const coat = portrait.getObjectByName('Ginger') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const material = coat.material
  material.map!.anisotropy = 8
  material.normalScale.setScalar(0.12)
  material.side = T.DoubleSide
  material.metalness = 0
  material.roughness = 1
  material.color.set(0xffeee2)
  material.emissiveMap = material.map
  material.emissive.setRGB(0.024, 0.017, 0.013)
  const hairs = groom(cat, coat.geometry, material, 495000, 0.0106, (p) => {
    if (p.x < 0.385 && p.y > 0.046) {
      // Keep the nose leather and closed lid lines clear of guard hairs.
      const snout = Math.hypot(p.x - 0.243, p.y - 0.109, p.z + 0.079)
      if (snout < 0.012) return v()
      const left = p.x < 0.231
      const lid = Math.hypot((p.x - (left ? 0.189 : 0.295)) * 0.39, p.y - (left ? 0.141 : 0.156), p.z + 0.111)
      const face = v(p.x - 0.237, p.y - 0.121, -0.07).normalize()
      const pile = 0.37 + 0.49 * smooth(Math.abs(p.x - 0.237) / 0.116)
      return face.multiplyScalar(pile * smooth(lid / 0.019) * smooth((snout - 0.012) / 0.021))
    }
    if (p.z > 0.008 && p.y < 0.098 && p.x > 0.45) return v(-1, -0.18, (p.x - 0.66) * 4).normalize()
    return v(0.71, -0.65 + 2 * p.y, 0.14 + 1.8 * p.z).normalize()
  })
  const root = bone(cat, 'Scapula')
  const blade = bone(root, 'Shoulder blade', 0.406, 0.14, -0.126)
  const shoulder = bone(root, 'Shoulder', 0.283, 0.154, -0.039)
  const elbow = bone(shoulder, 'Elbow', -0.116, -0.051, 0.059)
  const wrist = bone(elbow, 'Carpus', -0.126, 0.069, -0.02)
  const toes = Array.from({ length: 4 }, (_, i) => bone(wrist, 'Toe ' + i, -0.06, -0.005, (i - 1.5) * 0.021))
  const ribs = bone(root, 'Ribs', 0.468, 0.04, -0.21)
  const flank = bone(root, 'Flank', 0.644, 0.04, -0.2)
  const head = bone(root, 'Head', 0.264, 0.118, -0.207)
  const ears = [bone(head, 'Ear.L', -0.111, 0.084, 0.01), bone(head, 'Ear.R', 0.053, 0.101, 0.03)]
  const nose = bone(head, 'Nose', -0.021, -0.009, 0.128)
  const lids = [bone(head, 'Lid.L', -0.075, 0.023, 0.096), bone(head, 'Lid.R', 0.031, 0.038, 0.097)]
  const tips = [bone(ears[0], 'Pinna.L', -0.012, 0.045), bone(ears[1], 'Pinna.R', 0.013, 0.045)]
  const muzzle = bone(head, 'Muzzle', -0.021, -0.036, 0.101)
  const whiskers = [-1, 1].map((side) => {
    const fan = group(muzzle, 0, 0.018, 0.022)
    for (let i = 0; i < 11; i++) {
      const t = i / 10
      const offset = 0.006 * Math.sin(i * 7.3 + side)
      const length = 0.131 + 0.032 * Math.cos(i * 4.23 + side)
      tuft(
        fan,
        [
          v(side * (0.014 + 0.019 * t), 0.017 * t - 0.006, -0.015),
          v(side * (0.044 + 0.005 * t), 0.027 * t - 0.007 + 0.76 * offset, 0.009 + offset * 0.45),
          v(side * length * 0.68, 0.059 * t - 0.017 + 1.37 * offset, 0.024),
          v(side * length, 0.092 * t - 0.049 + 1.76 * offset, 0.013 + offset * 1.9),
        ],
        0.000215,
      )
    }
    return flexibleFan(fan)
  })
  const tailJoints: T.Bone[] = []
  let last = v()
  for (let i = 0; i < 8; i++) {
    const t = i / 7
    const point = v(0.79 - 0.33 * t, 0.043, 0.046 + 0.047 * Math.sin(t * Math.PI * 1.26))
    const local = point.clone().sub(last)
    tailJoints.push(bone(tailJoints.at(-1) ?? root, 'Tail ' + i, local.x, local.y, local.z))
    last = point
  }
  skin(
    cat,
    [coat, hairs, ...foreleg(cat, portrait)],
    [
      root,
      shoulder,
      elbow,
      wrist,
      ...toes,
      ribs,
      flank,
      head,
      ...ears,
      nose,
      ...lids,
      ...tailJoints,
      ...tips,
      muzzle,
      blade,
    ],
    (x, y, z, arm) => {
      if (arm > 0) {
        if (x > 0.129) return [27, 1, arm, 2, smooth((0.218 - x) / 0.089)]
        if (x > 0) return [2, 3, smooth((0.129 - x) / 0.062)]
        const digit = clamp(1.5 + z / 0.021, 0, 3)
        const first = Math.min(2, Math.floor(digit))
        return [3, 4 + first, smooth(-x / 0.041), 5 + first, smooth(digit - first)]
      }
      // Share the shoulder blade with the adjacent coat over the ribs.
      const scapular = smooth(1 - Math.hypot((x - 0.427) / 0.153, (y - 0.149) / 0.137, (z + 0.107) / 0.159))
      if (scapular > 0 && x > 0.37) {
        return [8, 27, scapular * smooth((x - 0.37) / 0.058)]
      }
      if (x < 0.44 && z < -0.017 && z > -0.327) {
        const neck =
          smooth((0.437 - x) / 0.102) *
          smooth((y - 0.021) / 0.028) *
          smooth((z + 0.327) / 0.079) *
          smooth((-0.017 - z) / 0.057)
        const side = x > 0.221 ? 1 : 0
        if (y > 0.212 && (x < 0.2 || x > 0.276)) {
          if (y > 0.267) return [0, 11 + side, neck, 24 + side, smooth((y - 0.267) / 0.037)]
          return [0, 10, neck, 11 + side, smooth((y - 0.212) / 0.055)]
        }
        if (z > -0.145) {
          const snout = smooth(1 - Math.hypot(x - 0.243, y - 0.109, z + 0.079) / 0.028)
          if (snout > 0) return [0, 10, neck, 13, snout]
          if (y < 0.119) {
            const cheek = Math.hypot(x - 0.243, y - 0.084, z + 0.087)
            return [0, 10, neck, 26, smooth(1 - cheek / 0.073) * smooth((0.119 - y) / 0.023)]
          }
          const lid = lids[side].position
          const distance = Math.hypot((x - 0.264 - lid.x) * 0.46, y - 0.118 - lid.y, z + 0.207 - lid.z)
          return [0, 10, neck, 14 + side, smooth(1 - distance / 0.028)]
        }
        return [0, 10, neck]
      }
      if (z > -0.005 && y < 0.115 && x > 0.42) {
        const section = clamp(((0.79 - x) * 7) / 0.33, 0, 7)
        const index = Math.min(6, Math.floor(section))
        return [
          0,
          16 + index,
          smooth((0.115 - y) / 0.048) * smooth((z + 0.005) / 0.052),
          17 + index,
          section - index,
        ]
      }
      return [0, 8, smooth((y - 0.045) / 0.149), 9, smooth((x - 0.431) / 0.214)]
    },
  )
  const restingPaw = chinAndPaw(root, head)
  const fibres: T.Mesh[] = []
  cat.traverse((part) => {
    if (part instanceof T.Mesh && part.geometry.userData.groomed) fibres.push(part)
  })
  put(cat, new T.PointLight(0xffefde, 0.064, 0.82), 0.089, 0.341, 0.22)
  put(cat, new T.PointLight(0xffba70, 0.14, 0.84), 0.49, 0.402, -0.46)
  put(cat, new T.PointLight(0xb8dbff, 0.05, 0.72), -0.05, 0.302, -0.217)
  shade(cat, 0.467, 0.0045, -0.179, 1.02, 0.86, 0.96)
  shade(cat, 0.252, 0.0048, -0.247, 0.46, 0.44, 0.91)
  shade(cat, 0.267, 0.005, -0.142, 0.383, 0.24, 0.84)
  shade(cat, 0.321, 0.005, -0.013, 0.335, 0.212, 0.83)
  shade(cat, 0.188, 0.005, -0.214, 0.274, 0.292, 0.93)
  const forearmShadow = shade(cat, 0.263, 0.005, -0.021, 0.348, 0.232)
  const pawShadow = shade(cat, 0.143, 0.005, 0.041, 0.216, 0.149)
  const sweep = shade(cat, 0, 0.141, 0, 0.271, 0.158, 0.9)
  const contact = shade(cat, 0, 0.141, 0, 0.251, 0.113, 0.95)
  return (g: Game, final: number, hearth = false) => {
    const t = g.time
    for (const fur of fibres) fur.visible = hearth || (g.mode === 'train' && g.untilPaw < 4.8)
    const until = g.untilPaw
    const assisted = g.assisted && g.rescue <= 0
    // The carriage resets behind the bend after a rescue. Let the cat
    // finish retracting the paw as the train comes round again.
    const retry = g.misses > 0 && until > 1.99
    const release = retry ? Math.max(0, 3.34 - until) : -until - 0.28
    const returning = !g.rescue && release >= 0
    const assist = assisted ? smooth((1.37 - until) / 0.67) * smooth((1 + until) / 0.44) : 0
    // Withdraw in a single eased sweep. Composing two smoothsteps here
    // used to squeeze most of the wrist's travel into four frames.
    const sweepAge = Math.max(0, release - 0.14)
    const curl = returning ? smooth(sweepAge / 0.92) : g.rescue ? 0 : 1 - Math.max(assist, g.reach)
    const reach = 1 - curl
    const tucked = returning ? smooth((sweepAge - 0.03) / 0.71) : 1 - smooth((reach - 0.21) / 0.79)
    const fold = returning ? smooth(sweepAge / 0.76) : tucked
    const liftOff = returning ? smooth((release - 0.6) / 0.6) : 1 - smooth(reach / 0.49)
    const arc = returning ? 0.54 * pulse(release, 0.29, 0.64) : Math.sin(reach * Math.PI)
    const shift = returning ? pulse(sweepAge, 0.42, 0.51) : 0
    // Lift the carpus before the toes peel away. Let the individual toe
    // joints catch up two to three simulation ticks later.
    const peel = returning ? pulse(release, 0.18, 0.37) : 0
    const wristLag = returning ? pulse(sweepAge - 0.09, 0.26, 0.42) : 0
    // First unload vertically, then swing back from the elbow. The third
    // pass is already clear of the rider when the return starts.
    const unload = returning && !assisted ? pulse(release, 0.24, 0.58) : 0
    // Draw the scapula back as the roof springs up, before the elbow
    // bends. The loose skin over the shoulder can move with a planted paw.
    const gather = assisted || g.rescue ? 0 : pulse(-until - 0.155, 0.21, 0.55)
    const brace = assisted || g.rescue ? 0 : pulse(-until - 0.092, 0.246, 0.52)
    const catchPip = g.scoop
    const load = pawLoad(g)
    // As the coach seam passes, the pad grips the roof briefly. Rotate
    // about the elbow, then let the wrist unwind as the paw lifts.
    const seamAge = 0.075 - until
    const drag = assisted ? 0 : pulse(seamAge, 0.31, 0.29) * (1 - smooth(g.scoop / 0.28))
    const travel = pawTravel(g)
    const friction = assisted ? 0 : wristLagAt(until)
    // The leading pads meet the first brass edge before the elbow gives.
    const edgeAge = 0.68 - until
    const spread = load * pulse(edgeAge, 0.14, 0.32)
    const give = load * pulse(edgeAge - 0.056, 0.193, 0.398)
    const yieldToRoof = load * (0.55 + 0.45 * pulse(1.05 - until, 0.22, 0.47))
    const stir = pulse(final - 4.1, 0.53, 2.5)
    const startle = pulse(1.94 - until, 0.26, 0.81) + 0.62 * stir
    const breath = breathAt(t) * (1 - 0.56 * startle)
    const ripple = breathAt(t - 0.204) * (1 - 0.34 * startle)
    const rescueAge = g.rescue ? 0.72 - g.rescue : -1
    const recoil = pulse(rescueAge - 0.086, 0.156, 0.468)
    const follow = pulse(2.08 - until, 0.64, 1.94)
    const nod = pulse(1.09 - until, 0.19, 0.46) + 0.63 * pulse(-0.43 - until, 0.24, 0.56)
    const twitch = (age: number) => pulse(age, 0.094, 0.225) - 0.32 * pulse(age - 0.249, 0.085, 0.148)
    // The nearer ear turns toward the train, then tracks the passing rider.
    // A jump or a bump against the paw prompts a second, shorter reflex.
    const passing = pulse(2.35 - until, 1.03, 2.16) * (1 - smooth((rescueAge - 0.35) / 0.37))
    const bearing = Math.atan2(g.position.x - cat.position.x - 0.278, g.position.z - cat.position.z - 0.205)
    const swivel = passing * clamp(bearing + 0.69, -0.96, 0.96)
    const jump = smooth((g.position.y - 0.14) / 0.11) * passing
    // A passing boot prompts a toe twitch, then a turn toward the sound.
    const footfall = !assisted && !g.rescue && !g.grounded && g.mode === 'train'
    const brush = footfall ? pulse(0.25 - until, 0.092, 0.19) : 0
    const answer = assisted || g.rescue ? 0 : twitch(0.11 - until)
    const reflex = twitch(rescueAge)
    const listen =
      0.63 * reflex +
      0.34 * jump +
      0.83 * answer +
      twitch(1.72 - until) +
      twitch(final - 4.16) +
      0.38 * twitch((t % 8.35) - 5.36)
    const farEar =
      twitch(1.49 - until) +
      0.53 * twitch((t % 11.1) - 3.17) +
      twitch(final - 4.42) +
      0.54 * twitch(rescueAge - 0.14) +
      0.44 * twitch(-0.11 - until)
    const sniff =
      0.64 * catchPip + pulse((t % 5.82) - 1.33, 0.073, 0.12) + 0.73 * pulse((t % 5.82) - 1.57, 0.066, 0.17)
    const sway = (lag: number) =>
      pulse((t % 9.78) - 5.09 - lag, 0.67, 1.43) +
      0.63 * pulse(1.84 - until - lag, 0.43, 1.33) +
      pulse(final - 4.1 - lag, 0.53, 2.5)
    ribs.rotation.set(
      0.014 * ripple,
      0.019 * follow + 0.071 * shift - 0.099 * unload + 0.035 * friction,
      -0.026 * arc + 0.028 * shift - 0.059 * unload - 0.018 * catchPip - 0.014 * startle - 0.078 * brace + 0.039 * yieldToRoof,
    )
    ribs.scale.set(1 + 0.009 * breath, 1 + 0.034 * breath, 1 + 0.024 * breath)
    flank.scale.set(1 + 0.006 * ripple, 1 + 0.022 * ripple, 1 + 0.018 * ripple)
    head.position.set(
      0.264 - 0.005 * reach - 0.003 * follow,
      0.11 +
        0.036 * reach +
        0.009 * startle +
        0.011 * follow -
        0.004 * nod -
        0.009 * yieldToRoof +
        0.0011 * ripple +
        0.023 * catchPip +
        0.012 * assist +
        0.009 * answer +
        0.008 * unload +
        0.009 * gather +
        0.018 * stir,
      -0.207 - 0.002 * reach + 0.005 * follow - 0.004 * recoil,
    )
    // Let the fur and pads spring back as the head leaves the far paw.
    const pressure = 1 - smooth((head.position.y - 0.11) / 0.025)
    restingPaw.scale.set(1 + 0.019 * pressure, 1.102 - 0.102 * pressure, 1 + 0.025 * pressure)
    head.rotation.set(
      -0.061 * reach - 0.058 * follow + 0.042 * nod + 0.011 * ripple - 0.146 * catchPip - 0.074 * stir,
      -0.295 -
        0.112 * reach -
        0.092 * catchPip -
        0.17 * stir +
        0.18 * swivel -
        0.13 * assist +
        0.096 * shift -
        0.134 * answer,
      -0.014 - 0.075 * reach + 0.07 * catchPip - 0.059 * follow + 0.03 * recoil + 0.081 * brush,
      'YXZ',
    )
    nose.scale.set(1 + 0.037 * sniff, 1 - 0.079 * sniff, 1 + 0.045 * sniff)
    nose.position.z = 0.128 + 0.0016 * sniff + 0.00052 * breath
    muzzle.rotation.x = 0.036 * ripple + 0.054 * sniff + 0.079 * recoil
    muzzle.scale.x = 1 + 0.028 * sniff + 0.017 * breath
    ears[0].rotation.set(-0.046 - 0.24 * listen, 0.19 + 0.49 * listen + 0.44 * swivel, 0.04 + 0.28 * listen)
    ears[1].rotation.set(-0.047 - 0.17 * farEar, -0.18 - 0.28 * farEar + 0.19 * swivel, -0.04 - 0.22 * farEar)
    tips[0].rotation.z = 0.21 * (twitch(1.66 - until) - listen) + 0.13 * twitch(rescueAge - 0.045)
    tips[1].rotation.z = 0.17 * (farEar - twitch(1.43 - until) - twitch(final - 4.36))
    whiskers.forEach((flex, i) => {
      const side = i ? 1 : -1
      const delay = 0.052 * i
      const flutter =
        twitch((t % 6.1) - 2.2 - delay) + twitch(1.23 - until - delay) + twitch(rescueAge - delay)
      const lag =
        twitch(1.71 - until - delay) + twitch(rescueAge - 0.14 - delay) + twitch(final - 4.28 - delay)
      flex(
        -0.048 * sniff - 0.04 * reach,
        side * (0.042 * catchPip + 0.065 * jump),
        side * (0.018 * breath + 0.076 * sniff + 0.089 * catchPip),
        -0.009 * lag + 0.004 * flutter + 0.002 * ripple,
        0.005 * sniff + side * (0.009 * swivel + 0.006 * lag),
      )
      lids[i].position.y = (i ? 0.038 : 0.023) + 0.0012 * flutter
      lids[i].scale.y = 1 - 0.18 * flutter - 0.064 * catchPip
    })
    for (const [i, joint] of tailJoints.entries()) {
      const flex = smooth((i - 0.5) / 5.5)
      const delay = 0.043 * i
      const wave = sway(delay)
      const curlTip = pulse((t % 9.78) - 6.15 - delay, 0.19, 0.75) + pulse(0.71 - until - delay, 0.28, 0.79)
      const flick = pulse(rescueAge - delay, 0.14, 0.28) + 0.61 * pulse(-0.31 - until - delay, 0.22, 0.63)
      joint.rotation.y = flex * (-0.164 * wave + 0.081 * curlTip - 0.116 * flick)
      joint.rotation.z = -flex * (0.072 * wave + 0.086 * flick + 0.048 * curlTip)
    }
    // The elbow opens before the wrist. The lifted paw crosses the rail,
    // then the knuckles settle in sequence onto the tin roof.
    // The scapula glides over the ribs before the wrist clears the rug.
    // Maintain a little extension under load and release it after the toes.
    const protract = pulse(1.96 - until, 0.57, 0.43)
    const retreat = returning ? pulse(release - 0.044, 0.4, 0.73) : 0
    const settle = assisted ? 0 : pulse(1.09 - until, 0.26, 0.73)
    const roll = protract + 0.33 * reach + 0.26 * catchPip - 0.46 * retreat - 0.28 * unload + 0.3 * give
    blade.position.set(
      0.406 - 0.043 * roll + 0.033 * gather + 0.011 * shift,
      0.14 - 0.006 * liftOff + 0.022 * protract + 0.029 * unload - 0.012 * load + 0.034 * brace - 0.015 * settle - 0.013 * give,
      -0.126 + 0.022 * roll - 0.28 * travel + 0.014 * shift,
    )
    blade.rotation.set(0.042 * roll, 0.135 * roll - 0.061 * drag, -0.15 * roll + 0.105 * settle)
    shoulder.position.x = 0.283 + 0.112 * tucked + 0.016 * shift - 0.02 * protract + 0.0018 * load
    // Rock back over the shoulder with the carpus still on the roof.
    // Counter-rotate at the wrist across the two foreleg segments.
    const rock = 0.103 * brace
    const rise = (0.116 + 0.126) * Math.sin(rock) - 0.00056 * brace ** 2
    // Compress the elbow as the pads settle. Counter the change at the
    // carpus so the planted toes stay on the moving roof.
    const sink = 0.017 * yieldToRoof + 0.012 * give
    const elbowDrop = 0.003 * yieldToRoof + 0.003 * give
    shoulder.position.y =
      0.154 - 0.081 * liftOff + rise - sink + 0.012 * protract + 0.013 * unload +
      0.00058 * breath * tucked + assist * (0.018 + 0.003 * ripple)
    shoulder.position.z = -0.039 - 0.084 * liftOff - 0.004 * load + 0.007 * protract - 0.01 * gather - 0.22 * travel
    // Hold the wrist clear of the rider while the elbow keeps opening.
    const stretch = assist * smooth((0.91 - until) / 1.18)
    shoulder.rotation.set(
      0,
      0.23 * tucked + 0.061 * protract + 0.29 * assist + 0.18 * stretch - (0.78 * travel) / 0.302,
      0.167 * liftOff - 0.095 * arc - 0.175 * catchPip - 0.55 * assist - 0.071 * unload + rock,
      'YXZ',
    )
    elbow.position.y = -0.051 - elbowDrop
    elbow.rotation.set(
      0.027 * arc,
      0.41 * fold - 0.09 * protract + 0.072 * assist - 0.148 * drag,
      0.113 * liftOff - 0.058 * arc + 0.046 * catchPip - 0.205 * assist - 0.107 * unload,
    )
    wrist.rotation.set(
      0.041 * arc + 0.22 * stretch - 0.16 * wristLag,
      -0.12 * tucked + 0.09 * arc - 0.088 * shift + 0.12 * wristLag + 0.064 * drag,
      -0.231 * liftOff + 0.27 * arc - 0.22 * catchPip + 0.8 * assist + 0.14 * stretch + 0.36 * peel - rock,
    )
    // Compress around the sole plane, 31.25 mm below the carpus.
    // The final fraction of a millimetre follows the yielding roof.
    const compression = (0.163 + 0.064 * settle + 0.077 * drag) * load + 0.13 * spread
    wrist.scale.set(1 + 0.027 * load, 1 - compression, 1 + (0.093 + 0.061 * drag) * load + 0.058 * spread)
    wrist.position.y =
      0.069 + sink + elbowDrop - 0.03125 * compression - 0.00079 * load + 0.00065 * give + 0.015 * peel
    for (const [i, toe] of toes.entries()) {
      const relaxed = 1 - smooth((reach - 0.76 - i * 0.041) * 10)
      // The outside toe peels first. The longer middle toes stay curled
      // through the sideways sweep, then uncurl as the leg folds in.
      const delay = [0.022, 0.076, 0.123, 0.056][i]
      // The lifted wrist stretches the pads against the tin. Let the
      // middle pads drag for four ticks before the toes fold underneath.
      const cling = returning && !assisted ? pulse(release - 0.009, 0.075, 0.08 + delay) : 0
      const trail = [0.002, 0.012, 0.0124, 0.004][i] * cling
      const toeCurl = returning ? pulse(release - delay, 0.15 + delay, 0.32 + delay * 2) : 0
      const relax = returning ? pulse(sweepAge - 0.26 - delay, 0.18, 0.27) : 0
      toe.rotation.z =
        (0.41 - 0.046 * i) * toeCurl -
        0.125 * relax -
        (i < 2 ? 0.135 : 0.052) * brush +
        0.22 * relaxed +
        (0.29 - 0.058 * i) * assist -
        0.32 * catchPip +
        0.087 * liftOff * pulse((t % 7.4) - 4.17 - i * 0.042, 0.15, 0.31)
      const pad = load * pulse(edgeAge - i * 0.022, 0.086, 0.246)
      const knead = pulse(0.986 - until - i * 0.039, 0.126, 0.257) + pad
      toe.rotation.y = (i - 1.5) * (0.036 * reach + 0.038 * load + 0.035 * knead - 0.061 * catchPip - 0.086 * toeCurl)
      const grip = drag * pulse(seamAge - (3 - i) * 0.037, 0.104, 0.241)
      toe.position.z = (i - 1.5) * (0.021 + 0.0015 * load + 0.0019 * pad) - 0.0016 * knead - 0.005 * grip - 0.64 * trail
      toe.position.y = -0.005 + 0.0038 * relaxed + (i < 2 ? 0.003 : 0.001) * brush - trail
    }
    pawShadow.material.opacity = 0.91 * liftOff
    forearmShadow.material.opacity = 0.99 * liftOff
    sweep.position.x = 0.18 * curl - 0.032 * arc
    sweep.position.z = 0.12 * tucked - travel
    sweep.material.opacity = assisted ? 0 : 0.48 * smooth((reach - 0.32) / 0.48) * (1 - 0.68 * unload)
    contact.position.z = -0.004 * load - 0.023 * drag - travel
    contact.scale.set(1 + 0.05 * load, 1 + 0.14 * load, 1)
    contact.material.opacity = assisted
      ? 0
      : (0.74 + 0.24 * load) * reach ** 5 * (1 - catchPip) * (1 - smooth(unload / 0.36))
  }
}
