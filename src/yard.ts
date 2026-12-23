// Ports in clockwise order, starting at north. A tile is a pair of open ports.
const boards = [
  [0, 1, 4, 3, 6, 7, 8],
  [0, 4, 5, 1, 2, 6, 10, 9, 13, 14, 15],
  [0, 1, 6, 5, 10, 15, 16, 11, 12, 7, 2, 3, 8, 9, 14, 13, 18, 23, 24],
  [0, 6, 7, 1, 2, 8, 14, 13, 12, 18, 19, 25, 26, 20, 21, 15, 9, 3, 4, 10, 11, 17, 16, 22, 28, 27, 33, 34, 35],
]
export function rotate(mask: number) {
  return ((mask << 1) & 15) | (mask >> 3)
}
export class Yard {
  round = 0
  expert: boolean
  size = 0
  tiles: number[] = []
  turns = 0
  budget = 0
  onBudget = true
  done = false
  lit = 0
  constructor(expert: boolean) {
    this.expert = expert
    this.build()
  }
  get path() {
    return boards[this.round + Number(this.expert)]
  }
  private build() {
    const path = this.path
    this.size = Math.sqrt(path.at(-1)! + 1)
    this.tiles = Array.from({ length: this.size ** 2 }, () => [3, 6, 12, 9, 5, 10][Math.floor(Math.random() * 6)])
    this.turns = 0
    this.budget = this.expert ? 2 : 5
    const offsets = [-this.size, 1, this.size, -1]
    path.forEach((pos, i) => {
      const incoming = i === 0 ? 3 : offsets.indexOf(path[i - 1] - pos)
      const outgoing = i === path.length - 1 ? 1 : offsets.indexOf(path[i + 1] - pos)
      const mask = (1 << incoming) | (1 << outgoing)
      const cycle = mask === 5 || mask === 10 ? 2 : 4
      const moves = i === 0 ? 1 : Math.floor(Math.random() * cycle)
      this.tiles[pos] = mask
      for (let j = 0; j < cycle - moves; j++) this.tiles[pos] = rotate(this.tiles[pos])
      this.budget += moves
    })
  }
  get powered() {
    const route: number[] = []
    let cell = 0
    let entry = 3
    while (cell >= 0 && cell < this.tiles.length && !route.includes(cell)) {
      const ports = this.tiles[cell]
      if (!(ports & (1 << entry))) break
      route.push(cell)
      const exit = Math.log2(ports ^ (1 << entry))
      if (exit === 1 && cell % this.size === this.size - 1) break
      if (exit === 3 && cell % this.size === 0) break
      cell += [-this.size, 1, this.size, -1][exit]
      entry = (exit + 2) % 4
    }
    return route
  }
  get connected() {
    return this.powered.at(-1) === this.tiles.length - 1 && !!(this.tiles.at(-1)! & 2)
  }
  turn(cell: number) {
    if (this.connected || !this.tiles[cell]) return
    this.tiles[cell] = rotate(this.tiles[cell])
    this.turns++
    if (this.turns > this.budget) this.onBudget = false
  }
  advance() {
    if (!this.connected || this.done) return
    this.lit += this.powered.length
    if (this.round === 2) this.done = true
    else {
      this.round++
      this.build()
    }
  }
}
