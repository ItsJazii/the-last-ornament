import { asset } from './assets'
import { Game, dist, trainSpeed } from './game'

const clips = [
  'A01',
  'A04',
  'S02',
  'S03',
  'S04',
  'S05',
  'S07',
  'S08',
  'S09',
  'S11',
  'S12',
  'S13',
  'S14',
  'S15',
  'S16',
  'S17',
  'S18',
  'S19',
  'S20',
  'S21',
  'S22',
]
const keys = [0, 4, 2, 7, 4, 2, 7, 12]
const effects: Record<string, [string, number]> = {
  lever: ['S11', 1.4],
  whistle: ['S12', 0.025],
  spring: ['S07', 1.4],
  slip: ['S16', 0.045],
  tin: ['S04', 0.46],
  paw: ['S15', 1],
  catch: ['S16', 0.065],
  bell: ['S08', 0.13],
  signal: ['S20', 0.48],
  socket: ['S20', 0.7],
  wave: ['S21', 0.26],
  midnight: ['S22', 0.87],
}
export class Sound {
  ctx?: AudioContext
  buses: GainNode[] = []
  buffers = new Map<string, AudioBuffer>()
  loops = new Map<string, { gain: GainNode; pan: StereoPannerNode }>()
  sources = new Set<AudioBufferSourceNode>()
  private silent = false
  set muted(value: boolean) {
    this.silent = value
    for (const bus of this.buses) bus.gain.setTargetAtTime(value ? 0 : 1, bus.context.currentTime, 0.03)
  }
  async unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const ctx = (this.ctx = new AudioContext())
    const master = ctx.createDynamicsCompressor()
    master.threshold.value = -9
    master.ratio.value = 6
    master.knee.value = 7
    master.connect(ctx.destination)
    for (let i = 0; i < 3; i++) {
      const bus = ctx.createGain()
      bus.gain.value = this.silent ? 0 : 1
      bus.connect(master)
      this.buses.push(bus)
    }
    await Promise.all(
      clips.map(async (key) => {
        const response = await fetch(asset('audio/' + key + '.mp3'))
        this.buffers.set(key, await ctx.decodeAudioData(await response.arrayBuffer()))
      }),
    )
    this.reset()
  }
  play(key: string, volume: number, rate = 1, delay = 0, loop = false, bus = 2) {
    const ctx = this.ctx,
      buffer = this.buffers.get(key)
    if (!ctx || !buffer) return
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner()
    source.buffer = buffer
    source.loop = loop
    source.playbackRate.value = rate
    gain.gain.value = volume
    source.connect(gain).connect(pan).connect(this.buses[bus])
    const offset: Record<string, number> = { S04: 0.222, S20: 0.097, S15: 0.069, S07: 0.086 }
    source.start(ctx.currentTime + delay, offset[key] || 0)
    this.sources.add(source)
    source.onended = () => this.sources.delete(source)
    if (loop) this.loops.set(key, { gain, pan })
  }
  reset(keepRoom = false) {
    if (keepRoom && this.loops.size) {
      for (const s of this.sources) if (!s.loop) s.stop()
      return
    }
    for (const s of this.sources) s.stop()
    this.sources.clear()
    this.loops.clear()
    for (const k of ['A01', 'S02', 'S09', 'S13', 'S14']) this.play(k, 0, 1, 0, true, k === 'A01' ? 0 : 1)
  }
  note(n: number, delay = 0) {
    this.play('S18', 0.76, (392 / 554.5) * 2 ** (keys[n] / 12), delay)
  }
  musicBox(n: number) {
    const pitch = (392 / 554.5) * 2 ** ([0, 2, 4, 7, 9][n] / 12)
    this.play('S18', 0.86, pitch)
    this.play('S18', 0.35, pitch / 2, 0.034)
  }
  update(g: Game, fireside = false) {
    const events = g.events.splice(0)
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime
    const mix = (key: string, amount: number, x?: number, z?: number, bed = 0) => {
      const l = this.loops.get(key)
      if (!l) return
      if (x !== undefined && z !== undefined) {
        const d = dist(g.position, { x, y: 0, z })
        const yaw = g.viewYaw ?? g.yaw
        const dx = (x - g.position.x) * Math.cos(yaw) + (z - g.position.z) * Math.sin(yaw)
        l.pan.pan.setTargetAtTime((0.75 * dx) / (0.1 + d), now, 0.14)
        amount /= 1 + 3 * d * d
      }
      l.gain.gain.setTargetAtTime(amount + bed, now, key === 'A01' ? 0.6 : 0.17)
    }
    mix('A01', fireside ? 0.046 : g.final ? 0 : g.mode === 'train' && Math.abs(g.untilPaw) < 1.55 ? 0.089 : 0.146)
    mix('S02', g.outside ? 0 : 0.51, 2.2, -1.1, g.outside ? 0 : fireside ? 0.49 : 0.28)
    const nearCat = !g.outside && dist(g.position, { x: 1.22, y: 0, z: -0.16 }) < 1
    const purr = 0.095 + 0.035 * Math.sin(g.time * 2.4)
    mix('S14', nearCat ? purr : 0, 1.22, -0.16)
    mix('S13', g.mode === 'train' && !g.rescue ? 0.104 * g.trainVelocity / trainSpeed : 0)
    mix('S09', g.mode === 'slide' && !g.slideReady ? 15 : 0)
    if (events.includes('step')) {
      const strength = 0.36 + 0.64 * g.pace
      this.play(g.mode === 'sofa' ? 'S03' : 'S05', (g.mode === 'sofa' ? 2 : 0.41) * strength, 0.94 + Math.random() * 0.12)
    }
    for (const e of events) {
      if (e.startsWith('chime')) this.note([0, 1, 3][Number(e.slice(-1))])
      if (e.startsWith('note') || e.startsWith('spark')) this.note(Number(e.slice(-1)))
      if (e.startsWith('note') || (e === 'land' && g.pad.kind === 'drum')) this.play('S17', 1.15)
      if (e === 'land')
        this.play(
          g.pad.kind === 'rest' ? 'S19' : g.mode === 'sofa' ? 'S03' : 'S05',
          g.mode === 'sofa' ? 2.65 : 0.6,
        )
      if (e === 'socket') this.play('A04', 0.32, 1, 0.23, false, 0)
      if (e === 'wave') keys.forEach((_, i) => this.note(i, i * 0.3))
      if (e === 'midnight') this.play('S12', 0.042, 1, 0.25)
      if (effects[e]) this.play(...effects[e])
    }
  }
}
