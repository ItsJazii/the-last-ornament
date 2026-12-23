import { shape } from './props'
import { skin } from './fur'
import { expression } from './expression'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { asset } from './assets'
import * as T from 'three'
import { glow, scanned, ball, box, group, mesh, mat, put, tube, v, batch } from './geo'
import { Game, smooth, clamp, ribbon, strideLength, track, trainSpeed, stop as endOfLine, trainSparks, lever, heading, handleLength, gravity } from './game'

export function star(parent: T.Object3D, r: number, m: T.Material) {
  const g = shape('star', 0.47 * r, 2.17 * r, 1.95 * r)
  g.rotateY(Math.PI / 2).translate(0, 0.12 * r, 0)
  return mesh(parent, g, m)
}
function joint(parent: T.Object3D, name: string, x: number, y: number, z = 0) {
  const bone = new T.Bone()
  bone.name = name
  bone.position.set(x, y, z)
  parent.add(bone)
  return bone
}

// Skin every thread in a garment to the same three pivots. The fold
// yields before the loose tip, with the lining and trim following it.
function flexFabric(fabric: T.Group, name: string, fold: T.Vector3, end: T.Vector3) {
  batch(fabric)
  const parts = fabric.children.filter((item): item is T.Mesh => item instanceof T.Mesh)
  const fixed = joint(fabric, name, 0, 0)
  const middle = joint(fixed, name + ' fold', fold.x, fold.y, fold.z)
  const tip = joint(middle, name + ' tip', end.x - fold.x, end.y - fold.y, end.z - fold.z)
  const span = fold.x - end.x
  skin(fabric, parts, [fixed, middle, tip], (x) => {
    const fraction = 0.5 + (fold.x - x) / span
    return fraction < 1 ? [0, 1, smooth(fraction)] : [1, 2, smooth(fraction - 1)]
  })
  return { middle, tip }
}

