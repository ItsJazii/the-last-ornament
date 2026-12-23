import { Menus } from './menus'
import { loadProps } from './props'
import { demoInput } from '../tools/route-input.ts'
import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Game, dt, idle, smooth, dist, socket, lever, treeZ, ribbon } from './game'
import { winter } from './winter'
import { keyNames, piers } from './crossing'
import { railway } from './rail'
import { pip, star } from './pip'
import { sleepingCat } from './cat'
import { put, v, texture, brass, tin, wood, pane, red, group, glow, mat } from './geo'
import { room } from './room'
import { makeRoute } from './route'
import { fir } from './tree'
import { photographicLens } from './lens'
import { Sound } from './audio'
import { christmasPost } from './post'

const sound = new Sound()
let high = true
let rendererReady = false
const menus = new Menus(sound, launch, () => {
  sound.muted = !menus.campaign.sound
  if (high !== menus.campaign.high) {
    high = menus.campaign.high
    if (rendererReady) resize()
  }
})
menus.apply()
menus.home()
const status = document.querySelector('#status')!
// Begin fetching the models while the GPU context and environment are built.
T.DefaultLoadingManager.itemStart('scene')
T.DefaultLoadingManager.onError = () => {
  status.textContent = 'A game asset failed to load. Reopen the complete download.'
}
const props = loadProps()
const scene = new T.Scene()
const traveller = put(scene, new T.Group())
const characters = Promise.all([pip(traveller, props), sleepingCat(scene)])
window.onkeydown = (event) => {
  if (event.code === 'Escape' && !event.repeat) menus.escape?.()
}
const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
await yieldToBrowser()

const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance' })
renderer.domElement.hidden = true
document.body.append(renderer.domElement)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.14
scene.background = new T.Color(0x1a263c)
const camera = new T.PerspectiveCamera(51, 1, 0.006, 25)
function resize() {
  // Bound the multisample and depth passes on high-DPI displays.
  const scale = Math.sqrt((1920 * 1080) / (innerWidth * innerHeight))
  renderer.setPixelRatio(high ? Math.min(devicePixelRatio, 1.4, scale) : Math.min(0.7, scale * 0.7))
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
rendererReady = true
window.onresize = resize
resize()
// Three expands the lighting calculation once per lamp, on every
// material. All our point lights have finite range and only the sun casts
// shadows, so skip out-of-range fragments in a single compact loop.
T.ShaderChunk.lights_fragment_begin = T.ShaderChunk.lights_fragment_begin.replace(
  /#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_POINT_LIGHTS;[\s\S]*?#pragma unroll_loop_end/,
  `for (int i = 0; i < NUM_POINT_LIGHTS; ++i) {
    pointLight = pointLights[i];
    vec3 delta = pointLight.position - geometryPosition;
    if (pointLight.distance > 0.0 && dot(delta, delta) >= pointLight.distance * pointLight.distance) continue;
    getPointLightInfo(pointLight, geometryPosition, directLight);
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }`,
)
const pmrem = new T.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.295
const sun = put(scene, new T.DirectionalLight(0xffe1b9, 1.56))
sun.castShadow = true
sun.shadow.mapSize.set(1536, 1536)
Object.assign(sun.shadow.camera, { left: -0.78, right: 0.78, top: 0.78, bottom: -0.78, near: 0.1, far: 6 })
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias = 0.0011
sun.shadow.bias = -0.00009
scene.add(sun.target)
put(scene, new T.DirectionalLight(0xc0d5ff, 0.84), -1, 1, -3)
wood.map = texture('oak')
wood.color.set(0xe3b08f)
tin.map = texture('oxblood')
red.map = tin.map
red.color.set(0xfac8c2)
brass.map = texture('patina')
brass.color.set(0xfff2da)
tin.normalMap = red.normalMap = texture('oxblood-n')
tin.normalMap.colorSpace = T.NoColorSpace
tin.normalScale.setScalar(0.46)
red.normalScale.setScalar(0.36)
brass.bumpMap = brass.map
brass.bumpScale = 0.00022
tin.color.set(0xffffff)

const scuffs = texture('polish')
scuffs.colorSpace = T.NoColorSpace
tin.roughnessMap = brass.roughnessMap = red.roughnessMap = scuffs
brass.roughness = 0.665
tin.roughness = 0.84
red.roughness = 0.83
const hint = document.querySelector('#hint')!
await props
await yieldToBrowser()
status.textContent = 'Preparing the lights…'
const updateRoom = room(scene)
await yieldToBrowser()
const train = await railway(scene)
await yieldToBrowser()
const [actor, cat] = await characters
await yieldToBrowser()
const route = makeRoute(scene, camera)
const post = christmasPost(scene)
await yieldToBrowser()
const tree = fir(scene)
const lightGold = mat(0xffde9d)
lightGold.emissive.set(0xffb952).multiplyScalar(3)
const motes = Array.from({ length: 4 }, () => {
  const mote = group(scene)
  star(mote, 0.014, lightGold).castShadow = false
  glow(mote, 0, 0, 0, 0.11)
  return mote
})
function landingLights(world: T.Scene) {
  motes.forEach((mote, ahead) => {
    const index = g.index + ahead
    const pad = g.route[index]
    mote.visible = g.story && (g.mode === 'river' || g.mode === 'climb') &&
      (pad?.kind === 'ice' || pad?.kind === 'drum') && !g.lights.has(index) && ahead > 0
    if (!mote.visible) return
    if (mote.parent !== world) world.add(mote)
    mote.position.set(pad.x, pad.y + 0.045 + 0.005 * Math.sin(g.time * 2.7 + index), pad.z)
    mote.quaternion.copy(camera.quaternion)
    mote.rotateY(0.44 * Math.sin(g.time * 2 + index))
  })
}
// Capture the room once so the tin and brass reflect the real hearth and window.
const probeTarget = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType })
const probe = new T.CubeCamera(0.055, 9, probeTarget)
probe.position.set(0.92, 0.26, 0.38)
const expose = photographicLens(renderer, camera)
let g = new Game()
const panel = document.querySelector<HTMLElement>('#panel')!
const held = new Set<string>()
let chime: number | undefined
let jump = false,
  use = false,
  manual = false
