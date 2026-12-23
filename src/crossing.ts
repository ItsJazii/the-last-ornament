import type { Pad } from './game.ts'

// A pier ends each reach of the stream. Only the ice between them moves.
const channel = [
  [0, 0],
  [-0.09, 0.07],
  [0.082, 0.08],
  [0, 0],
  [0.11, 0.085],
  [-0.06, 0.125],
  [0.08, 0.1],
  [0, 0],
  [-0.1, 0.126],
  [0.08, 0.14],
  [-0.092, 0.12],
  [0.06, 0.145],
  [0, 0],
]
export const piers = [3, 7, 12]
export const keyNames = ['A', 'W', 'D']
export function floeX(index: number, time: number) {
  const [centre, drift] = channel[index]
  return centre + drift * Math.sin(index * 3.9 + time * (1.28 + 0.081 * index))
}

export function iceRoute(): Pad[] {
  return channel.map(([, drift], i) => ({
    x: floeX(i, 0),
    y: 0.08,
    z: -0.336 * i,
    kind: drift ? 'ice' : 'pier',
    w: drift ? 0.203 - 0.004 * i : 0.44,
    d: drift ? 0.18 : 0.27,
    note: -1,
  }))
}

export class Signal {
  sequence: number[] = []
  cursor = 0
  clock = 0
  lit = -1
  error = false

  begin(round: number, sparks: number, expert = false) {
    const bonus = round === 2 && sparks === 15
    const count = 3 + round + Number(round === 2 && !bonus) + (expert ? 2 : 0)
    this.sequence = Array.from({ length: count }, (_, i) => (round + i) % 3)
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const temp = this.sequence[i]
      this.sequence[i] = this.sequence[j]
      this.sequence[j] = temp
    }
    this.repeat()
  }
  repeat(error = false) {
    this.error = error
    this.cursor = 0
    this.clock = -48
    this.lit = -1
  }
  get listening() {
    return this.clock >= this.sequence.length * 39
  }
  step(key: number | undefined, replay: boolean, events: string[]) {
    if (replay) this.repeat()
    if (!this.listening) {
      this.clock++
      if (this.clock >= 0) {
        const tick = this.clock % 39
        if (tick === 0 && !this.listening) {
          this.lit = this.sequence[this.clock / 39]
          events.push('chime' + this.lit)
          this.error = false
        } else if (tick === 24) this.lit = -1
      }
    } else {
      this.clock++
      if (this.clock % 39 === 15) this.lit = -1
      if (key === undefined) return false
      if (key !== this.sequence[this.cursor]) {
        events.push('slip')
        this.repeat(true)
        return false
      }
      this.lit = key
      this.clock = this.sequence.length * 39
      events.push('chime' + key)
      this.cursor++
      return this.cursor === this.sequence.length
    }
    return false
  }
}
