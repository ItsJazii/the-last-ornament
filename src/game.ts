import { floeX, iceRoute, piers, Signal } from './crossing.ts'
export const dt = 1 / 60,
  speed = 0.48,
  strideLength = 0.176,
  jump = 0.823,
  boost = 1.114,
  gravity = 2.35
export const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x))
export function smooth(x: number) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
export const treeZ = -1.1
const corner = (0.7 * Math.PI) / 2,
  straight = 0.22 + corner
export const paw = straight + 1.25,
  stop = straight + 2.1,
  trainSpeed = 0.34
const half = straight + 2.56 + corner + 0.22
export const circumference = half * 2
export function track(d: number) {
  d = ((d % circumference) + circumference) % circumference
  const sign = d >= half ? -1 : 1
  d %= half
  let x, z, angle
  if (d < 0.22) {
    x = d
    z = 1.7
    angle = 0
  } else if (d < straight) {
    angle = (d - 0.22) / 0.7
    x = 0.22 + 0.7 * Math.sin(angle)
    z = 1 + 0.7 * Math.cos(angle)
  } else if (d < straight + 2.56) {
    x = 0.92
    z = 1 - (d - straight)
    angle = Math.PI / 2
  } else if (d < half - 0.22) {
    angle = Math.PI / 2 + (d - straight - 2.56) / 0.7
    x = 0.22 + 0.7 * Math.sin(angle)
    z = -1.56 + 0.7 * Math.cos(angle)
  } else {
    x = half - d
    z = -2.26
    angle = Math.PI
  }
  return { x: sign * x, z: sign * (z + 0.28) - 0.28, angle: angle + (sign < 0 ? Math.PI : 0) }
}
export type Point = { x: number; y: number; z: number }
export type Pad = Point & { kind: string; w: number; d: number; note: number }
function pad(kind: string, x: number, y: number, z: number, w: number, d = w, note = -1): Pad {
  return { kind, x, y, z, w, d, note }
}
export const climb = [
  pad('roof', 0.92, 0.14, treeZ, 0.16, 0.285),
  pad('gift', 0.689, 0.222, treeZ, 0.24),
  pad('gift', 0.59, 0.312, -0.86, 0.216),
  pad('drum', 0.453, 0.413, -0.652, 0.186, 0.186, 0),
]
let angle = 0.78
let radius = 0.637
for (let j = 1; j <= 8; j++) {
  const rest = j === 4
  const r = radius - 0.048
  angle += Math.acos((radius ** 2 + r ** 2 - 0.266 ** 2) / (2 * radius * r))
  radius = r
  const note = j - (j >= 4 ? 1 : 0)
  climb.push(
    pad(
      rest ? 'rest' : 'drum',
      radius * Math.cos(angle),
      0.413 + 0.18 * note,
      treeZ + radius * Math.sin(angle),
      rest ? 0.224 : 0.186,
      rest ? 0.224 : 0.186,
      rest ? -1 : note,
    ),
  )
}
export const summit = pad('summit', 0, 1.853, treeZ, 0.33)
climb.push(summit)
export const socket = { x: 0, y: summit.y + 0.155, z: treeZ - 0.078 }
export const sofa = [
  pad('seat', -1.91, 0.43, 2.59, 0.59, 0.56),
  pad('seat', -1.91, 0.43, 2.03, 0.59, 0.56),
  pad('seat', -1.91, 0.43, 1.47, 0.59, 0.56),
  pad('pillow', -1.91, 0.508, 1.321, 0.29, 0.234),
  pad('arm', -1.91, 0.62, 1.062, 0.63, 0.25),
]
export const station = pad('station', 0, 0.14, 2.012, 0.45, 0.4)
export const letter = { x: -1.825, y: 0.505, z: 2.47 }
export const lever = { x: 0.094, y: 0.14, z: 1.951 }
export const handleLength = 0.047
const gripStance = { x: lever.x - 0.043, y: station.y, z: lever.z + 0.006 }
export const ribbonWidth = 0.121
export function ribbon(t: number, offset = 0) {
  const angle = Math.PI * 4 * t
  const x = -1.91 + 1.91 * t
  const z = 1.062 + 0.95 * smooth(t) + 0.088 * (1 - Math.cos(angle))
  const yaw = Math.PI / 2 + Math.atan((5.7 * t * (1 - t) + 0.352 * Math.PI * Math.sin(angle)) / 1.91)
  // The fabric rounds the sofa arm, falls to a box lid and trails over
  // two lower packages. Keep the same surface for boots, shadows and mesh.
  const first = smooth((t - 0.119) / 0.181)
  const second = smooth((t - 0.393) / 0.135)
  const last = smooth((t - 0.57) / 0.31)
  const weight = Math.sin(Math.PI * t)
  const bank = -0.131 * Math.cos(angle) * weight
  const edge = offset / ribbonWidth
  const gathers = 0.0038 * Math.sin(edge * 10 + angle * 0.6) + 0.0018 * Math.sin(edge * 27 + angle)
  const curl = 0.009 * edge ** 4 + 0.0023 * Math.sin(edge * 7 - angle)
  const y = 0.62 - 0.306 * first - 0.087 * second - 0.085 * last + bank * offset + weight * (gathers + curl)
  return { x: x + offset * Math.cos(yaw), z: z + offset * Math.sin(yaw), y, yaw, bank }
}
export const trainSparks = [
  { distance: 0.49, lane: -0.039 },
  { distance: 1.04, lane: 0.039 },
  { distance: 1.65, lane: -0.039 },
]
export const sparks = [0.18, 0.39, 0.61, 0.83].map((t, i) => ({ t, offset: i % 2 ? 0.042 : -0.042 }))
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const contains = (p: Point, s: Pad) =>
  s.kind === 'drum'
    ? dist(p, s) < s.w / 2 - 0.004
    : Math.abs(p.x - s.x) <= s.w / 2 + 0.006 && Math.abs(p.z - s.z) <= s.d / 2 + 0.006
