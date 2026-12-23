import { demoInput } from './route-input.ts'
import assert from 'node:assert/strict'
import { Game, idle, dt, lever, dist, stop } from '../src/game.ts'

const walk = { ...idle, forward: 1 }
const jump = { ...idle, jump: true }
const use = { ...idle, use: true }
const leap = { ...walk, jump: true }
function advance(g, frames, input = idle) {
  for (let i = 0; i < frames; i++) g.step(input)
}
function until(g, condition, input = idle, limit = 800) {
  for (let i = 0; i < limit; i++) {
    if (condition()) return
    g.step(typeof input === 'function' ? input() : input)
  }
  assert.fail('Timed out at ' + g.mode + ' ' + g.index + ' ' + JSON.stringify(g.position))
}
function once(g, key) {
  assert.equal(g.events.filter((e) => e === key).length, 1, key)
}
function ride(g, timing) {
  until(g, () => g.untilPaw <= timing || g.rescue > 0)
  g.step(jump)
  until(g, () => g.rescue > 0 || g.mode === 'climb')
}
const game = new Game()
// Releasing W must not freeze the first jump or leave the elf hovering
// above the armrest for the last third of the guided bounce.
const coast = new Game()
until(coast, () => coast.index === 2 && coast.position.z < 1.604, walk)
coast.step(leap)
until(coast, () => coast.pad.kind === 'pillow' && !coast.grounded, idle, 65)
until(coast, () => coast.vy < 0, idle, 40)
while (!coast.grounded) {
  const z = coast.position.z
  coast.step(idle)
  assert.ok(coast.position.z < z, 'Lost forward momentum on descent')
}
assert.equal(coast.pad.kind, 'arm')
const start = { ...game.position }
advance(game, 600)
assert.deepEqual(game.position, start)
assert.ok(game.intro <= 0)
until(game, () => game.index === 2 && game.position.z < 1.604, walk)
game.step(leap)
until(game, () => game.mode === 'slide', walk)
once(game, 'spring')
until(
  game,
  () => game.mode === 'station',
  () => demoInput(game),
)
const slide = new Game(2)
until(slide, () => slide.slideReady)
assert.equal(slide.slide, 0)
advance(slide, 60)
assert.equal(slide.slide, 0)
until(
  slide,
  () => slide.slideCheckpoint === 0.5,
  () => demoInput(slide),
)
until(slide, () => slide.slideReady, { ...idle, right: 1 })
assert.equal(slide.slide, 0.5)
until(
  slide,
  () => slide.mode === 'station',
  () => demoInput(slide),
)
assert.equal(game.pickups, 15)
advance(game, 120)
assert.equal(game.travel, 0)
assert.equal(game.leverOn, false)
function lightSignals(g) {
  g.step(use)
  assert.equal(g.mode, 'river')
  until(
    g,
    () => g.mode === 'station',
    () => demoInput(g),
    2000,
  )
  assert.equal(g.signals, 3)
  assert.equal(g.leverOn, false)
}
const stream = new Game(3)
stream.step(use)
advance(stream, 120, use)
assert.equal(stream.index, 0)
const fullRoute = new Game()
until(
  fullRoute,
  () => fullRoute.curtain,
  () => demoInput(fullRoute),
  4200,
)
assert.equal(fullRoute.misses, 0)
assert.equal(fullRoute.notes, 8)
assert.equal(fullRoute.signals, 3)
for (let i = 0; i < 3; i++) {
  const play = () => demoInput(stream)
  until(stream, () => stream.atBell, play, 2400)
  stream.step(use)
  assert.equal(stream.mode, 'signal')
  const signal = stream.signal
  assert.equal(signal.sequence.length, [3, 4, 6][i])
  stream.paused = true
  advance(stream, 180, walk)
  assert.equal(signal.clock, -48)
  stream.paused = false
  until(stream, () => signal.listening)
  stream.step({ ...idle, chime: (signal.sequence[0] + 1) % 3 })
  assert.ok(signal.error && !signal.listening && !signal.cursor)
  until(stream, () => signal.listening)
  stream.step({ ...idle, chime: signal.sequence[0] })
  stream.step(use)
  assert.equal(signal.cursor, 0)
  until(stream, () => stream.mode === 'river', play)
  assert.equal(stream.signals, i + 1)
  if (i === 2) break
  const checkpoint = stream.index
  advance(stream, 30)
  const away = -Math.sign(stream.next.x)
  until(stream, () => stream.retry > 0, { ...leap, right: away }, 120)
  assert.equal(stream.index, checkpoint)
  assert.equal(stream.signals, i + 1)
}
stream.step(use)
assert.equal(stream.mode, 'station')
lightSignals(game)
for (const right of [-1, 0, 1]) {
  const arrival = new Game(2)
  until(
    arrival,
    () => arrival.slide > 0.979,
    () => demoInput(arrival),
  )
  until(arrival, () => arrival.mode === 'station', { ...idle, right })
  until(arrival, () => dist(arrival.position, lever) < 0.14, walk)
  lightSignals(arrival)
  advance(arrival, 30, use)
  once(arrival, 'lever')
  arrival.step(leap)
  // Release W at takeoff and let momentum carry the rider to the roof.
  until(arrival, () => arrival.mode === 'train', idle, 75)
  assert.equal(arrival.travel, 0)
}
until(game, () => dist(game.position, lever) < 0.14, walk)
game.step(use)
assert.equal(game.pulling, true)
assert.equal(game.leverOn, false)
advance(game, 31, use)
once(game, 'lever')
advance(game, 120)
assert.equal(game.pulling, false)
assert.equal(game.travel, 0)
game.step(leap)
advance(game, 20, walk)
assert.equal(game.travel, 0)
until(game, () => game.mode === 'train', walk)
assert.equal(game.travel, 0)
once(game, 'whistle')
until(game, () => game.untilPaw < 0.95)
game.paused = true
const paused = JSON.stringify(game)
advance(game, 180, leap)
assert.equal(JSON.stringify(game), paused)
game.paused = false
ride(game, 0.35)
assert.equal(game.misses, 0)
assert.equal(game.travel, stop)
assert.equal(game.grounded, true)
for (const timing of [0.26, 0.35, 0.46, 0.72, 0.09]) {
  const run = new Game(4)
  ride(run, timing)
  assert.equal(run.misses, timing > 0.5 || timing < 0.15 ? 1 : 0, 'timing ' + timing)
}
// Every visible prompt tick must clear the whole paw, including the retry approach.
for (const retry of [false, true]) {
  const approach = new Game(4)
  if (retry) {
    until(approach, () => approach.rescue > 0)
    until(approach, () => !approach.rescue)
  }
  let ticks = 0
  while (approach.untilPaw > 0.16) {
    approach.step(idle)
    if (approach.strip <= 0.01 || approach.rescue) continue
    const attempt = Object.assign(new Game(4), structuredClone(approach))
    attempt.step(jump)
    until(attempt, () => attempt.rescue > 0 || attempt.mode === 'climb')
    assert.equal(attempt.misses, approach.misses, 'cue at ' + approach.untilPaw)
    ticks++
  }
  assert.ok(ticks >= 16)
  console.log(ticks, 'cue ticks cleared', retry ? 'on retry' : 'on first approach')
}
const assisted = new Game(4)
for (let i = 1; i <= 2; i++) {
  until(assisted, () => assisted.rescue > 0)
  assert.equal(assisted.misses, i)
  until(assisted, () => !assisted.rescue)
  assert.ok(Math.abs(assisted.untilPaw - 3.34) < dt)
  assert.equal(assisted.position.y, 0.14)
  assert.equal(assisted.strip, 0)
}
until(assisted, () => assisted.mode === 'climb')
assert.equal(assisted.misses, 2)
assert.equal(assisted.events.filter((e) => e === 'catch').length, 2)
function hop(g) {
  g.step(leap)
  until(g, () => g.grounded, walk)
}
for (let i = 1; i <= 3; i++) {
  hop(game)
  assert.equal(game.index, i)
}
// Forward alone must miss the staggered second drum.
until(game, () => game.retry > 0, walk)
assert.equal(game.index, 3)
assert.equal(game.notes, 1)
assert.equal(game.retryDirection, 'A left')
assert.equal(dist(game.position, game.pad), 0)
until(
  game,
  () => game.pad.kind === 'rest',
  () => demoInput(game),
)
advance(game, 160)
assert.equal(game.notes, 4)
assert.equal(game.index, 7)
until(
  game,
  () => game.mode === 'summit',
  () => demoInput(game),
)
assert.equal(game.notes, 8)
for (let n = 0; n < 8; n++) once(game, 'note' + n)
advance(game, 600, use)
for (const cue of ['socket', 'wave', 'midnight']) once(game, cue)
assert.equal(game.curtain, true)
// Each lit drum can be replayed from a standstill. Check the hint
// against independent input, then continue all the way to the socket.
for (let index = 3; index <= 11; index++) {
  const retry = new Game(5)
  retry.index = index
  retry.settle()
  if (retry.pad.kind !== 'drum') continue
  retry.notes = retry.pad.note + 1
  assert.equal(retry.retryDirection, undefined)
  retry.step(leap)
  until(retry, () => retry.retry > 0, { ...idle, forward: -1 })
  const direction = demoInput(retry).right
  assert.equal(retry.retryDirection, direction === 0 ? 'Straight' : direction < 0 ? 'A left' : 'D right')
  advance(retry, 30)
  until(
    retry,
    () => retry.mode === 'summit',
    () => demoInput(retry),
  )
  assert.equal(retry.notes, 8)
  assert.equal(retry.retryDirection, undefined)
}
const replay = new Game()
assert.deepEqual(replay.position, start)
for (const k of ['travel', 'notes', 'pickups', 'final', 'misses', 'strip', 'signals', 'riverTime'])
  assert.equal(replay[k], 0)
assert.ok(!replay.leverOn && !replay.curtain)
console.log(
  'Passed sofa, pillow, all sparks, drifting floes, signal memory, checkpoint falls, station approaches, repeated E, boarding, pause, five jump timings, two rescues, assist, drum recovery, rest, eight notes, finale and reset',
)
