import assert from 'node:assert/strict'
import { Attempt, Campaign, levels } from '../src/campaign.ts'
import { demoInput } from './route-input.ts'
import { idle, trainSparks } from '../src/game.ts'

let save = ''
globalThis.localStorage = { getItem: () => save || null, setItem: (_, data) => { save = data } }
function solve(yard) {
  const offsets = [-yard.size, 1, yard.size, -1]
  for (const [i, cell] of yard.path.entries()) {
    const from = i ? offsets.indexOf(yard.path[i - 1] - cell) : 3
    const to = i + 1 < yard.path.length ? offsets.indexOf(yard.path[i + 1] - cell) : 1
    const goal = (1 << from) | (1 << to)
    for (let turn = 0; !yard.connected && yard.tiles[cell] !== goal && turn < 3; turn++) yard.turn(cell)
  }
  assert.ok(yard.connected)
  assert.ok(yard.onBudget)
  yard.advance()
}
for (const difficulty of ['story', 'expert']) {
  for (const level of levels.keys()) {
    const campaign = new Campaign()
    campaign.difficulty = difficulty
    assert.equal(campaign.unlocked, level)
    const run = new Attempt(level, campaign)
    const g = run.start(campaign)
    if (run.yard) {
      for (let i = 0; i < 3; i++) {
        assert.equal(run.yard.connected, false)
        run.yard.advance()
        assert.equal(run.yard.round, i)
        for (let tick = 0; tick < 600; tick++) run.tick(g,false,0)
        solve(run.yard)
      }
    }
    for (let i = 0; !run.complete && i < 3500; i++) {
      const input = demoInput(g)
      if (g.mode === 'signal') input.use = false
      if (g.mode === 'train') {
        const spark = trainSparks.find((s) => s.distance > g.travel && s.distance - g.travel < 0.46)
        if (spark && Math.abs(spark.lane - g.lateral) > 0.004) input.right = Math.sign(spark.lane - g.lateral)
      }
      g.events.length = 0
      if (!run.yard) g.step(input)
      run.tick(g, input.use, 0)
    }
    console.log(difficulty, level, run.earned, run.elapsed.toFixed(1), run.faults)
    assert.equal(run.earned, 7)
    if (level === 0) assert.equal(run.delivered, difficulty === 'story')
    campaign.finish(run)
    run.faults = 1
    run.elapsed += 10
    campaign.finish(run)
    const reloaded = new Campaign()
    assert.equal(reloaded.unlocked, level + 1)
    assert.equal(reloaded.total, (level + 1) * 3)
    assert.ok(reloaded.records.best[level] < run.elapsed)
  }
  for (let i = 0; i < 100; i++) {
    const c = new Campaign()
    const { yard } = new Attempt(2, c)
    for (let j = 0; j < 3; j++) solve(yard)
  }
}
const c = new Campaign()
const expert = new Attempt(3, c).start(c)
expert.warp(4)
for (let i = 0; i < 1760; i++) expert.step(idle)
assert.ok(expert.misses > 2 && !expert.assisted)

const story = new Campaign()
story.difficulty = 'story'
const creek = new Attempt(1, story).start(story)
for (let i = 0; i < 120 && !creek.index; i++) creek.step(demoInput(creek))
assert.equal(creek.index, 1)
assert.ok(creek.lights.has(1))
for (let i = 0; i < 120 && !creek.events.includes('slip'); i++) {
  creek.step({ ...demoInput(creek), right: -1 })
}
assert.ok(creek.events.includes('slip'))
assert.equal(creek.index, 1)
assert.ok(creek.lights.has(1))

const tree = new Attempt(4, story).start(story)
for (let i = 0; i < 400 && !tree.bounce; i++) tree.step(demoInput(tree))
assert.equal(tree.pad.kind, 'drum')
const first = tree.index
for (let i = 0; i < 180; i++) tree.step(idle)
assert.equal(tree.index, first)
assert.ok(tree.grounded)
for (let i = 0; i < 90 && tree.index === first; i++) tree.step({ ...demoInput(tree), right: 0 })
assert.equal(tree.index, first + 1)