// Solve the right arm in chest space, biasing the elbow down and out.
// Segment lengths include the offset from the wrist to the palm centre.
function reachFor(goal: T.Vector3, chest: T.Bone, arm: T.Bone, elbow: T.Bone, wrist: T.Bone, amount: number) {
  const aim = chest.worldToLocal(goal.clone()).sub(arm.position)
  const upper = -elbow.position.y,
    lower = 3 - wrist.position.y
  const distance = clamp(aim.length(), lower - upper + 0.001, upper + lower - 0.01)
  aim.normalize()
  const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance)
  const pole = v(Math.sign(arm.position.x) * 0.48, -1, 0.24)
  pole.addScaledVector(aim, -pole.dot(aim)).normalize()
  const upperArm = aim
    .clone()
    .multiplyScalar(along)
    .addScaledVector(pole, Math.sqrt(upper ** 2 - along ** 2))
  const forearm = aim.multiplyScalar(distance).sub(upperArm)
  const down = v(0, -1, 0)
  const shoulderRotation = new T.Quaternion().setFromUnitVectors(down, upperArm.normalize())
  const elbowRotation = shoulderRotation
    .clone()
    .invert()
    .multiply(new T.Quaternion().setFromUnitVectors(down, forearm.normalize()))
  arm.quaternion.slerp(shoulderRotation, amount)
  elbow.quaternion.slerp(elbowRotation, amount)
  wrist.quaternion.slerp(new T.Quaternion(), amount)
}
export async function pip(scene: T.Object3D, props: Promise<void>) {
  const [{ scene: portrait }] = await Promise.all([new GLTFLoader().loadAsync(asset('models/elf.glb')), props])
  const doll = portrait.getObjectByName('Pip') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  doll.material.map!.anisotropy = 8
  doll.material.normalScale.setScalar(0.65)
  const root = group(scene)
  root.scale.setScalar(0.001)
  const pelvis = joint(root, 'Pelvis', 0, 45)
  const spine = joint(pelvis, 'Spine', 0, -2)
  const torso = joint(spine, 'Chest', 0, 0)
  const neck = joint(torso, 'Neck', 0, 30)
  const skull = joint(neck, 'Pip head', 0, 14)
  const crown = joint(skull, 'Cap fold', 19, 18)
  const tip = joint(crown, 'Cap tip', 11, -4)
  const bell = joint(tip, 'Bell', 7, -10)
  const emote = expression(skull, portrait)
  const profile = [
    [10, -6],
    [9, -4.6],
    [6.3, -3],
    [4.7, -1],
    [4.3, 2],
    [4.45, 4.9],
    [4.9, 7],
    [4.4, 10],
  ]
  const throat = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    32,
  )
  const complexion = (skull.getObjectByName('Face') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>)
    .material
  const uv = throat.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, 0.51 + 0.095 * Math.sin(uv.getX(i) * Math.PI * 2), 0.94 - 0.105 * uv.getY(i))
  }
  mesh(
    neck,
    throat,
    new T.MeshStandardMaterial({ map: complexion.map, roughness: 0.74, color: 0xf2d5c9 }),
    0,
    0,
    1,
  )
  const legs: T.Bone[] = [],
    knees: T.Bone[] = [],
    boots: T.Bone[] = [],
    hem: T.Bone[] = []
  const arms: T.Bone[] = [],
    elbows: T.Bone[] = [],
    hands: T.Bone[] = []
  for (const side of [-1, 1]) {
    const suffix = side < 0 ? '.L' : '.R'
    const thigh = joint(pelvis, 'Thigh' + suffix, side * 8.6, 0)
    const knee = joint(thigh, 'Shin' + suffix, 0, -20)
    legs.push(thigh)
    knees.push(knee)
    boots.push(joint(knee, 'Ankle' + suffix, 0, -20))
    hem.push(joint(pelvis, 'Coat hem' + suffix, side * 8.6, 8, -10))
    const arm = joint(torso, 'UpperArm' + suffix, side * 15, 21, -1.2)
    arm.rotation.z = (side * Math.PI) / 2
    const elbow = joint(arm, 'Forearm' + suffix, 0, -12)
    arms.push(arm)
    elbows.push(elbow)
    hands.push(joint(elbow, 'Wrist' + suffix, 0, -12))
  }
  // In the T-pose the glove extends along X, with the thumb toward -Z.
  // Pivot each finger at its base and share vertices across the leather folds.
  const digits = hands.map((hand, i) => {
    const side = i === 0 ? -1 : 1
    return [-6, -4.5, -2.5, -0.5, 1.5].map((z, finger) =>
      joint(
        hand,
        ['Thumb', 'Index', 'Middle', 'Ring', 'Little'][finger] + (i ? '.R' : '.L'),
        -side * 1.1,
        finger === 0 ? -1.6 : -3.1,
        z + 1.2,
      ),
    )
  })
  // Bind in the portrait T-pose. Share each seam with its neighbouring
  // joint so the sleeve bends without separating from the glove.
  const rig = [
    torso,
    neck,
    skull,
    crown,
    tip,
    bell,
    ...legs,
    ...knees,
    ...boots,
    ...arms,
    ...elbows,
    ...hands,
    pelvis,
    ...hem,
  ]
  const fingerStart = rig.length
  rig.push(...digits.flat())
  skin(root, [doll], rig, (x, y, z) => {
    const side = x > 0 ? 1 : 0
    const width = Math.abs(x)
    // Lift the front panel over the advancing thigh. Fade into the side
    // seam and leave the toggles on the upper chest.
    if (y > 41 && y < 52 && z < -3) {
      const flare = smooth((-z - 3) / 7) * smooth((52 - y) / 6) * smooth((y - 41) / 2) * smooth(width / 5)
      const chest = smooth((y - 44) / 13)
      return [0, 18, 1 - chest, 19 + side, flare]
    }
    if (y < 44) {
      if (y > 37) return [6 + side, 18, smooth((y - 37) / 5)]
      if (y < 17) return [10 + side, 8 + side, smooth((y - 8) / 6)]
      return [8 + side, 6 + side, smooth((y - 20) / 10)]
    }
    if (y < 57) return [18, 0, smooth((y - 44) / 13)]
    if (y > 74) {
      // The lower half of the bell is level with the earlobe.
      if (x > 30 && y < 95) return [4, 5, smooth((95 - y) / 4)]
      if (x > 15 && y > 87) {
        if (x > 25 && y > 91) return [3, 4, smooth((x - 25) / 9)]
        return [2, 3, smooth((x - 15) / 10) * smooth((y - 87) / 10)]
      }
      return [2, 2, 0]
    }
    if (width > 10 && y > 57 && y < 71) {
      if (width > 40) {
        const finger = clamp((z + 6.5) / 2, 0, 4)
        const distal = smooth((width - 40) / (finger < 1 ? 2.2 : 4.4))
        const nearest = fingerStart + side * 5 + Math.floor(finger)
        return [16 + side, nearest, distal, Math.min(nearest + 1, fingerStart + side * 5 + 4), finger % 1]
      }
      if (width > 32) return [14 + side, 16 + side, smooth((width - 36) / 4)]
      if (width > 20) return [12 + side, 14 + side, smooth((width - 23) / 8)]
      return [
        0,
        12 + side,
        smooth((width - 10) / 7) * smooth((71 - y) / 2) * smooth((10 - Math.abs(z + 1)) / 3),
      ]
    }
    return [0, 1, smooth((y - 69) / 4) * 0.24]
  })
  // Scale the hat and its moving tip together about the head pivot.
  skull.scale.setScalar(1.04)
  skull.position.y = 18.9
  const legLength = 37
  for (const joint of knees) joint.position.y = -legLength / 2
  for (const joint of boots) joint.position.y = -legLength / 2
  for (const joint of elbows) joint.position.y = -14
  for (const joint of hands) joint.position.y = -14
  const positions = doll.geometry.attributes.position
  // Lengthen the fitted coat from waist to shoulders in bind space.
  for (let i = 0; i < positions.count; i++) {
    const x = Math.abs(positions.getX(i))
    const y = positions.getY(i)
    if (y > 74) {
      const flop = smooth((positions.getX(i) - 18) / 15)
      // Carry the hanging bell past the tip of the ear even when it perks up.
      positions.setX(i, positions.getX(i) * 1.05 + 14 * flop)
      positions.setY(i, y + 2.1 + 4.4 * flop + 3.6 * smooth((y - 95) / 14))
      positions.setZ(i, positions.getZ(i) * 1.085 - 5 * flop)
    } else if (y < 19) {
      const boot = smooth((19 - y) / 10)
      positions.setX(i, positions.getX(i) + Math.sign(positions.getX(i)) * 0.18 * (x - 8.6) * boot)
      positions.setZ(i, positions.getZ(i) * (1 + 0.08 * boot))
    } else if (y > 44) {
      const tuck = smooth((y - 66.5) / 4) * smooth((18 - x) / 4)
      const slope = 1.8 * smooth((x - 8) / 7) * smooth((21 - x) / 5) * smooth((y - 56) / 9)
      positions.setY(i, y + 2 * smooth((y - 44) / 19) * smooth((20 - x) / 8) - 3.6 * tuck - slope)
      const flare = smooth((65 - y) / 18) * smooth((22 - x) / 5)
      positions.setX(i, positions.getX(i) * (1 + 0.21 * flare - 0.26 * tuck))
      positions.setZ(i, positions.getZ(i) * (1 + 0.18 * flare - 0.35 * tuck))
    }
  }
  neck.position.y += 2
  const olive = scanned('fleece', 0x7d822f, 0.28, 0.44, 0.89, 0.9)
  const collar = group(torso, 0, 27.5, 0)
  collar.scale.set(1.29, 1.02, 1.32)
  collar.rotation.set(-0.15, 0.15, -0.11)
  // A continuous draped cowl. The crossed folds open at the shoulder
  // and close under the chin, with raised yarn along the turned edge.
  const moss = scanned('fleece', 0x878632, 1.6, 0.4, 0.96, 0.7)
  function stitchPoint(angle: number, t: number, depth = 0) {
    const bias = Math.sin(angle + 0.35)
    const fold = Math.sin(10.8 * t + bias * 1.85 + 0.42 * Math.cos(3 * angle))
    const radius = 12.5 - 1.3 * t + 0.68 * fold + 0.55 * Math.sin(3 * angle) + depth
    const shoulder = (1 - t) ** 2 * Math.sin(angle) ** 4
    const y = -2.15 + 2.4 * shoulder + 9.7 * t + (3 * t - 2.2) * bias + 0.62 * Math.cos(2 * angle + t)
    return v(radius * Math.sin(angle), y, radius * Math.cos(angle))
  }
  const wrap = new T.PlaneGeometry(1, 1, 96, 32)
  const yarn = wrap.attributes.position
  for (let i = 0; i < yarn.count; i++) {
    const angle = ((i % 97) * Math.PI) / 48
    const t = Math.floor(i / 97) / 32
    const point = stitchPoint(angle, t)
    yarn.setXYZ(i, point.x, point.y, point.z)
  }
  wrap.computeVertexNormals()
  moss.side = T.DoubleSide
  mesh(collar, wrap, moss)
  for (const t of [0, 1]) {
    const path = Array.from({ length: 97 }, (_, i) => stitchPoint((i * Math.PI) / 48, t, -0.47))
    tube(collar, olive, path, 1.05, 96, 8)
  }
  for (let j = 0; j < 106; j++) {
    const loop = Array.from({ length: 21 }, (_, k) => {
      const t = k / 20
      const angle = (j * Math.PI) / 53 + 0.018 * Math.cos(t * 29) + 0.15 * t
      return stitchPoint(angle, t, 0.06 + 0.087 * Math.sin(t * 29 + j))
    })
    tube(collar, olive, loop, 0.123, 24, 3)
  }
  // Continue the rolled upper edge inward beneath the jaw.
  ball(collar, olive, 0, 5, 0, 11.96, 3.49, 11.73, 32)
  batch(collar)
  const scarf = group(torso, -6, 29, 8)
  scarf.scale.setScalar(0.9)
  for (let i = 0; i < 5; i++)
    for (const sign of [-1, 1]) {
      const yarn = Array.from({ length: 63 }, (_, j) => {
        const t = j / 62
        const twist = 1.34 * j + 0.7 * i
        return v(
          -31 * t,
          i * 1.92 - 14 * t - 3.1 * Math.sin(t * 3.14) + sign * 0.72 * Math.cos(twist),
          23 * t + 0.74 * t * i + 1.52 * Math.sin(5.6 * t) + sign * 0.71 * Math.sin(twist),
        )
      })
      tube(scarf, olive, yarn, 0.99, 62, 5)
    }
  for (let i = 0; i < 7; i++) {
    tube(
      scarf,
      olive,
      [
        v(-29, i - 13, 21.2 + i * 0.48),
        v(-32, i * 1.43 - 14, 21.9 + i * 0.48),
        v(-38 + 1.83 * Math.sin(i * 6.9), 1.75 * i - 17 + 2 * Math.cos(i * 4), 24 + i * 0.71),
      ],
      0.54,
      5,
      4,
    )
  }
  const { middle: fold, tip: fringe } = flexFabric(scarf, 'Scarf', v(-10, -5, 7), v(-24, -10, 17))
  const straps = group(torso, 0, 3, 0)
  const leather = mat(0x552910, 0.65)
  const stitch = mat(0xc89155, 0.83)
  const flap = mat(0x843f1f, 0.69)
  const buckle = mat(0xd2a457, 0.32, 0.76)
  // The star clips to the flap of the little leather pack.
  box(straps, leather, 0, 11, 12, 21, 18, 9, 2.6)
  box(straps, flap, 0, 16, 13.2, 21.4, 9.4, 9.5, 2.15)
  for (const side of [-1, 1]) {
    const path = [
      v(side * 9, 11, -8),
      v(side * 11.5, 21, -6),
      v(side * 11, 24, 2),
      v(side * 8, 20, 9),
      v(side * 7, 19, 14),
    ]
    tube(straps, leather, path, 1.16)
    box(straps, leather, side * 7.5, 11, 17.4, 2.1, 14, 1.45, 0.5)
    box(straps, buckle, side * 7.5, 9, 18.2, 3.1, 2.8, 0.6, 0.24)
    box(straps, leather, side * 7.5, 9, 18.5, 2, 1.7, 0.42, 0.18)
    for (let i = 0; i < 12; i++) {
      ball(straps, stitch, side * 8.23, 5 + i * 1.08, 18.11, 0.105, 0.31, 0.1, 6)
    }
  }
  batch(straps)
  const mount = group(straps, 0, 12, 20)
  mount.name = 'StarMount'
  const gold = mat(0xffc14c, 0.24, 0.72)
  gold.emissive.set(0xfc7c0c)
  gold.emissiveIntensity = 0.19
  const topper = star(scene, 0.011, gold)
  topper.name = 'Brass star'
  const jewel = mat(0xffcc65, 0.19, 0.44)
  jewel.emissive.set(0xff9821).multiplyScalar(0.72)
  const inset = star(topper, 0.0081, jewel)
  inset.position.z = 0.0018
  ball(topper, mat(0xffe284), 0, 0, 0.005, 0.00149)
  glow(topper, 0, 0, 0.006, 0.047, 0xff931d, 0.79)
  glow(topper, 0, 0, 0.006, 0.011, 0xffef99, 1.32)
  const light = put(topper, new T.PointLight(0xffaf38, 0.0012, 0.067), 0, 0, -0.001)
  const origin = v()
  const handoff = v()
  // The right hand unhooks the star, carries it around the coat and
  // lets go as the magic lift starts. Waypoints are in chest millimetres.
  const carry = new T.CatmullRomCurve3([
    v(0, 15, 20),
    v(21, 12, 19),
    v(35, 13, 3),
    v(29, 17, -15),
    v(15, 20, -28),
  ])
  const rotation = new T.Quaternion()
  const stepDuration = 0.11
  const feet = boots.map(() => ({
    hip: v(), ankle: v(), pitch: 0, turnout: 0,
    railX: 0, stepStart: 0, stepTime: 0, plant: v(), planted: false, heading: 0, offset: v(), twist: 0, heelLift: 0,
    launch: v(), launchPitch: 0,
  }))
  // Keep a pose before hand IK so a constrained wrist never feeds
  // back into the next arm swing. The chest leads the heavier sleeves.
  const followThrough = [spine, torso, ...arms, ...elbows, ...hands].map((joint, i) => ({
    joint, pose: new T.Quaternion(), rate: [38, 32, 29, 27, 24][Math.floor(i / 2)],
  }))
  const localRotation = new T.Quaternion()
  const shoeRotation = new T.Quaternion()
  const shoeAngles = new T.Euler()
  const tau = Math.PI * 2
  let previous: Game | undefined
  let previousVy = 0,
    impact = 0,
    settling = 0,
    packRise = 0,
    packSpeed = 0
  let lookAhead = 0,
    gazeHeading = 0,
    headLag = 0
  let yaw = 0,
    gait = 0,
    crouch = 0,
    bank = 0,
    airBlend = 0,
    lean = 0,
    pitch = 0,
    glanceYaw = 0
  let bellPitch = 0,
    scarfPitch = 0,
    bellSpeed = 0,
    recoil = 0,
    start = 0,
    stop = 0
  let idleTime = 0,
    stopFoot = -1,
    curiosity = 0,
    capSwing = 0,
    capLag = 0,
    looseEnd = 0
  let railLean = 0, railShock = 0, railTurn = 0, railReach = 0
  let wasRunning = false,
    wasGrounded = true,
    preparation = 0,
    flight = 0,
    armSwing = 0,
    follow = 0,
    lead = 1,
    jumps = 0,
    turnRate = 0,
    arrival = 0,
    greeting = 0,
    braking = 0,
    carryThrough = 0
  return (g: Game, delta: number, end = 0, target = v(), position = g.position, distanceRun = g.distanceRun, coach?: T.Group) => {
    const reset = previous !== g
    if (reset) {
      previous = g
      railLean = railShock = railTurn = railReach = 0
      previousVy = impact = settling = packRise = packSpeed = lookAhead = headLag = 0
      yaw = -g.facing
      gazeHeading = yaw
      turnRate = arrival = braking = carryThrough = 0
      greeting = smooth((g.intro / g.openingLength - 0.412) / 0.364)
      for (const foot of feet) {
        foot.planted = false
        foot.twist = 0
        foot.heelLift = 0
        foot.offset.set(0, 0, 0)
      }
      gait = crouch = bank = airBlend = lean = pitch = glanceYaw = 0
      bellPitch = scarfPitch = bellSpeed = recoil = start = stop = jumps = 0
      wasRunning = false
      stopFoot = -1
      preparation = flight = armSwing = follow = 0
      wasGrounded = g.grounded
      idleTime = curiosity = capSwing = capLag = looseEnd = 0
      for (const panel of hem) panel.rotation.x = 0
      lead = 1
    }
    const damp = (x: number, y: number, k: number) => T.MathUtils.damp(x, y, k, delta)
    const lerp = T.MathUtils.lerp
    const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
    const slide = g.mode === 'slide'
    const train = g.mode === 'train'
    const air = !g.grounded
    const moving = g.running && g.grounded && !g.bounce && !g.rescue
    const signal = g.mode === 'signal'
    const watch = signal && g.signal.lit >= 0 ? 1 - g.signal.lit : 0
    const mistake = signal && g.signal.error ? Math.sin(Math.PI * clamp(-g.signal.clock / 48)) : 0
    const quiet = !moving && !air && !train && !slide && !g.pulling && !g.bounce && !end && !signal
    if (!quiet) stopFoot = -1
    else if (wasRunning) stopFoot = feet.findIndex((foot) => foot.planted)
    idleTime = quiet ? idleTime + delta : 0
    // A quick check over the shoulder, then a slower shift back to the route.
    const idleBeat = idleTime % 11.3
    const checkBehind = smooth((idleBeat - 2.16) / 0.42) * smooth((4.53 - idleBeat) / 0.84)
    curiosity = damp(curiosity, checkBehind, quiet ? 6 : 12)
    const phase = (distanceRun / strideLength) % 1
    if (moving && !wasRunning) start = 1
    if (g.braking && !braking) stop = 1
    braking = damp(braking, g.braking ? 1 : 0, g.braking ? 28 : 12)
    if (braking < 0.006) braking = 0
    if (wasGrounded && air) {
      if (wasRunning) lead = phase < 0.5 ? -1 : 1
      else if (arrival < 0.1) lead = ++jumps % 2 ? 1 : -1
      for (const foot of feet) {
        foot.launch.copy(foot.ankle)
        foot.launchPitch = foot.pitch
      }
      bellSpeed -= 5
    }
    if (!wasGrounded && g.grounded) {
      arrival = 1
      impact = clamp(-previousVy * 0.78, 0.48, 1.24)
      recoil = impact
      bellSpeed += 11 * impact
      packSpeed -= 38 * impact
    }
    wasGrounded = g.grounded
    previousVy = g.vy
    wasRunning = moving
    flight = air ? flight + delta : 0
    start = damp(start, 0, 10)
    stop = damp(stop, 0, 8)
    recoil = damp(recoil, 0, 7)
    arrival = damp(arrival, 0, air ? 32 : 9)
    const pace = moving ? (g.pulling ? 1 : g.pace) : 0
    gait = damp(gait, Math.sqrt(pace), moving ? 26 : 17)
    crouch = damp(crouch, slide ? 1 : 0, 12)
    airBlend = damp(airBlend, air ? 1 : 0, air ? 15 : 17)
    bank = damp(bank, slide ? clamp(g.lateral * 5 - g.slideSpeed * 1.75, -0.95, 0.95) : 0, 10)
    let direction = end > 0 ? heading(g.position, target) : g.facing
    if (moving && pace > 0.08 && !g.pulling) direction = Math.atan2(g.velocityX, -g.velocityZ)
    // At the armrest the guided jump stops moving horizontally before
    // touchdown. Turn into the ribbon while the feet are still free.
    if (g.mode === 'sofa' && (g.next?.kind === 'arm' || g.pad.kind === 'arm')) {
      const turnIn = air ? smooth((0.08 - g.vy) / 0.63) : Number(g.pad.kind === 'arm')
      direction += wrapAngle(ribbon(0).yaw - direction) * turnIn
    }
    const turn = wrapAngle(-direction - yaw)
    // A planted leg resists the initial twist. Steer with the eyes and
    // shoulders first, then roll through the supporting hip.
    turnRate = damp(turnRate, clamp(turn * (air ? 10 : 14), -9, 9), 21)
    yaw += turnRate * delta
    const pivot = turnRate * 0.047
    const onSpring = g.pad.kind === 'pillow'
    const rebound = onSpring ? g.pillowPhase : 0
    const compression = g.compression
    // Shoulders follow the hips into a landing, then take longer to settle.
    settling = damp(settling, compression * impact, compression > settling ? 27 : 10)
    greeting = damp(greeting, smooth((g.intro / g.openingLength - 0.412) / 0.364), 17)
    const skip = greeting * (0.77 + 0.23 * Math.cos(5.3 * g.time))
    // Load the legs on approach, without delaying the player's jump input.
    let gather = 0
    if (!air && !g.rescue) {
      if (g.mode === 'sofa' && g.next?.kind === 'pillow') gather = smooth((1.69 - g.position.z) / 0.1)
      if (g.mode === 'river' && g.next && !g.atBell) gather = 0.73 * smooth((0.22 - g.landingHold) / 0.19)
      if (g.mode === 'station' && g.leverOn) gather = smooth((g.time - g.pulledAt - 0.13) / 0.18)
      if (train) gather = smooth((0.75 - g.untilPaw) / 0.33) * smooth((g.untilPaw + 0.12) / 0.23)
      if (g.mode === 'climb' && !g.bounce) gather = 0.58 * smooth((0.32 - g.landingHold) / 0.25)
    }
    preparation = damp(preparation, gather, air ? 18 : 16)
    const breathing = Math.sin(g.time * 2.74 + 0.29 * Math.sin(g.time * 0.84))
    const catchLift = g.scoop
    const seam = g.mode === 'sofa' && g.next ? smooth((0.24 - Math.abs(g.position.z - g.next.z)) / 0.13) : 0
    const beat = tau * (phase - 0.025)
    const stride = gait * (0.92 + 0.11 * seam) * Math.cos(beat - 0.13 * Math.sin(beat * 2))
    armSwing = damp(armSwing, stride, 32)
    follow = damp(follow, armSwing, 21)
    const strideLag = 0.75 * armSwing + 0.25 * follow
    // The approach to a bend leads the carriage. The pelvis follows the
    // suspension and the arms lag the weight transfer onto the outside foot.
    const riding = train && !g.rescue
    const speed = riding ? g.trainVelocity / trainSpeed : 0
    const curve = riding ? wrapAngle(track(g.travel + 0.19).angle - track(g.travel - 0.1).angle) : 0
    const token = riding && trainSparks.find((s) => s.distance > g.travel && s.distance - g.travel < 0.4)
    const reachLane = token ? Math.sign(token.lane) * Math.sin(Math.PI * (token.distance - g.travel) / 0.4) : 0
    railReach = damp(railReach, reachLane, 9)
    railTurn = damp(railTurn, speed * curve * 2.4, 6)
    const transfer = riding ? smooth((endOfLine - g.travel) / 0.18) * g.lateral * 16 : 0
    railLean = damp(railLean, transfer - 0.84 * railTurn + 0.45 * railReach, 7)
    const jolt = riding && coach ? coach.rotation.x * 65 + coach.position.y * 730 : 0
    railShock = damp(railShock, jolt, 18)
    const balance = (railLean + 0.29 * railShock) * (1 - airBlend)
    const spreadArms = speed * (1 - airBlend) * (0.41 + 0.28 * railTurn + 0.2 * Math.abs(railLean))
    // Sweep the leading hand through each spark, following it only until
    // contact. Pull the palm back toward the pocket as the train goes by.
    const catchTarget = riding && trainSparks.find((s) => Math.abs(s.distance - g.travel) < 0.16)
    const ahead = catchTarget ? catchTarget.distance - g.travel : 1
    const across = catchTarget ? (catchTarget.lane - g.lateral) * 1000 : 0
    const scoop = smooth((0.145 - ahead) / 0.115) * smooth((ahead + 0.108) / 0.13) *
      smooth((49 - Math.abs(across)) / 21) * (1 - airBlend)
    const catchHand = catchTarget && catchTarget.lane > 0 ? 1 : 0
    const brace = train ? g.reach * smooth((g.untilPaw + 0.27) * 2.4) : 0
    const pullTime = g.time - g.pulledAt
    const pull =
      g.mode === 'station' && g.pulledAt > 0
        ? smooth((pullTime + 0.15) / 0.15) * smooth((0.36 - pullTime) / 0.12)
        : 0
    // On a high drum the surface arrives well before a flat-ground landing.
    const surface = train ? 0.14 : (g.next?.y ?? g.pad.y)
    const toLand =
      (g.vy + Math.sqrt(Math.max(0, g.vy * g.vy + 2 * gravity * (g.position.y - surface)))) / gravity
    const falling = smooth((0.32 - toLand) / 0.28)
    const push = air ? smooth(flight / 0.105) * smooth((0.245 - flight) / 0.14) : 0
    const tuck = airBlend * smooth((flight - 0.046) / 0.2) * (1 - falling)
    const reachDown = airBlend * falling
    // Rotate the reaching arm past the knee as upward speed ebbs.
    const unwind = airBlend * smooth((0.46 - g.vy) / 0.64) * (1 - 0.72 * falling)
    const landing = air ? falling * smooth((0.19 - g.vy) / 0.33) : arrival
    const planted = onSpring && !air
    const contact = gait * Math.cos(tau * (phase - 0.13))
    const idleShift = Math.tanh(2.1 * Math.sin(g.time * 1.16 + 0.42 * Math.sin(g.time * 1.7) + 0.79))
    const weight = (1 - gait) * (1 - airBlend) * idleShift - contact
    const resting = (1 - gait) * (1 - airBlend) * (1 - crouch) * (1 - speed)
    const approach =
      g.mode === 'station' && (!g.leverOn || g.pulling)
        ? smooth((0.22 - Math.hypot(g.position.x - lever.x, g.position.z - lever.z)) / 0.14)
        : 0
    const glanceLever = clamp(wrapAngle(-heading(g.position, lever) - yaw), -1, 1) * approach
    lean = damp(lean, (train ? 0.13 + 0.12 * railShock + 0.11 * railTurn : 0.026) + 0.29 * gait + 0.38 * start - 0.41 * braking, 14)
    carryThrough = damp(carryThrough, braking + 0.5 * arrival - 0.52 * start, 12)

    root.position.copy(position)
    // Settle onto the upper edge of the curling paw. The train can
    // catch an early or late leap with the feet already above the tin.
    if (g.rescue) {
      const ontoPaw = smooth(catchLift / 0.66)
      root.position.y = lerp(g.position.y, 0.193, ontoPaw) + 0.057 * catchLift
      root.position.z += (0.028 - trainSpeed * g.untilPaw) * catchLift
      root.position.x -= g.lateral * catchLift
    }
    if (g.mode === 'sofa' && g.grounded) {
      if (g.pad.kind === 'seat') root.position.y -= 0.0016 + 0.00154 * compression
      if (onSpring) root.position.y -= 0.011 * compression
    }
    if (g.pad.kind === 'drum' && g.grounded) root.position.y -= 0.004 * compression
    // Orient the whole stance to the local slope, then counter-rotate the
    // chest to keep the centre of mass between the boots.
    let slope = 0,
      roll = 0
    if (slide) {
      const before = ribbon(Math.max(0, g.slide - 0.002), g.lateral)
      const after = ribbon(Math.min(1, g.slide + 0.002), g.lateral)
      slope = Math.atan2(after.y - before.y, Math.hypot(after.x - before.x, after.z - before.z))
      roll = Math.atan((ribbon(g.slide, g.lateral + 0.009).y - ribbon(g.slide, g.lateral - 0.009).y) / 0.018)
      root.position.y += 0.0015
    }
    if (riding && coach) {
      // A chord between the axles sits inside the track centreline on bends.
      // Solve in the actual tilting coach frame, including suspension travel.
      const rideWeight = (air ? 0 : 1 - airBlend) * smooth((endOfLine - g.travel) / 0.11)
      const deck = coach.localToWorld(v(g.lateral, 0.1407, 0))
      root.position.lerp(deck, rideWeight)
      slope = coach.rotation.x * rideWeight
      roll = coach.rotation.z * rideWeight
      yaw += wrapAngle(coach.rotation.y - yaw) * rideWeight
    }
    root.rotation.set(slope, yaw, roll + 0.44 * catchLift, 'YXZ')
    const atEase = train || g.outside ? 0 : resting * (1 - approach) * (1 - smooth(end * 3))
    const supportShift = stopFoot < 0 ? 0 : (stopFoot ? 1 : -1) * 3.5 * smooth(idleTime / 0.08) * Math.exp(-idleTime * 6)
    // Move the outside boot first, then bring the other boot under the hips.
    // Aim slightly beyond the current lane so the sole can stay put on contact.
    const lateral = g.lateral * 1000
    const groundedRide = riding && !air && !reset && arrival <= 0.65
    if (!groundedRide) {
      for (const foot of feet) {
        foot.railX = lateral
        foot.stepTime = 0
      }
    } else if (!feet.some(foot => foot.stepTime > 0)) {
      const left = lateral - feet[0].railX
      const right = lateral - feet[1].railX
      const index = Math.abs(left - right) < 1 ? Number(right > 0) : Number(Math.abs(right) > Math.abs(left))
      const foot = feet[index]
      if (Math.abs(lateral - foot.railX) > 3) {
        foot.stepStart = foot.railX
        foot.stepTime = stepDuration
      }
    }
    const footLoad = Math.sin((feet[0].stepTime - feet[1].stepTime) * Math.PI / stepDuration)
    const shift = 3.2 * footLoad + (2.9 + 2.5 * atEase) * weight + 2.7 * bank + 3.6 * balance + 2.95 * curiosity + 4.2 * skip - 7 * pivot + supportShift
    const absorb = onSpring ? 0.68 * compression + 0.32 * settling : compression
    const hipBack = 5 * crouch + 4.7 * absorb - 1.8 * gait - 3.8 * carryThrough + 3.8 * preparation
    let hipY =
      legLength +
      2.3 +
      0.34 * breathing -
      3.6 * brace -
      (5.9 + 4.8 * impact + (onSpring ? 2.1 : 0)) * absorb -
      14 * crouch -
      2 * pull -
      4 * braking
    hipY += gait * (-5.15 - 2.1 * Math.cos(2 * tau * (phase - 0.108))) - 6.25 * preparation + 1.84 * push
    hipY -= speed * (3.7 + 1.7 * railTurn + 1.6 * Math.abs(railShock))
    const hipTurn = -0.11 * railTurn - 0.09 * railReach - 0.15 * skip - 0.19 * stride + 0.1 * lead * tuck - 0.13 * curiosity
    const hipRoll = -0.09 * footLoad - 0.079 * contact + (0.171 * atEase - 0.066 * resting) * weight + 0.097 * bank
    pelvis.rotation.set(0, hipTurn, hipRoll, 'YXZ')
    // Plan both ankle targets before solving either knee. Both legs share
    // one hip height, limited by the reach of the supporting leg.
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1
      const foot = feet[j]
      const cycle = (phase + 0.5 * j) % 1
      const stance = 0.26
      const swing = clamp((cycle - stance) / (1 - stance))
      const arc = Math.sin(swing * Math.PI)
      const travel = strideLength * 1000
      const reach = travel * stance * 0.5
      // The stance foot cancels actual root displacement, even at low speed.
      // Match that velocity at each end of the swing for a soft toe-off.
      const coast = swing * (1 - swing)
      const step =
        cycle < stance
          ? travel * cycle - reach
          : reach * (1 - 2 * smooth(swing)) + travel * (1 - stance) * coast * (1 - 2 * swing) / (1 + 5 * coast)
      const recovery = Math.sin(Math.PI * Math.pow(swing, 0.82))
      const toeLift = smooth(swing / 0.07) * smooth((0.35 - swing) / 0.28)
      const runningLift = 4.7 * toeLift + recovery * (18.6 + 3.2 * seam + 4.6 * Math.sin(tau * swing) + side * 0.85)
      const forwardKnee = side * lead
      const leapZ = forwardKnee * (7 + 11 * tuck - 3 * falling) - 4.7 * tuck + 5 * push
      const trail = side * (train ? 8 : 3.6 + 2.3 * atEase)
      const kick = j === 0 ? skip : 0
      let z = lerp(trail - 15 * kick, step, gait)
      z = lerp(z, leapZ, air ? airBlend : 0)
      z = lerp(z, -7 - side * 10, crouch)
      // The front heel arrives first. Hold the boot in place as the
      // pillow flattens, then pivot over the toe on release.
      const backFoot = forwardKnee > 0
      const heel = backFoot ? -0.28 : 0.18
      const touch = planted ? 1 - smooth(rebound / (backFoot ? 0.68 : 0.42)) : landing
      const toeOff = planted ? smooth((rebound - 0.54) / 0.46) : 0
      z = lerp(z, backFoot ? 12 : -11, planted || (g.bounce && !air) ? 1 : landing)
      let height =
        runningLift * gait * (1 - airBlend) + (air ? tuck * (16.1 + 3.6 * forwardKnee) + 3 * push : 0)
      if (stopFoot >= 0 && j !== stopFoot) {
        const settleStep = smooth(idleTime / 0.18)
        z = lerp(z, trail, settleStep)
        height = height * (1 - settleStep) + 3.2 * Math.sin(Math.PI * settleStep)
      }
      foot.pitch =
        gait * arc * (-1.17 + 1.65 * swing) -
        0.53 * push -
        tuck * (0.46 + 0.36 * forwardKnee) +
        0.12 * reachDown * (1 - smooth((0.105 - toLand) / 0.083))
      if (!air) foot.pitch = foot.pitch * (1 - landing) + 0.49 * kick
      if (planted || landing) {
        if (planted) height = 0
        foot.pitch += heel * touch - toeOff * (backFoot ? 0.59 : 0.32)
        if (backFoot) height += 7 * touch + 6 * toeOff
      }
      const leaving = air ? 1 - smooth(flight / (backFoot ? 0.155 : 0.128)) : 0
      foot.pitch = lerp(foot.pitch, foot.launchPitch, leaving)
      z = lerp(z, foot.launch.z, leaving)
      foot.turnout = -side * (0.09 + 0.27 * crouch + 0.09 * resting)
      const clearance = Math.max(0, -16.3 * Math.sin(foot.pitch), 7.6 * Math.sin(foot.pitch))
      foot.ankle.set(
        side * (9.6 + 3 * crouch + 2 * resting + 2.4 * arc * gait),
        5 + Math.max(lerp(height + 9 * kick, foot.launch.y - 5, leaving), clearance) + catchLift * (9 + side * 4),
        z,
      )
      // Step across the roof one boot at a time. During each short
      // support interval its lateral coordinate stays fixed on the coach.
      if (foot.stepTime > 0) {
        foot.stepTime = Math.max(0, foot.stepTime - delta)
        const step = 1 - foot.stepTime / stepDuration
        const leadX = clamp(lateral + 54 * g.roofSpeed, -51, 51)
        foot.railX = lerp(foot.stepStart, leadX, smooth(step))
        foot.ankle.y += 6.4 * Math.sin(Math.PI * step)
        foot.pitch -= 0.24 * Math.sin(Math.PI * step)
      }
      if (groundedRide) foot.ankle.x += foot.railX - lateral
      // Cancel translation AND rotation during support, including a
      // direction change before the next foot has swung into place.
      const support = j === stopFoot || (moving && cycle < stance && !g.pulling)
      if (support && !foot.planted) {
        root.localToWorld(foot.plant.copy(foot.ankle))
        foot.heading = yaw + foot.turnout
      }
      foot.hip.copy(legs[j].position).applyQuaternion(pelvis.quaternion)
      if (support) {
        const planted = root.worldToLocal(foot.offset.copy(foot.plant))
        // During a restart the first step can begin directly underneath
        // the body. Roll off the toe before the knee runs out of reach.
        const extent = Math.hypot(planted.x - shift - foot.hip.x, planted.z - hipBack - foot.hip.z)
        const release = smooth((extent - 24) / 10)
        const twist = wrapAngle(foot.heading - yaw - foot.turnout)
        // On a tight turn, lift the heel before the sole changes bearing.
        // Keep the ball of the boot against the cushion as it rolls.
        const roll = moving ? smooth((Math.abs(twist) - 0.14) / 0.33) * smooth((cycle - 0.13) / 0.13) : 0
        foot.heelLift = 0.31 * roll
        const rise = Math.sin(foot.heelLift)
        const bend = 1 - Math.cos(foot.heelLift)
        const pivotOffset = 5 * rise + 16.3 * bend
        planted.y += 16.3 * rise - 5 * bend
        planted.x -= Math.sin(foot.heading - yaw) * pivotOffset
        planted.z -= Math.cos(foot.heading - yaw) * pivotOffset
        if (extent > 24) {
          const fraction = 24 / extent
          planted.x = lerp(shift + foot.hip.x, planted.x, fraction)
          planted.z = lerp(hipBack + foot.hip.z, planted.z, fraction)
          planted.y += 6 * release * (1 - roll)
          foot.pitch -= 0.37 * release * (1 - roll)
        }
        foot.offset.sub(foot.ankle)
        foot.twist = clamp(twist, -0.82, 0.82)
      } else {
        foot.offset.multiplyScalar(air ? 0 : Math.exp(-delta * 32))
        // Unwind gradually once the toes are clear of the cushion.
        foot.twist = damp(foot.twist, 0, 8 + 23 * smooth(swing / 0.32))
        foot.heelLift = air ? 0 : damp(foot.heelLift, 0, 32)
      }
      foot.pitch -= foot.heelLift
      foot.turnout += foot.twist
      foot.ankle.add(foot.offset)
      foot.planted = support
      const dx = foot.ankle.x - shift - foot.hip.x
      const dz = foot.ankle.z - hipBack - foot.hip.z
      hipY = Math.min(
        hipY,
        foot.ankle.y - foot.hip.y + Math.sqrt(Math.max(0, (legLength - 0.05) ** 2 - dx * dx - dz * dz)),
      )
    }
    pelvis.position.set(shift, hipY, hipBack)
    for (let j = 0; j < 2; j++) {
      const { ankle, pitch, turnout, hip } = feet[j]
      const leg = legs[j]
      const dx = ankle.x - shift - hip.x,
        down = hipY + hip.y - ankle.y,
        z = ankle.z - hipBack - hip.z
      const vertical = Math.hypot(dx, down)
      const bend = Math.acos(clamp(Math.hypot(vertical, z) / legLength))
      leg.rotation.set(Math.atan2(-z, vertical) + bend, 0, Math.atan2(dx, down), 'ZXY')
      hem[j].rotation.x = damp(hem[j].rotation.x, 0.51 * smooth((leg.rotation.x - 0.36) / 1.12), 31)
      knees[j].rotation.x = -2 * bend
      localRotation.copy(leg.quaternion).multiply(knees[j].quaternion)
      leg.quaternion.premultiply(shoeRotation.copy(pelvis.quaternion).invert())
      shoeRotation.setFromEuler(shoeAngles.set(pitch, turnout, 0, 'YXZ'))
      boots[j].quaternion.copy(localRotation.invert()).multiply(shoeRotation)
    }

    // Look first, flinch when the paw starts across, then look back once
    // the landing is secure. The second miss removes the threat.
    const pawTime = g.untilPaw
    const alert = train && (!g.assisted || g.rescue > 0)
    const glance = alert ? smooth((2.74 - pawTime) * 2.6) * smooth((pawTime - 0.47) * 2.2) : 0
    const startle = alert ? Math.exp(-(((pawTime - 1.14) / 0.13) ** 2)) : 0
    const lookBack = alert ? smooth((-pawTime - 0.38) * 3) * smooth((pawTime + 1.73) * 2.1) : 0
    const recover = catchLift + recoil * 0.43
    const edge = slide ? smooth((Math.abs(g.lateral) - 0.069) / 0.048) : 0
    const climbing = g.mode === 'climb'
    const next = g.next
    const aim = (climbing || g.mode === 'river' || (g.mode === 'sofa' && (air || moving))) && next
    const distance = aim ? Math.hypot(next.x - g.position.x, next.z - g.position.z) : 0
    // Break eye contact with a disappearing foothold before passing over it.
    const spot = aim
      ? clamp(wrapAngle(-heading(g.position, next) - yaw), -0.85, 0.85) * smooth(distance / 0.1)
      : 0
    const elevation = aim ? Math.atan2(next.y - g.position.y - 0.065, distance + 0.08) : 0
    lookAhead = damp(lookAhead, clamp(elevation, -0.82, 0.48), 15)
    headLag = damp(headLag, pivot, 8)
    const unclip = smooth(end / 0.24) * (1 - smooth((end - 0.66) / 0.24))
    const liftStar = smooth((end - 0.52) * 2.9) * (1 - smooth((end - 1.53) / 1.33))
    const admire = smooth((end - 0.47) * 2.1)
    const idleLook = resting * (1 - brace) * (1 - admire) * (1 - approach)
    const glanceUp = smooth((idleBeat - 0.32) / 0.22) * smooth((1.93 - idleBeat) / 0.46)
    const listen = smooth((idleBeat - 5.54) / 0.43) * smooth((7.84 - idleBeat) / 0.76)
    const scan = idleLook * (1 - curiosity) * (0.1 * Math.sin(g.time * 1.09) - 0.48 * glanceUp + 0.6 * listen)
    const breatheIn = idleLook * (0.5 + 0.5 * breathing)
    const arch = 0.24 * startle + 0.32 * catchLift + 0.15 * liftStar - 0.13 * mistake
    spine.rotation.set(
      -lean -
        0.19 * tuck -
        0.18 * compression -
        0.19 * settling -
        0.052 * pull -
        0.72 * slope -
        0.23 * crouch +
        arch -
        0.29 * preparation +
        0.09 * push,
      -0.19 * railTurn - 0.13 * railReach - 0.32 * crouch + 0.3 * pivot - 0.24 * curiosity,
      (0.057 - 0.14 * atEase) * weight + 0.38 * bank - 0.67 * roll + 0.062 * balance + 0.16 * pivot - hipRoll,
    )
    torso.position.y = 0.83 * breatheIn + 0.31 * push - 1.26 * settling
    collar.rotation.x = -0.15 + 0.09 * settling + 0.045 * breathing
    collar.rotation.z = -0.11 + 0.045 * strideLag - 0.07 * headLag
    torso.rotation.set(
      -0.11 * recoil + 0.024 * breathing + 0.09 * reachDown + 0.058 * stop,
      0.24 * strideLag -
        hipTurn -
        0.31 * glance +
        0.76 * lookBack -
        0.46 * curiosity -
        0.15 * pull +
        0.25 * lead * tuck +
        0.18 * spot,
      -0.048 * strideLag + 0.13 * bank + 0.19 * startle - 0.06 * recover + 0.097 * idleLook * listen,
    )
    const glanceTarget =
      0.54 * railTurn - 0.51 * railReach + scan +
      0.74 * watch +
      0.24 * mistake * Math.sin(g.signal.clock * 0.29) -
      1.17 * checkBehind +
      0.48 * turn +
      0.72 * spot +
      0.73 * glanceLever -
      0.64 * unclip +
      0.27 * crouch +
      0.33 * bank -
      0.74 * glance +
      1.17 * lookBack -
      0.48 * catchLift -
      0.19 * strideLag
    // During a run the eyes can pick up the next cushion immediately.
    // Track the head in world space so the hip turn and opposite arm
    // swing don't add a second rotation on top of that glance.
    const chestYaw = yaw + hipTurn + spine.rotation.y + torso.rotation.y
    if (moving && !g.pulling) {
      const intent = -g.facing
      const foothold = wrapAngle(yaw + spot - intent)
      const error = wrapAngle(intent + 0.38 * foothold - gazeHeading)
      gazeHeading += clamp(damp(0, error, 17), -6.6 * delta, 6.6 * delta)
      glanceYaw = clamp(wrapAngle(gazeHeading - chestYaw), -1.07, 1.07)
    } else {
      glanceYaw = damp(glanceYaw, clamp(glanceTarget, -1.07, 1.07), 14)
    }
    if (g.intro > 0) glanceYaw = (-0.62 + 0.08 * Math.sin(3.8 * g.time)) * greeting
    gazeHeading = chestYaw + glanceYaw
    pitch = damp(
      pitch,
      0.84 * lean - 0.23 * scoop +
        0.23 * glanceUp * idleLook +
        0.14 * preparation +
        0.29 * Number(signal) -
        0.54 * mistake +
        0.24 * g.vy -
        0.2 * crouch +
        0.023 * breathing +
        0.61 * admire -
        0.33 * unclip +
        0.18 * glance -
        0.38 * brace +
        0.25 * startle -
        0.076 * compression +
        0.26 * Number(climbing) * (1 - reachDown) -
        0.12 * reachDown -
        0.09 * recover,
      13,
    )
    const tilt =
      0.031 * breathing -
      0.29 * bank -
      0.15 * pivot +
      0.18 * lookBack -
      0.17 * startle +
      0.19 * curiosity -
      0.18 * listen * idleLook +
      0.11 * glanceUp * idleLook -
      0.041 * weight +
      0.17 * atEase * weight -
      0.38 * greeting
    neck.rotation.set(0.44 * pitch, 0.51 * glanceYaw, 0.35 * tilt, 'YXZ')
    skull.rotation.set(0.56 * pitch, 0.49 * glanceYaw, 0.65 * tilt, 'YXZ')
    const blinkTime = (g.time + 0.13 * Math.sin(g.time * 0.83)) % 10.7
    const blink = Math.max(
      ...[1.91, 5.48, 5.77, 9.71].map((t) => Math.exp(-(((blinkTime - t) / 0.068) ** 2))),
      smooth((1.318 - g.intro) / 0.103) * smooth((g.intro - 1.108) / 0.11),
      0.85 * compression,
      0.94 * Math.exp(-(((pawTime - 1.24) / 0.055) ** 2)) * Number(alert),
    )
    const focus = clamp(
      0.49 * scoop + 0.61 * gait + 0.45 * crouch + 0.78 * brace + 0.69 * pull + 0.72 * reachDown + 0.72 * mistake,
    )
    const wonder = clamp(
      0.59 * glance + 0.94 * startle + 0.81 * catchLift + 0.92 * liftStar + 0.43 * lookBack,
    )
    emote(
      delta,
      lerp(
        glanceTarget - glanceYaw * 0.56 + (spot - headLag) * 0.39,
        -0.62 + 0.68 * smooth((g.time - 0.17) / 0.083),
        greeting,
      ),
      pitch + 0.63 * elevation + greeting * 0.28,
      blink,
      focus * (1 - wonder),
      wonder,
      Math.max(curiosity, 0.76 * greeting),
      Math.max(admire, greeting * (0.54 + 0.44 * smooth(g.time * 3)), 0.41 * curiosity),
      headLag + 0.28 * follow + 0.5 * bank,
      0.68 * bellPitch - 0.72 * settling + 0.21 * strideLag,
    )
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1
      const drive = -side * (0.74 * armSwing + 0.26 * stride) * (1 + side * 0.074)
      const counter = headLag * 0.43 + (settling - 0.51 * compression) * side
      const reaching = -side * lead
      const raise = liftStar * (1.91 + 0.18 * side)
      const relax = idleLook * (side === 1 ? glanceUp + 0.47 * curiosity : listen)
      const shoulder = 0.79 * Math.sin(g.time * 1.93 + side * 1.31) * idleLook
      const reach = side === 1 ? pull : 0
      const guard = side === 1 ? 0.65 * startle + 0.55 * brace : -0.32 * startle
      arms[j].position.y =
        22 + 0.93 * drive + 2.7 * startle + 2.2 * liftStar + 1.7 * catchLift + shoulder + 1.35 * relax
      arms[j].position.z = -1.2 + 1.8 * drive - 2 * reach - 2.1 * liftStar + 1.45 * preparation
      arms[j].rotation.set(
        -0.34 +
          0.32 * counter -
          0.58 * skip -
          0.17 * idleLook * (1 - relax) -
          0.12 * side -
          0.16 * relax -
          0.69 * preparation -
          0.31 * gait -
          1.08 * drive +
          0.63 * push +
          0.23 * tuck -
          (0.29 - 0.14 * reaching) * unwind -
          reaching * (0.73 * tuck + 0.39 * push + 0.21 * reachDown) -
          side * 0.56 * crouch +
          guard +
          0.33 * side * balance + 0.21 * side * footLoad + 0.24 * railShock + 0.38 * side * railTurn + 0.33 * side * spreadArms +
          raise +
          1.64 * reach +
          0.31 * settling +
          0.16 * shoulder +
          0.56 * catchLift -
          0.43 * curiosity * side,
        -side * (0.12 + 0.27 * gait + 0.18 * relax - 0.25 * liftStar) + 0.17 * pivot,
        side *
          (0.235 + spreadArms * (1 + 0.25 * side) -
            0.088 * idleLook +
            0.058 * side +
            0.105 * gait +
            0.19 * relax +
            0.056 * breathing +
            0.23 * stop +
            airBlend * (0.27 + falling * 0.52 + 0.14 * side) +
            0.22 * unwind +
            0.82 * crouch +
            0.23 * edge +
            0.2 * brace +
            0.82 * catchLift +
            0.36 * recoil +
            0.29 * liftStar) +
          0.092 * balance +
          0.58 * bank +
          0.11 * pivot,
        'ZXY',
      )
      elbows[j].rotation.y = elbows[j].rotation.z = 0
      elbows[j].rotation.x =
        0.56 - 0.31 * spreadArms + 0.13 * side * railShock +
        0.22 * idleLook +
        0.73 * skip +
        0.26 * counter +
        0.11 * side +
        0.84 * relax +
        0.66 * gait -
        0.26 * drive +
        0.36 * side * follow -
        0.18 * preparation +
        tuck * (0.49 - 0.23 * reaching) -
        0.27 * unwind +
        0.18 * crouch +
        0.52 * startle +
        0.38 * brace +
        0.49 * catchLift -
        0.22 * liftStar +
        0.11 * shoulder
      // Open the palm to balance, then curl the fingers around the handle
      // from index to little finger. The thumb rotates in opposition.
      const hold = side === 1 ? Math.max(pull, unclip) : 0
      const spread = clamp(
        spreadArms + 0.84 * startle + 0.73 * reachDown + 0.64 * crouch + 0.83 * liftStar + 0.7 * catchLift,
      )
      const closeHand = j === catchHand ? scoop * smooth((0.04 - ahead) / 0.052) : 0
      const curl = 0.54 * closeHand + 0.16 * gait + 0.06 * drive + 0.1 * relax - 0.46 * spread
      digits[j][0].rotation.y = side * (0.34 * spread - 0.38 * hold + 0.08 * follow)
      for (let finger = 1; finger <= 4; finger++) {
        const knuckle = digits[j][finger]
        const grip = smooth((hold - finger * 0.082) / 0.65)
        knuckle.rotation.z = -side * (curl + grip * 0.51 + 0.027 * (finger - 2))
        knuckle.rotation.x = 0.054 * (2.5 - finger) * spread
      }
      hands[j].rotation.set(
        -0.095 * drive - 0.21 * side * follow - 0.26 * reachDown + 0.42 * pull - 0.34 * relax + 0.19 * gait,
        side * (0.19 * brace - 0.31 * resting - 0.54 * liftStar - 0.52 * gait + 0.34 * drive),
        side * (-0.12 + 0.27 * tuck - 0.32 * crouch + 0.18 * liftStar + 0.12 * follow - 0.23 * gait) -
          0.24 * bank,
      )
    }
    for (const { joint, pose, rate } of followThrough) {
      if (reset) pose.copy(joint.quaternion)
      pose.slerp(joint.quaternion, 1 - Math.exp(-rate * delta))
      joint.quaternion.copy(pose)
    }
    if (scoop > 0 && catchTarget) {
      const side = catchHand ? 1 : -1
      // Keep the target forward of the elbow until the grip fades. Passing
      // the shoulder would reverse the IK bend during the follow-through.
      const release = smooth((0.028 - ahead) / 0.095)
      const reach = 26 - 9 * release
      const palmX = side * (clamp(side * across, 9, 31) + 8 * release)
      const palm = root.localToWorld(v(palmX, 51 + 3 * scoop - 8 * release, -reach))
      reachFor(palm, torso, arms[catchHand], elbows[catchHand], hands[catchHand], scoop)
    }
    if (pull > 0) {
      const knob = v(
        lever.x - 0.013,
        lever.y + 0.026 + handleLength * Math.cos(g.handleAngle),
        lever.z + handleLength * Math.sin(g.handleAngle),
      )
      reachFor(knob, torso, arms[1], elbows[1], hands[1], pull)
    }
    scarfPitch = damp(
      scarfPitch,
      -0.09 * Math.sin(g.time * 5) -
        g.vy * 0.69 -
        0.34 * gait -
        0.52 * crouch +
        0.45 * resting - 0.69 * speed + 0.16 * railShock +
        0.18 * stop -
        0.32 * recoil,
      8,
    )
    scarf.rotation.set(
      scarfPitch,
      0.38 * railLean + 0.48 * bank + 0.11 * Math.sin(g.time * 6.4) + 0.19 * stride - 0.74 * pivot,
      0.39 * resting + 0.081 * Math.sin(g.time * 4 + 0.6) - 0.18 * catchLift,
    )
    // A damped pendulum keeps swinging for a few beats after impact.
    const restAngle = 0.24 * railShock - 0.27 * speed + 0.12 * Math.sin(g.time * 5) + g.vy * 0.68 + stride * 0.37 - 0.67 * settling
    const substeps = Math.max(1, Math.ceil(delta * 120))
    for (let i = 0; i < substeps; i++) {
      bellSpeed += (((restAngle - bellPitch) * 223 - 8 * bellSpeed) * delta) / substeps
      bellPitch += (bellSpeed * delta) / substeps
      const step = delta / substeps
      const lift = 1.1 * contact + 1.4 * push - 0.9 * compression
      packSpeed += ((lift - packRise) * 322 - 17 * packSpeed) * step
      packRise += packSpeed * step
    }
    straps.position.y = 3 + packRise
    straps.rotation.set(0.031 * packRise + 0.096 * carryThrough, -0.21 * headLag, -0.046 * follow + 0.06 * bank)
    capSwing = damp(capSwing, 0.22 * bellPitch + 0.18 * bank - 0.11 * stride + 0.16 * recoil, 10)
    capLag = damp(capLag, capSwing + 0.18 * bellPitch - 0.28 * pivot, 8)
    crown.rotation.set(-0.21 * capSwing, 0.27 * capSwing, -0.64 * capSwing)
    tip.rotation.set(-0.27 * capLag, 0.31 * capLag, -0.81 * capLag)
    looseEnd = damp(looseEnd, scarfPitch + 0.38 * Math.sin(g.time * 11) * gait + 0.46 * bank, 6)
    fold.rotation.set(0.31 * scarfPitch, -0.35 * pivot + 0.19 * scarfPitch, 0.18 * scarfPitch)
    fringe.rotation.set(
      0.68 * looseEnd,
      -0.42 * pivot + 0.24 * looseEnd,
      0.49 * looseEnd - 0.36 * scarfPitch + 0.16 * Math.sin(7 * g.time) * gait,
    )
    bell.rotation.set(
      bellPitch,
      0,
      0.24 * stride + 0.11 * breathing - 0.23 * airBlend - 0.42 * pivot - 0.28 * bank,
    )
    const liftStart = 0.7
    if (end <= liftStart) {
      mount.getWorldPosition(origin)
      mount.getWorldQuaternion(rotation)
      const travel = smooth((end - 0.24) / (liftStart - 0.24))
      if (travel > 0) {
        carry.getPoint(travel, handoff)
        torso.localToWorld(handoff)
        origin.lerp(handoff, smooth(travel * 5))
      }
    }
    if (unclip > 0) reachFor(origin, torso, arms[1], elbows[1], hands[1], unclip)
    const t = smooth((end - liftStart) / (1.4 - liftStart))
    topper.position.copy(origin).lerp(target, t)
    topper.position.y += 0.073 * Math.sin(Math.PI * t)
    topper.position.x += 0.026 * Math.sin(Math.PI * t)
    topper.quaternion.copy(rotation).slerp(new T.Quaternion(), t)
    topper.scale.setScalar(0.84 + t * 6.86)
    light.intensity = 0.00063 + t * 0.045
    light.distance = 0.067 + t * 0.21
  }
}