export const heading = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z)
// Keep the forward axis on the tree's spiral. Alternate drums hang farther out
// on their branches, so the player must steer across the spiral during a bounce.
const climbYaw = climb.slice(0, -1).map((p, i) => heading(p, climb[i + 1]))
for (const p of climb) {
  if (p.note >= 0 && p.note % 2) {
    const a = Math.atan2(p.z - treeZ, p.x)
    p.x += 0.115 * Math.cos(a)
    p.z += 0.115 * Math.sin(a)
  }
}
export type Input = { forward: number; right: number; jump: boolean; use: boolean; chime?: number }
export const idle = { forward: 0, right: 0, jump: false, use: false }

export class Game {
  mode = 'sofa'
  ice = iceRoute()
  riverTime = 0
  signals = 0
  signal = new Signal()
  get outside() {
    return this.mode === 'river' || this.mode === 'signal'
  }
  get atBell() {
    return this.mode === 'river' && this.index === piers[this.signals] && this.grounded
  }
  time = 0
  paused = false
  position: Point = { x: 0, y: 0.14, z: 1.7 }
  facing = 0
  yaw = 0
  vy = 0
  grounded = true
  running = false
  distanceRun = 0
  velocityX = 0
  velocityZ = 0
  braking = false
  private steering = 0
  get pace() {
    return Math.hypot(this.velocityX, this.velocityZ) / speed
  }
  private stopStride() {
    this.velocityX = this.velocityZ = this.steering = 0
    this.running = this.braking = false
  }
  // Limit the change of the whole velocity vector. Reversals have to
  // shed momentum before the opposite leg can drive the body forward.
  private stride(x: number, z: number) {
    const dx = x - this.velocityX
    const dz = z - this.velocityZ
    this.braking = this.grounded && this.velocityX * dx + this.velocityZ * dz < -0.001
    const change = (this.grounded ? (this.braking ? 4.9 : 3.45) : 2.1) * dt
    const fraction = change / Math.max(change, Math.hypot(dx, dz))
    this.velocityX += dx * fraction
    this.velocityZ += dz * fraction
    this.running = this.grounded && this.pace > 0.001
    this.position.x += this.velocityX * dt
    this.position.z += this.velocityZ * dt
  }
  private steer(target: number) {
    this.steering += clamp(target - this.steering, -0.27, 0.27)
    return this.steering
  }
  travel = 0
  trainVelocity = 0
  lateral = 0
  expert = false
  story = false
  mail: 'waiting' | 'carrying' | 'delivered' = 'waiting'
  mailTime = 0
  get nearLetter() {
    return this.story && this.mode === 'sofa' && this.grounded &&
      this.mail === 'waiting' && dist(this.position, letter) < 0.21
  }
  lights = new Set<number>()
  coins = 0
  get roofSpeed() {
    return this.steering * 0.125
  }
  get assisted() {
    return !this.expert && this.misses >= 2
  }
  misses = 0
  rescue = 0
  strip = 0
  index = 0
  notes = 0
  buffer = 0
  grace = 0
  bounce = 0
  squash = 0
  get pillowPhase() {
    return clamp((0.14 - this.squash) / 0.1)
  }
  get compression() {
    return Math.sin(Math.PI * (this.pad.kind === 'pillow' ? this.pillowPhase : this.squash / 0.14))
  }
  events: string[] = []
  get untilPaw() {
    return (paw - this.travel) / trainSpeed
  }
  landingHold = 0
  boarding = false
  leverOn = false
  pulledAt = -1
  pulling = false
  get handleAngle() {
    const turn = this.leverOn ? smooth((this.time - this.pulledAt) / 0.24) : 0
    return 0.42 - 0.86 * turn - 0.038 * Math.sin(Math.PI * turn)
  }
  retry = 0
  missedPad = -1
  get retryDirection() {
    if (this.mode !== 'climb' || this.missedPad !== this.index || this.pad.kind !== 'drum' || !this.next)
      return
    const dx = this.next.x - this.pad.x
    const dz = this.next.z - this.pad.z
    const side = dx * Math.cos(this.course) + dz * Math.sin(this.course)
    return Math.abs(side) < 0.01 ? 'Straight' : side < 0 ? 'A left' : 'D right'
  }
  viewYaw?: number
  slide = 0
  slideSpeed = 0
  edgeTime = 0
  slideReady = false
  slideCheckpoint = 0
  pickups = 0
  final = 0
  curtain = false
  intro = 1.65
  get openingLength() {
    return this.story ? 3.75 : 1.65
  }
  get route() {
    if (this.outside) return this.ice
    return this.mode === 'sofa' ? sofa : this.mode === 'station' ? [station] : climb
  }
  get pad() {
    return this.route[this.index]
  }
  get next(): Pad | undefined {
    if (this.mode === 'station') return this.leverOn ? pad('board', 0, 0.14, 1.7, 0.277, 0.16) : undefined
    return this.route[this.index + 1]
  }
  get course() {
    if (this.mode === 'climb') return climbYaw[this.index]
    return this.next ? heading(this.pad, this.next) : 0
  }
  get scoop() {
    const age = 0.72 - this.rescue
    return smooth((age - 0.045) / 0.36) * smooth(this.rescue / 0.24)
  }
  get reach() {
    const t = this.untilPaw
    return this.assisted ? 0 : smooth((1.78 - t) / 0.74) * smooth((t + 1) / 0.55)
  }
  constructor(stage = 1) {
    this.warp(stage)
  }
  warp(stage: number) {
    this.mail = 'waiting'
    this.intro = stage === 1 ? 1.65 : 0
    this.mode = ['sofa', 'slide', 'station', 'train', 'climb', 'summit'][stage - 1]
    this.index = stage === 6 ? climb.length - 1 : 0
    this.notes = stage === 6 ? 8 : 0
    this.travel = stage >= 5 ? stop : 0
    this.leverOn = stage >= 4
    this.signals = stage >= 4 ? piers.length : 0
    this.settle()
    if (stage === 4) this.ride()
    if (stage === 2) this.glide(idle)
  }
  ride() {
    const p = track(this.travel)
    this.position.x = p.x + Math.sin(p.angle) * this.lateral
    this.position.z = p.z + Math.cos(p.angle) * this.lateral
    this.facing = this.yaw = Math.PI / 2 - p.angle
  }
  settle() {
    this.boarding = false
    this.position = { x: this.pad.x, y: this.pad.y, z: this.pad.z }
    this.stopStride()
    this.grounded = true
    this.vy = this.grace = this.buffer = this.bounce = 0
    this.facing = this.yaw = this.course
  }
  leap(v: number) {
    if (this.pad.kind === 'seat') this.running = this.braking = false
    else this.stopStride()
    this.vy = v
    this.buffer = this.grace = 0
    this.grounded = false
    this.events.push('bell')
  }
  vertical() {
    this.position.y += this.vy * dt - (gravity * dt * dt) / 2
    this.vy -= gravity * dt
  }
  step(input: Input) {
    if (this.paused) return
    this.landingHold = Math.max(0, this.landingHold - dt)
    this.retry = Math.max(0, this.retry - dt)
    this.time += dt
    this.squash = Math.max(0, this.squash - dt)
    this.buffer = input.jump ? 0.15 : Math.max(0, this.buffer - dt)
    this.grace = this.grounded ? 0.12 : Math.max(0, this.grace - dt)
    if (this.intro > 0) {
      this.intro = input.jump || input.forward || input.right || input.use ? 0 : this.intro - dt
      if (this.intro > 0) return
    }
    if (this.final > 0) {
      const prev = this.final
      this.final += dt

      if (prev < 1.4 && this.final >= 1.4) this.events.push('socket')
      if (prev < 1.65 && this.final >= 1.65) this.events.push('wave')
      if (prev < 4.15 && this.final >= 4.15) this.events.push('midnight')
      if (prev < 8 && this.final >= 8) this.curtain = true
      return
    }
    if (this.outside) {
      this.cross(input)
      return
    }
    if (input.use && this.nearLetter) {
      this.mail = 'carrying'
      this.mailTime = this.time
      this.events.push('bell')
    }
    if (
      this.mode === 'station' &&
      input.use &&
      this.grounded &&
      dist(lever, this.position) < 0.14 &&
      !this.leverOn &&
      !this.pulling
    ) {
      if (this.signals < piers.length) {
        this.mode = 'river'
        this.index = 0
        this.settle()
        this.yaw = this.facing = 0
        this.retry = 0.24
        this.events.push('bell')
        return
      }
      this.pulling = true
      this.pulledAt = this.time + dist(this.position, gripStance) / speed + 0.14
    }
    if (this.mode === 'summit' && this.grounded && input.use && dist(socket, this.position) <= 0.16) {
      this.final = dt
      this.stopStride()
      return
    }
    if (this.mode === 'train') this.train(input)
    else if (this.mode === 'slide') this.glide(input)
    else {
      const { x, z } = this.position
      this.walk(input)
      if (this.running && this.grounded) {
        const previousStep = Math.floor((2 * this.distanceRun) / strideLength)
        this.distanceRun += Math.hypot(this.position.x - x, this.position.z - z)
        if (Math.floor((2 * this.distanceRun) / strideLength) !== previousStep) this.events.push('step')
      }
    }
  }
  cross(input: Input) {
    const previousX = this.pad.x
    this.riverTime += dt
    this.ice.forEach((floe, i) => (floe.x = floeX(i, this.riverTime)))
    if (this.mode === 'signal') {
      if (this.signal.step(input.chime, input.use, this.events)) {
        this.signals++
        this.events.push('signal')
        this.mode = 'river'
        this.buffer = 0
        this.landingHold = 0.35
      }
      return
    }
    if (this.atBell) {
      if (input.use) {
        this.mode = 'signal'
        this.signal.begin(this.signals, this.pickups, this.expert)
      }
      return
    }
    if (this.signals === piers.length) {
      if (input.use) {
        this.mode = 'station'
        this.index = 0
        this.settle()
        this.retry = 0.24
        this.events.push('bell')
      }
      return
    }
    const p = this.position
    if (this.grounded) {
      p.x += this.pad.x - previousX
      if (!this.buffer || input.forward <= 0 || this.landingHold) return
      this.leap(jump)
    }
    // Land in the middle of the next floe instead of carrying a tick of
    // overshoot into each successive leap.
    p.z = this.story ? Math.max(this.next!.z, p.z - speed * dt) : p.z - speed * dt
    p.x += this.steer(input.right) * 0.365 * dt
    if (this.story && !input.right) {
      const remaining = Math.max(0, (p.z - this.next!.z) / speed)
      const centre = floeX(this.index + 1, this.riverTime + remaining)
      p.x += clamp(centre - p.x, -0.24 * dt, 0.24 * dt)
    }
    this.facing = this.steering * 0.42
    this.vertical()
    const next = this.next!
    if (this.vy < 0 && p.y <= next.y && p.y > next.y - 0.014 && contains(p, next)) {
      this.index++
      this.landed(next)
      this.yaw = this.facing = 0
      return
    }
    if (p.y < -0.02) {
      this.events.push('slip')
      if (!this.story) this.index = piers[this.signals - 1] ?? 0
      this.settle()
      this.facing = this.yaw = 0
      this.retry = 0.24
    }
  }
  glide(input: Input) {
    if (this.slideReady && !input.right && !input.forward && !input.jump) return
    this.slideReady = false
    const before = this.slide
    const braking = 0.42 + 0.58 * smooth((1 - before) * 6)
    this.slide = Math.min(1, before + dt * (0.143 + 0.128 * Math.sin(before * Math.PI)) * braking)
    const turn = ribbon(this.slide).yaw - ribbon(before).yaw
    // A bend carries the rider toward the outside hem. Let the rider lean
    // back in briefly before slipping, even after reaching the edge.
    this.slideSpeed += (input.right * 0.33 - this.slideSpeed) * (1 - Math.exp(-dt * 11))
    this.lateral = clamp(this.lateral + this.slideSpeed * dt - 0.174 * turn, -ribbonWidth, ribbonWidth)
    if (this.story && !input.right && Math.abs(this.lateral) > 0.064) {
      this.lateral -= Math.sign(this.lateral) * 0.28 * dt
    }
    this.edgeTime = Math.abs(this.lateral) > 0.109 ? this.edgeTime + dt : 0
    if (this.edgeTime > (this.expert ? 0.12 : 0.245)) {
      this.events.push('slip')
      this.slide = this.slideCheckpoint
      this.slideSpeed = this.lateral = this.edgeTime = 0
      this.slideReady = true
      this.retry = 0.24
    }
    if (this.slide >= 0.5 && Math.abs(this.lateral) < 0.084) this.slideCheckpoint = 0.5
    const q = ribbon(this.slide, this.lateral)
    this.position = { x: q.x, y: q.y, z: q.z }
    this.yaw = q.yaw
    this.facing = q.yaw + 0.72 * this.slideSpeed
    if (this.slideReady) return
    sparks.forEach(({ t, offset }, i) => {
      if (before < t && this.slide >= t && Math.abs(this.lateral - offset) < 0.042) {
        this.events.push('spark' + i)
        this.pickups |= 1 << i
      }
    })
    if (this.slide === 1) {
      this.mode = 'station'
      if (this.mail === 'carrying') {
        this.mail = 'delivered'
        this.mailTime = this.time
        this.events.push('signal')
      }
      this.squash = 0.14
      this.position.y = station.y
      this.lateral = this.edgeTime = this.slideSpeed = 0
      this.facing = this.yaw = 0
      this.buffer = 0
      this.events.push('land')
    }
  }
  train(input: Input) {
    if (this.rescue > 0) {
      this.rescue -= dt
      if (this.rescue <= 0) {
        this.travel = paw - 3.34 * trainSpeed
        this.rescue = 0
        this.squash = 0.14
        this.retry = 0.24
        this.strip = 0
        this.lateral = this.vy = this.buffer = 0
        this.grounded = true
        this.position.y = 0.14
        this.ride()
      }
      return
    }
    // A springier tin roof gives the earliest prompted jump clearance at the far edge.
    if (this.buffer && this.grounded) this.leap(0.886)
    const last = this.untilPaw
    this.steer(input.right)
    this.lateral = clamp(this.lateral + this.roofSpeed * dt, -0.051, 0.051)
    // Ease away from the station and brake over the last coach length.
    // Reach cruise well before the jump cue, including the retry.
    const limit = Math.sqrt(2 * 0.77 * (stop - this.travel))
    this.trainVelocity = Math.min(trainSpeed, this.trainVelocity + dt * 0.98, limit)
    this.travel = Math.min(stop, this.travel + dt * this.trainVelocity)
    this.ride()
    if (!this.grounded) {
      this.vertical()
      if (this.position.y <= 0.14) {
        this.position.y = 0.14
        this.grounded = true
        this.vy = 0
        this.squash = 0.14
        this.events.push('tin')
      }
    }
    for (const [i, spark] of trainSparks.entries()) {
      if (this.coins & (1 << i)) continue
      if (Math.abs(this.travel - spark.distance) < 0.022 && this.position.y < 0.22 &&
          Math.abs(this.lateral - spark.lane) < (this.expert ? 0.017 : 0.028)) {
        this.coins |= 1 << i
        this.events.push('spark' + (i + 3))
      }
    }
    const t = this.untilPaw
    if (last > 1.78 && t <= 1.78 && !this.assisted) this.events.push('paw')
    this.strip = !this.assisted ? smooth((0.508 - t) * 18) * smooth((t - 0.204) * 27) : 0
    if (!this.assisted && Math.abs(t + 0.017) < 0.143 && this.position.y < 0.19) {
      this.events.push('catch')
      this.misses++
      this.rescue = 0.72
      this.strip = 0
    }
    if (this.travel === stop && this.grounded) {
      this.trainVelocity = 0
      this.mode = 'climb'
      this.landingHold = 0.35
      this.yaw = this.facing = heading(climb[0], climb[1])
    }
  }
  // Step into reach and allow the hand to close before rotating the knob.
  // Queue an early boarding input during the short pull animation.
  pullLever(input: Input) {
    this.stopStride()
    const remaining = dist(this.position, gripStance)
    this.running = remaining > 0.0001
    if (this.running) {
      this.facing = heading(this.position, gripStance)
      const step = Math.min(speed * dt, remaining)
      this.position.x += step * Math.sin(this.facing)
      this.position.z -= step * Math.cos(this.facing)
    } else this.facing = 0
    if (this.time >= this.pulledAt && !this.leverOn) {
      this.leverOn = true
      this.events.push('lever')
    }
    if (input.forward < 0 || input.right) this.boarding = false
    if (this.boarding || (this.buffer && input.forward > 0)) {
      this.buffer = 0.15
      this.boarding = true
    }
    this.pulling = this.time < this.pulledAt + 0.29
  }
  walk(input: Input) {
    if (this.pulling) {
      this.pullLever(input)
      return
    }
    const p = this.position,
      s = this.pad,
      next = this.next
    if (this.bounce > 0) {
      this.bounce = Math.max(0, this.bounce - dt)
      if (this.bounce <= 0 && (!this.story || s.kind !== 'drum' || input.forward > 0)) this.leap(boost)
      return
    }
    if (s.kind === 'arm' && this.grounded) {
      this.mode = 'slide'
      this.running = false
      this.index = 0
      this.lateral = clamp(p.z - s.z, -0.04, 0.04)
      this.glide(idle)
      return
    }
    if (this.buffer && this.grace) {
      const spring = s.kind === 'drum' || s.kind === 'rest'
      this.leap(spring ? boost : jump)
    }
    const length = Math.hypot(input.forward, input.right)
    this.running = length > 0 && this.grounded
    // Retain forward momentum on a boarding jump unless the player steers away.
    if (next?.kind === 'board' && !this.grounded && length) {
      this.boarding = input.forward > 0 && !input.right
    }
    const auto = (s.kind === 'pillow' || this.boarding) && !this.grounded
    if (this.mode === 'climb') {
      if (this.grounded && this.landingHold) this.running = false
      else this.steerClimb(input)
    } else if (length || auto) {
      const guided = input.forward > 0 && !input.right
      const direction = guided ? this.yaw : (this.viewYaw ?? this.yaw)
      const a = direction + Math.atan2(input.right, input.forward)
      let step = speed * dt
      this.facing = a
      if (guided && this.grounded && this.mode === 'station' && !this.leverOn && dist(p, lever) > 0.098) {
        this.facing = heading(p, lever)
      } else if (next && (auto || (s.kind === 'station' && guided && !this.grounded))) {
        // Spread the guided travel over the full arc so the elf reaches
        // the landing point at touchdown, even on the high pillow bounce.
        const range = dist(p, next)
        const fallSpeed = Math.sqrt(Math.max(0, this.vy ** 2 + 2 * gravity * (p.y - next.y)))
        const timeLeft = Math.max(dt, (this.vy + fallSpeed) / gravity)
        step = Math.min(step, range * dt / timeLeft)
        this.facing = heading(p, next)
      } else if (this.grounded && guided && s.kind === 'station') {
        const margin = 0.048
        if (
          dist(p, s) > margin &&
          dist(p, s) < dist({ x: p.x + step * Math.sin(a), y: p.y, z: p.z - step * Math.cos(a) }, s)
        )
          step = 0
        if (!step) this.running = false
      }
      if (this.grounded || s.kind === 'seat') {
        if (step) this.stride(speed * Math.sin(this.facing), -speed * Math.cos(this.facing))
        else this.stopStride()
      } else {
        p.x += step * Math.sin(this.facing)
        p.z -= step * Math.cos(this.facing)
      }
    } else if (this.grounded) this.stride(0, 0)
    else if (s.kind === 'seat') this.stride(this.velocityX, this.velocityZ)
    // Leave room for both boots in front of the raised brass socket.
    if (s.kind === 'summit' && this.grounded && Math.abs(p.x - socket.x) < 0.062 && p.z < socket.z + 0.071) {
      p.z = socket.z + 0.071
      if (!input.right) this.stopStride()
    }
    // The far cushion lip blocks walking through the raised spring pillow.
    if (s.kind === 'seat' && this.grounded && next?.kind === 'pillow' && p.z < 1.55) {
      p.z = 1.55
      this.stopStride()
    }
    if (this.grounded && next?.kind === 'seat' && contains(p, next) && p.z < s.z - s.d * 0.5) this.index++
    if (this.grounded && !contains(p, this.pad)) this.grounded = false
    if (this.grounded) return
    const lastY = p.y
    this.vertical()
    if (this.vy <= 0) {
      if (next && contains(p, next) && lastY >= next.y && p.y <= next.y) {
        this.index++
        this.landed(next)
      } else if (lastY >= s.y && p.y <= s.y && contains(p, s)) this.landed(s)
    }
    if (p.y < s.y - 0.15) {
      this.events.push('fall')
      this.retry = 0.18
      if (this.mode === 'climb') {
        if (this.expert) {
          this.index = this.index >= 7 ? 7 : 0
          this.notes = this.index === 7 ? 4 : 0
        }
        this.missedPad = this.index
      }
      this.settle()
      this.landingHold = 0.36
    }
  }
  steerClimb(input: Input) {
    const level = this.next?.kind === 'rest'
    let run = 0.392
    if (this.pad.kind === 'gift') run = 0.456
    if (level || this.pad.kind === 'rest') run = 0.34
    const forward = input.forward * (this.grounded ? 0.26 : run)
    const side = this.grounded ? input.right * 0.26 : this.steer(input.right) * (level ? 0.114 : 0.153)
    const x = Math.sin(this.yaw),
      z = -Math.cos(this.yaw)
    if (this.grounded) this.stride(forward * x - side * z, forward * z + side * x)
    else {
      this.position.x += (forward * x - side * z) * dt
      this.position.z += (forward * z + side * x) * dt
      // Follow the spiral when the player just holds W. They can still
      // steer off the line or release W on a drum to stop for a look.
      if (this.story && input.forward > 0 && !input.right && this.next) {
        const across = (this.next.z - this.position.z) * x - (this.next.x - this.position.x) * z
        const drift = clamp(across, -0.165 * dt, 0.165 * dt)
        this.position.x -= z * drift
        this.position.z += x * drift
      }
    }
    if (forward || side) this.facing = this.yaw + Math.atan2(side, forward)
  }
  landed(s: Pad) {
    this.stopStride()
    this.landingHold = 0.3
    this.boarding = false
    if (s.kind === 'board') {
      this.mode = 'train'
      this.index = 0
      this.events.push('whistle')
      this.lateral = clamp(this.position.x, -0.05, 0.05)
      this.ride()
    }
    if (s.kind === 'summit') {
      this.mode = 'summit'
      if (Math.abs(this.position.x - socket.x) < 0.062)
        this.position.z = Math.max(this.position.z, socket.z + 0.071)
      this.yaw = this.facing = 0
    }
    this.position.y = s.y
    this.vy = 0
    this.grounded = true
    this.squash = 0.14
    if (this.next && this.mode !== 'train') this.yaw = this.course
    if (s.kind === 'pillow') {
      this.events.push('spring')
      this.bounce = 0.09
    } else if (s.kind === 'drum' && s.note === this.notes) {
      this.events.push('note' + this.notes++)
      this.bounce = this.story ? 0.32 : 0.144
    } else this.events.push(s.kind === 'board' ? 'tin' : 'land')
    if (this.story && (s.kind === 'ice' || s.kind === 'drum') &&
        !this.lights.has(this.index) && dist(this.position, s) < 0.062) {
      this.lights.add(this.index)
      if (s.kind === 'ice') this.events.push('spark' + this.index % 8)
    }
  }
}