let last = performance.now(),
  acc = 0
const times: number[] = []
const focus = v(),
  end = v().copy(socket)
const eyeGuide = v(), aimGuide = v(), lastPosition = v()
let lastDistance = 0
const openingEye = v(-1.782, 1.012, 3.24),
  openingTarget = v(-0.51, 1.031, -0.1)
function clearKeys() {
  held.clear()
  chime = undefined
  jump = use = false
}
function launch(game: Game) {
  g = game
  clearKeys()
  acc = 0
  lastPosition.copy(g.position)
  lastDistance = 0
  sound.reset(true)
  draw(0, true)
}
function reset(stage = 1) {
  menus.active = undefined
  launch(new Game(stage))
  menus.resume()
}
window.onkeydown = (e) => {
  if (e.repeat) return
  if (e.code === 'Escape') {
    clearKeys()
    menus.escape?.()
    return
  }
  if (menus.fireside) {
    menus.playKey(e.code)
    return
  }
  if (!menus.playing || menus.active?.yard) return
  void sound.unlock()
  if (import.meta.env.DEV && /^Digit[1-6]$/.test(e.code)) {
    reset(Number(e.code.slice(-1)))
    return
  }
  if (g.mode === 'signal' && e.code.startsWith('Key')) {
    const key = keyNames.indexOf(e.code.slice(3))
    if (key >= 0) chime = key
  }
  held.add(e.code)
  if (e.code === 'Space') {
    e.preventDefault()
    jump = true
  }
  if (e.code === 'KeyE') use = true
}
window.onkeyup = (e) => held.delete(e.code)
window.onblur = () => {
  clearKeys()
  if (!manual && menus.playing) menus.pause()
}

