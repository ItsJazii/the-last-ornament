import { Game, dt, idle } from './game.ts'
import { piers } from './crossing.ts'
import { Yard } from './yard.ts'

export const levels = [
  {
    title: 'The Velvet Run', image: 'ribbon',
    ending: 'From the sofa, the station looked a mile away. One long Christmas ribbon was just enough.',
    treasure: 'ribbon sparks', targets: [2, 4],
    story: 'The star has fallen. Spring off the pillow and ride the ribbon to the station.',
    goals: ['Reach the signal lever', 'Gather four ribbon sparks', 'Never fall or slip'],
  },
  {
    title: 'Frostlight Creek', image: 'ice',
    ending: 'Holly sang the last few notes. Across the creek, a little window answered in gold.',
    treasure: 'ice lights', targets: [3, 7],
    story: 'The line has gone dark. Cross the drifting ice and echo the lanterns at each pier.',
    goals: ['Light all three piers', 'Stay out of the water', 'Play every sequence from memory'],
  },
  {
    title: 'The Switchyard', image: 'switch',
    ending: 'The last piece clicked into place. A tiny whistle sounded from under the tree.',
    treasure: 'track tiles', targets: [24, 32],
    story: 'Three broken junctions stand between Holly and the train. Turn the rails to guide the light from left to right.',
    goals: ['Repair all three junctions', 'Finish within the turn budget', 'Repair the line in 90 seconds'],
  },
  {
    title: 'Midnight Express', image: 'train',
    ending: 'One whisker twitched. Then the great soft purr started up again, right in time with the wheels.',
    treasure: 'golden sparks', targets: [1, 3],
    story: 'Start the engine. Lean left and right to catch the sparks, then jump the sleeping cat’s paw.',
    goals: ['Ride to the tree', 'Catch three golden sparks', 'Clear the paw on the first try'],
  },
  {
    title: 'The Treetop Waltz', image: 'drums',
    ending: 'The star was home. In the window Holly counted two Christmas trees, one in the room and one in the snow.',
    treasure: 'drum lights', targets: [3, 6],
    story: 'Climb the presents and play the drums with your boots. Bring the star home for midnight.',
    goals: ['Place the star', 'Climb without a fall', 'Reach the socket in 35 seconds'],
  },
]
export function objectives(index: number, expert: boolean) {
  const level = levels[index]
  if (expert) return level.goals
  const verb = index === 2 ? 'Light' : 'Gather'
  return [level.goals[0], ...level.targets.map(n =>
    verb + ' ' + n + ' ' + (n === 1 ? 'golden spark' : level.treasure))]
}
type RecordBook = { stars: number[]; best: number[] }
export type Difficulty = 'story' | 'expert'
export const storageKey = 'ornament.campaign.v1'

function book(input?: RecordBook): RecordBook {
  return {
    stars: levels.map((_, i) => {
      const value = input?.stars?.[i] ?? 0
      return Number.isInteger(value) && value > 0 && value <= 7 && value % 2 ? value : 0
    }),
    best: levels.map((_, i) => {
      const value = input?.best?.[i] ?? 0
      return Number.isFinite(value) && value > 0 ? value : 0
    }),
  }
}
export function count(mask: number) {
  return mask.toString(2).replaceAll('0', '').length
}
export function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

export class Campaign {
  story = book()
  expert = book()
  difficulty: Difficulty = 'story'
  sound = true
  high = true
  hints = true
  saved = true
  constructor() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
      this.story = book(data?.story)
      this.expert = book(data?.expert)
      if (data?.difficulty === 'expert' && this.story.stars.every(Boolean)) this.difficulty = 'expert'
      this.sound = data?.sound !== false
      this.high = data?.high !== false
      this.hints = data?.hints !== false
    } catch {
      this.saved = false
    }
  }
  save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(this))
      this.saved = true
    } catch {
      this.saved = false
    }
  }
  get records() {
    return this[this.difficulty]
  }
  get unlocked() {
    const first = this.records.stars.findIndex((s) => !s)
    return first === -1 ? levels.length : first
  }
  get total() {
    return this.records.stars.reduce((sum, n) => sum + count(n), 0)
  }
  finish(run: Attempt) {
    if (run.level > this.unlocked || !run.complete) return
    const { stars, best } = this.records
    stars[run.level] |= run.earned
    best[run.level] = Math.min(best[run.level] || Infinity, run.elapsed)
    this.save()
  }
}

export class Attempt {
  delivered = false
  level: number
  expert: boolean
  yard?: Yard
  elapsed = 0
  faults = 0
  repeats = 0
  complete = false
  constructor(level: number, campaign: Campaign) {
    this.level = level
    this.expert = campaign.difficulty === 'expert'
    if (level === 2) this.yard = new Yard(this.expert)
  }
  start(campaign: Campaign) {
    const game = new Game([1, 3, 3, 3, 5][this.level])
    game.expert = this.expert
    game.story = !this.expert
    if (this.level === 0) game.intro = game.openingLength
    if (this.level === 1) {
      if (campaign.records.stars[0] & (this.expert ? 2 : 4)) game.pickups = 15
      game.step({ ...idle, use: true })
    }
    if (this.level >= 2) game.signals = piers.length
    return game
  }
  sparks = 0
  tick(game: Game, replay: boolean, fromEvent: number) {
    if (this.complete) return
    if (game.intro <= 0 && !game.final) this.elapsed += dt
    if (game.mode === 'signal' && replay && game.signal.clock > -48) this.repeats++
    for (let i = fromEvent; i < game.events.length; i++) {
      const event = game.events[i]
      if (event === 'slip' && game.mode === 'signal') this.repeats++
      else if (event === 'fall' || event === 'slip' || event === 'catch') this.faults++
    }
    switch (this.level) {
      case 0:
        this.sparks = count(game.pickups)
        this.delivered = game.mail === 'delivered'
        this.complete = game.outside
        break
      case 1:
        this.sparks = game.lights.size
        this.complete = game.mode === 'station'
        break
      case 2:
        this.sparks = this.yard!.lit
        this.complete = !!this.yard?.done
        break
      case 3:
        this.sparks = count(game.coins)
        this.complete = game.mode === 'climb'
        break
      case 4:
        this.sparks = game.lights.size
        this.complete = game.curtain
    }
  }
  get earned() {
    if (!this.expert) {
      const [first, second] = levels[this.level].targets
      return Number(this.complete) + 2 * Number(this.sparks >= first) + 4 * Number(this.sparks >= second)
    }
    const clean = !this.faults
    const bonus = [
      [this.sparks === 4, clean],
      [clean, !this.repeats],
      [!!this.yard?.onBudget, this.elapsed <= 90],
      [this.sparks === 3, clean],
      [clean, this.elapsed <= 35],
    ][this.level]
    return Number(this.complete) + 2 * Number(bonus[0]) + 4 * Number(bonus[1])
  }
}