function instruction() {
  if (g.intro > 0 || g.paused || g.final) return ''
  if (g.nearLetter) return 'W A S D   ·   Move     E   ·   Take Pip’s letter'
  if (g.mode === 'signal') {
    const signal = g.signal
    if (signal.error) return 'Listen again'
    if (!signal.listening) return 'Remember the lanterns   ·   ' + (keyNames[signal.lit] ?? '…')
    if (g.story) return 'Play along   ·   ' + signal.sequence.map((note, i) =>
      i < signal.cursor ? '✓' : keyNames[note]).join('   ') + '     ·     E to listen again'
    return (
      'Repeat with A W D   ·   ' + signal.cursor + ' / ' + signal.sequence.length + '   ·   E to hear again'
    )
  }
  if (g.mode === 'river') {
    if (g.atBell) return 'E   ·   Listen to signal ' + (g.signals + 1)
    if (!g.next) return 'E   ·   Return to the station'
    if (!g.grounded) return g.story ? '' : 'A / D   ·   Steer in the air'
    return 'W + Space   ·   Jump to the next floe'
  }
  if (g.mode === 'sofa') {
    if (g.index === 0 && !g.running) return 'W A S D   ·   Move'
    if (g.index === 2 && g.position.z <= 1.71 && g.grounded) return 'W  +  Space   ·   Jump'
  }
  if (g.mode === 'slide') {
    if (g.slideReady) return 'W   ·   Slide again'
    if (Math.abs(g.lateral) > 0.084) return g.lateral < 0 ? 'D   ·   Lean right' : 'A   ·   Lean left'
    if (g.slide < 0.46) return 'A  /  D   ·   Balance'
  }
  if (g.mode === 'station') {
    if (g.pulling) return ''
    if (g.signals < piers.length && g.grounded && dist(g.position, lever) < 0.14)
      return 'E   ·   Open the route to Frostlight Creek'
    if (g.leverOn) return g.grounded ? 'W  +  Space   ·   Board' : 'Hold W   ·   Board'
    if (g.grounded) return dist(g.position, lever) < 0.14 ? 'E   ·   Pull lever' : 'Approach the lever'
  }
  if (g.mode === 'train' && g.strip > 0.01 && g.grounded && !g.rescue) return 'Space'
  if (g.mode === 'train' && g.travel < 1.65 && !g.rescue) return 'A / D   ·   Step toward the sparks'
  if (g.mode === 'climb') {
    if (g.story && g.pad.kind === 'drum') return g.grounded && !g.bounce
      ? 'W + Space   ·   Play the next drum' : 'Hold W to bounce   ·   Release to rest'
    if (g.retryDirection) {
      const action = g.grounded ? 'W  +  Space' : 'Hold W'
      return action + '   ·   ' + g.retryDirection
    }
    if (g.grounded && !g.bounce) {
      if (g.index === 7) return 'W  +  Space   ·   Spring up'
      if (g.pad.kind === 'drum') return 'W  +  Space   ·   Steer with A / D'
      return 'W  +  Space'
    }
    if (g.pad.kind === 'drum' && g.index < 11) return 'Hold W   ·   Steer with A / D'
  }
  if (g.mode === 'summit' && dist(socket, g.position) <= 0.16) return 'E   ·   Place star'
  return ''
}
function draw(delta: number, snap = false, present = true, fraction = 1) {
  const world = g.outside ? outdoors(g) : scene
  if (traveller.parent !== world || sun.parent !== world) {
    world.add(traveller, sun, sun.target)
    snap = true
  }
  // At refresh rates above 60 Hz, render the space between simulation
  // ticks. Sample the stride at the same instant so a planted boot holds.
  const p = v().copy(g.position)
  if (fraction < 1 && lastPosition.distanceToSquared(p) < 0.001) p.lerp(lastPosition, 1 - fraction)
  const coach = g.outside ? undefined : train(g)
  actor(g, delta, g.final, end, p, T.MathUtils.lerp(lastDistance, g.distanceRun, fraction), coach)
  if (!g.outside) {
    updateRoom(g.time, delta, g.final, g)
    route(g)
    post(g)
    tree(g)
    cat(g, g.final)
  }
  pane.emissiveIntensity = g.leverOn ? 2.6 : 0
  pane.color.set(g.leverOn ? 0xffac46 : 0x271d1b)
  const forward = v(Math.sin(g.yaw), 0, -Math.cos(g.yaw))
  const ride = g.mode === 'train'
  const onSlide = g.mode === 'slide'
  const climb = g.mode === 'climb'
  renderer.domElement.style.opacity = String(
    1 - 0.83 * Math.max(smooth((0.15 - g.rescue) / 0.15) * Number(g.rescue > 0), smooth(g.retry / 0.24)),
  )
  const floor = ride ? 0.14 : onSlide ? p.y : g.pad.y
  const eye = p.clone().addScaledVector(forward, ride ? -0.299 : -0.566)
  eye.y = floor + (ride ? 0.134 : climb ? 0.345 : 0.321) + Math.max(0, p.y - floor) * 0.38
  const target = p.clone().addScaledVector(forward, ride ? 0.104 : 0.185)
  target.y = floor + (climb ? 0.164 : 0.101) + Math.max(0, p.y - floor) * 0.54
  // Look down the length of the satin as Pip crests the armrest.
  const ribbonEye = v(-2.247, 1.005, 0.93)
  const ribbonTarget = v(-1.556, 0.536, 1.29)
  if (g.outside) {
    const close = g.mode === 'signal' || g.atBell || !g.next
    if (close) {
      eye.set(0, 0.361, p.z + 0.398)
      target.set(0, 0.216, p.z - 0.07)
    } else {
      eye.set(p.x * 0.49, 0.45, p.z + 0.437)
      target.set(p.x * 0.38, 0.096, p.z - 0.218)
    }
  }
  if (onSlide) {
    const early = 1 - smooth((g.slide - 0.012) / 0.136)
    const guide = ribbon(g.slide)
    const ahead = ribbon(Math.min(1, g.slide + 0.15))
    const tangent = v(ahead.x - guide.x, 0, ahead.z - guide.z).normalize()
    eye.copy(guide).addScaledVector(tangent, -0.419)
    const behind = ribbon(Math.max(0, g.slide - 0.16))
    const drop = smooth((g.slide - 0.079) / 0.114) * smooth((0.39 - g.slide) / 0.11)
    eye.y += 0.226 + Math.max(0, behind.y - guide.y) * 1.21 + drop * 0.189
    eye.addScaledVector(tangent, drop * 0.095)
    eye.x = Math.max(eye.x, -2.03)
    target.copy(guide).addScaledVector(tangent, 0.165)
    target.y += 0.034 + drop * 0.054
    eye.lerp(ribbonEye, early)
    target.lerp(ribbonTarget, early)
    const towardStation = smooth((g.slide - 0.82) / 0.18)
    eye.lerp(v(-0.116, 0.511, 2.57), towardStation)
    target.lerp(v(0, 0.241, 1.872), towardStation)
  }
  if (g.mode === 'station') {
    eye.x += 0.178
    eye.z += 0.079
    eye.y -= 0.025
    target.x += 0.098
    target.y += 0.049
  }
  if (ride) {
    // Show the engine pulling away, then settle behind Holly for steering.
    const departure = 1 - smooth((g.travel - 0.024) / 0.25)
    eye.lerp(v(-0.10, 0.346, 2.32), departure)
    eye.y += 0.076 * Math.sin(Math.PI * departure)
    target.lerp(v(0.31, 0.146, 1.618), departure)
    target.y -= 0.014
    const approach = smooth((g.travel - 1.62) / 0.48) * (1 - smooth((g.travel - 2.73) / 0.36))
    // Keep the roof centred as the paw reaches in, then move outside
    // the left rail to see the space between Pip and the toes at takeoff.
    const sideView = approach * smooth((1.03 - g.untilPaw) / 0.64)
    const portrait = approach - sideView
    eye.x -= portrait * 0.028 + sideView * 0.253
    eye.y += portrait * 0.067
    eye.z -= portrait * 0.023 + sideView * 0.108
    eye.y += sideView * 0.228
    target.x += portrait * 0.059 + sideView * 0.096
    target.y += portrait * 0.002 + sideView * 0.008
    target.y += sideView * 0.027
    // Rise over the wrist as the rider lands so the paw does not hide his feet.
    const overPaw = smooth((0.224 - g.untilPaw) / 0.53) * smooth((g.untilPaw + 1.36) / 0.58)
    eye.y += overPaw * 0.144
    eye.x += overPaw * 0.066
    eye.z += overPaw * 0.046
    // Follow the raised toes from beside the rail on the assisted pass.
    if (g.assisted && !g.rescue) {
      const passing = approach * smooth((1.67 - g.untilPaw) / 0.85) * smooth((g.untilPaw + 1.49) / 0.68)
      // Arc around the rider instead of cutting through the inside of the bend.
      eye.x -= 0.195 * passing + 0.092 * Math.sin(Math.PI * passing)
      eye.z -= 0.297 * passing
      eye.y -= 0.055 * passing
    }
    const turn = smooth((g.travel - 3.05) / 0.37)
    eye.x += 0.37 * turn
    eye.z -= 0.21 * turn
    target.x -= 0.23 * turn
    eye.y += turn * 0.125
  }
  if (climb && g.index > 0) {
    const out = v(p.x, 0, p.z - treeZ).normalize()
    eye.copy(p).addScaledVector(out, 0.105).addScaledVector(forward, -0.531)
    eye.y = floor + 0.416 + Math.max(0, p.y - floor) * 0.38
    target.copy(p).addScaledVector(forward, 0.097)
    target.y = floor + 0.163 + Math.max(0, p.y - floor) * 0.45
  }
  if (g.mode === 'sofa') {
    eye.x += 0.08
    eye.y -= 0.073
    eye.z -= 0.101
    target.x += 0.129
    target.y -= 0.024
    if (g.index >= 3) {
      const steer = smooth((1.32 - p.z) / 0.26)
      eye.lerp(ribbonEye, steer)
      target.lerp(ribbonTarget, steer)
      target.y += 0.117 * smooth((p.y - 0.61) / 0.117)
    }
  }
  if (g.mode === 'summit') {
    eye.set(-0.498, 2.195, -0.681)
    target.set(0, 1.925, -1.12)
    if (g.final > 0) {
      const first = smooth((g.final - 1.22) / 2.75)
      const pull = smooth((g.final - 3.37) / 4.52)
      eye.lerp(v(-1.016, 1.96, 0.715), first).lerp(openingEye, pull)
      target.lerp(v(0, 1.26, -1.1), first).lerp(openingTarget, pull)
    }
  }
  // Start at Pip's eye level and arc around the open side of the sofa.
  // An early movement input cuts straight to the controllable chase view.
  if (g.intro > 0) {
    const arc = smooth((0.78 - g.intro / g.openingLength) / 0.745)
    const angle = 0.78 + arc * 2.19
    const radius = 0.193 + arc * 0.279
    eye.set(p.x + radius * Math.sin(angle), p.y + 0.079 + 0.169 * arc, p.z - radius * Math.cos(angle))
    target.lerp(v(p.x, p.y + 0.061 - 0.014 * arc, p.z), 1 - arc * arc)
  }
  if (g.mode === 'sofa' && g.index === 0) {
    const close = smooth((p.z - 2.09) / 0.47) * smooth((0.64 - g.intro) / 0.53)
    eye.z = Math.min(eye.z, 2.776)
    eye.y -= 0.094 * close
    target.z += 0.145 * close
    target.x -= 0.093 * close
    // Rise above the rear armrest if the player backs away from the route.
    const reverse = smooth((p.z - 2.59) / 0.19)
    eye.y += 0.34 * reverse
    eye.z += 0.31 * reverse
  }
  // Keep the chase camera outside the cushions and the conical branch envelope.
  if (climb && g.index > 0) {
    const radial = v(eye.x, 0, eye.z - treeZ)
    const gap = 0.773 - 0.3 * Math.min(eye.y, 1.8)
    if (radial.length() < gap) eye.addScaledVector(radial.clone().normalize(), gap - radial.length())
  }
  // Ease into a new sight line as the course changes at a drum or pivot.
  // Let the focus lead the camera slightly so the next landing stays in view.
  const cut = snap || g.retry > 0.15 || (g.intro <= 0 && g.viewYaw === undefined && g.time < 1.5)
  const mix = cut ? 1 : 1 - Math.exp(-delta * (ride ? 23 : 15))
  eyeGuide.lerp(eye, mix)
  aimGuide.lerp(target, mix)
  camera.position.lerp(eyeGuide, mix)
  focus.lerp(aimGuide, cut ? 1 : 1 - Math.exp(-delta * (ride ? 25 : 18)))
  camera.lookAt(focus)
  landingLights(world)
  g.viewYaw = g.intro > 0 ? undefined : Math.atan2(focus.x - camera.position.x, camera.position.z - focus.z)
  sun.intensity = g.outside ? 0.74 : 1.56
  sun.color.set(g.outside ? 0xc1d7ff : 0xffd3a0)
  sun.target.position.copy(p)
  sun.position.copy(p).add(v(1.41, 1.62, 0.891))
  const required = g.mode === 'signal' || g.mode === 'train' && g.strip > 0.01
  const label = menus.campaign.hints || required ? instruction() : ''
  hint.classList.toggle('warning', onSlide && Math.abs(g.lateral) > 0.084)
  if (hint.textContent !== label) hint.textContent = label
  if (present) expose(world, high, camera.position.distanceTo(focus))
  return world
}
const quietRoom = new Game()
const views = [
  { eye: v(1.07, 0.355, 0.433), aim: v(1.345, 0.107, -0.38) },
  { eye: v(-1.635, 1.101, 2.91), aim: v(-0.19, 1.026, -0.68) },
  { eye: v(-1.965, 0.956, 0.864), aim: v(-2.112, 0.782, 0.63) },
]
const still = matchMedia('(prefers-reduced-motion: reduce)')
// Hiding Holly also hides her star light. Keep the light count stable
// to reuse the same shaders when entering and leaving the hearth.
const unlitStar = new T.PointLight(0, 0, 0.01)
let atFire = false
function fireside(delta: number) {
  if (!atFire) {
    atFire = true
    traveller.visible = false
    scene.add(sun, sun.target, unlitStar)
    renderer.domElement.style.opacity = '1'
    for (const light of motes) light.visible = false
    train(quietRoom)
    route(quietRoom)
    post(quietRoom)
    pane.emissiveIntensity = 2.1
    pane.color.set(0xffac46)
    sun.color.set(0xffcf91)
    sun.intensity = 1.21
  }
  quietRoom.time += delta
  const t = quietRoom.time
  const { eye, aim } = views[menus.view]
  camera.position.copy(eye)
  if (!still.matches) {
    camera.position.x += 0.008 * Math.sin(t * 0.27)
    camera.position.y += 0.004 * Math.cos(t * 0.34)
  }
  camera.lookAt(aim)
  sun.target.position.copy(aim)
  sun.position.set(aim.x + 1.41, aim.y + 1.62, aim.z + 0.891)
  quietRoom.position = camera.position
  quietRoom.viewYaw = Math.atan2(aim.x - eye.x, eye.z - aim.z)
  menus.pulse *= Math.exp(-delta * 2.85)
  updateRoom(t, delta, 0, quietRoom, menus.tone, menus.pulse)
  tree(quietRoom, menus.tone, menus.pulse)
  cat(quietRoom, 0, menus.view === 0)
  sound.update(quietRoom, true)
  expose(scene, high, camera.position.distanceTo(aim))
}
function animate(now: number) {
  // The first RAF timestamp can precede the end of synchronous shader setup.
  const delta = Math.max(0, Math.min(0.1, (now - last) / 1000))
  last = now
  if (menus.fireside) {
    fireside(delta)
    requestAnimationFrame(animate)
    return
  }
  if (atFire) {
    atFire = false
    scene.remove(unlitStar)
    traveller.visible = true
    draw(0, true)
  }
  if (!manual && menus.playing) {
    const run = menus.active
    const wasComplete = run?.complete
    times.push(delta * 1000)
    if (times.length > 300) times.shift()
    acc += delta
    // Preserve a full tick across floating-point rounding at a level boundary.
    while (acc + 1e-9 >= dt) {
      lastPosition.copy(g.position)
      lastDistance = g.distanceRun
      const firstEvent = g.events.length
      if (!run?.yard) g.step({
        forward: +held.has('KeyW') - +held.has('KeyS'),
        right: +held.has('KeyD') - +held.has('KeyA'),
        jump,
        use,
        chime,
      })
      run?.tick(g, use, firstEvent)
      chime = undefined
      jump = use = false
      acc = Math.max(0, acc - dt)
      if (run?.complete && !wasComplete) break
    }
    sound.update(g)
    if (run?.complete && !wasComplete) {
      g.curtain = false
      clearKeys()
      menus.finish(run)
    } else {
      if (!run?.yard) draw(delta, false, true, acc / dt)
      menus.update(g)
    }
  }
  requestAnimationFrame(animate)
}
status.textContent = 'Warming up the fireplace…'
// Start the indoor shaders before building the creek. The reflection
// and high-quality lens both use linear render targets.
renderer.setRenderTarget(probeTarget)
const indoorPrograms = renderer.compileAsync(scene, camera)
renderer.getContext().flush()
renderer.setRenderTarget(null)
await yieldToBrowser()
const outdoors = winter(scene)
// The creek has its own fog and lighting. Include Holly and the sun in
// the shader variants that will be used when the door opens.
g = new Game(3)
g.story = true
g.step({ ...idle, use: true })
const creek = draw(0, true, false)
renderer.setRenderTarget(probeTarget)
const winterPrograms = renderer.compileAsync(creek, camera)
renderer.setRenderTarget(null)
await new Promise<void>((resolve) => {
  T.DefaultLoadingManager.onLoad = resolve
  T.DefaultLoadingManager.itemEnd('scene')
})
await Promise.all([indoorPrograms, winterPrograms])
// Upload decoded images in small groups before the reflection pass.
// Many meshes share a material, so enqueue each texture only once.
const textures = new Set<T.Texture>()
for (const world of [scene, creek]) {
  world.traverse((obj) => {
    if (!(obj instanceof T.Mesh || obj instanceof T.Sprite || obj instanceof T.Points)) return
    for (const map of Object.values(obj.material)) {
      if (map instanceof T.Texture && !map.isRenderTargetTexture) textures.add(map)
    }
  })
}
let sliceStart = performance.now()
for (const map of textures) {
  renderer.initTexture(map)
  if (performance.now() - sliceStart > 16) {
    await yieldToBrowser()
    sliceStart = performance.now()
  }
}
textures.clear()
// compileAsync omits shadow passes and texture uploads. Use a face of
// the temporary cube for the first creek render before capturing the room.
sun.shadow.camera.zoom = 0.2
sun.shadow.camera.updateProjectionMatrix()
sun.target.position.set(0, 0, -2)
sun.position.set(1.41, 1.62, -1.109)
renderer.setRenderTarget(probeTarget)
renderer.render(creek, camera)
renderer.setRenderTarget(null)
await yieldToBrowser()
// Exercise the moving snow, reflections and the return to the station
// before the first level change.
for (let step = 0; step < 3; step++) {
  g.step({ ...idle, forward: 1, jump: step === 0 })
  draw(dt, true)
}
await yieldToBrowser()
g = new Game(3)
draw(0, true)
await yieldToBrowser()
g = new Game()
draw(0, true, false)
// Upload the full coat with the reflection pass. Otherwise its first
// appearance on the moving train stalls while the hair buffers transfer.
cat(g, 0, true)
// Cover the whole room once to prepare the train and tree shadow
// materials, then return to the close shadow following Holly.
sun.target.position.set(0, 0, 0)
sun.position.set(1.41, 1.62, 0.891)
// The room is stationary across all six reflections. One shadow pass
// is enough, and the browser can handle menu input between faces.
sun.shadow.autoUpdate = false
sun.shadow.needsUpdate = true
probe.coordinateSystem = renderer.coordinateSystem
probe.updateCoordinateSystem()
probe.updateMatrixWorld()
for (const [face, view] of probe.children.entries()) {
  renderer.setRenderTarget(probeTarget, face)
  renderer.render(scene, view as T.Camera)
  renderer.setRenderTarget(null)
  await yieldToBrowser()
}
sun.shadow.autoUpdate = true
sun.shadow.camera.zoom = 1
sun.shadow.camera.updateProjectionMatrix()
const roomMap = pmrem.fromCubemap(probeTarget.texture).texture
for (const metal of [tin, brass]) {
  metal.envMap = roomMap
  metal.envMapIntensity = metal === tin ? 1.14 : 1.51
  metal.needsUpdate = true
}
scene.traverse((obj) => {
  if (obj instanceof T.Mesh && obj.material.name === 'Christmas glass') {
    obj.material.envMap = roomMap
    obj.material.envMapIntensity = 1.71
    obj.material.needsUpdate = true
  }
})
probeTarget.dispose()
pmrem.dispose()
draw(0, true)
renderer.domElement.hidden = false
menus.sceneReady()
last = performance.now()
requestAnimationFrame(animate)
if (import.meta.env.DEV) {
  Object.assign(window, {
    test: {
      get game() {
        return g
      },
      sound,
      times,
      menus,
      renderer,
      scene,
      reset,
      redraw: () => draw(dt),
      pose: () => draw(dt, false, false),
      frame(n: number, stage = 1) {
        manual = true
        panel.hidden = true
        g = new Game(stage)
        draw(0, true, n === 0)
        for (let i = 0; i < n; i++) {
          g.step(demoInput(g))
          if (i >= n - 90) draw(dt, i === n - 90, i === n - 1)
        }
      },
      resume() {
        manual = false
      },
    },
  })
}
