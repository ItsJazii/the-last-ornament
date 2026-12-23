import type { Yard } from './yard'

// A brass track segment in its own wooden recess. Only redraw after a turn.
function paint(canvas: HTMLCanvasElement, mask: number, powered: boolean) {
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 180, 180)
  ctx.save()
  const straight = mask === 5 || mask === 10
  const turns = [3, 6, 12, 9].indexOf(mask)
  ctx.translate(90, 90)
  ctx.rotate((Math.PI / 2) * (straight ? Number(mask === 10) : turns))
  ctx.translate(-90, -90)
  function rail(offset: number, width: number, color: string) {
    ctx.beginPath()
    if (straight) {
      ctx.moveTo(90 + offset, 0)
      ctx.lineTo(90 + offset, 180)
    } else ctx.arc(180, 0, 90 - offset, Math.PI, Math.PI / 2, true)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  rail(0, 78, powered ? '#ab741f3a' : '#0a101648')
  for (let i = 0; i < 6; i++) {
    ctx.save()
    const t = (i + 0.5) / 6
    if (straight) ctx.translate(90, t * 180)
    else {
      ctx.translate(180, 0)
      ctx.rotate(-Math.PI / 2 * t)
      ctx.translate(-90, 0)
    }
    ctx.fillStyle = '#100b08'
    ctx.fillRect(-35, -5, 70, 15)
    ctx.fillStyle = powered ? '#b86429' : '#875538'
    ctx.fillRect(-34, -6, 68, 12)
    ctx.fillStyle = '#d59763'
    ctx.fillRect(-34, -6, 68, 2)
    for (const x of [-29, 29]) ctx.fillRect(x - 2, -2, 4, 4)
    ctx.restore()
  }
  for (const offset of [-21, 21]) {
    rail(offset, 12, '#2c1c14')
    ctx.shadowColor = '#ff9800'
    ctx.shadowBlur = powered ? 20 : 0
    rail(offset, 8, powered ? '#ffbb32' : '#a9967d')
    rail(offset - 1, 3, powered ? '#ffffb5' : '#efe6cd')
    ctx.shadowBlur = 0
  }
  if (powered) {
    ctx.shadowColor = '#ffaf00'
    ctx.shadowBlur = 10
    rail(0, 6, '#fff4a4')
  }
  ctx.restore()
}

export function junction(yard: Yard, panel: HTMLElement, click: (powered: boolean) => void) {
  const grid = panel.querySelector<HTMLElement>('.tracks')!
  const n = yard.size
  grid.style.setProperty('--size', String(n))
  const next = panel.querySelector<HTMLButtonElement>('.dispatch')!
  const counter = panel.querySelector<HTMLElement>('.turns')!
  const tiles = yard.tiles.map((_, index) => {
    const b = document.createElement('button')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 180
    b.append(canvas)
    b.onclick = () => {
      if (yard.connected) return
      yard.turn(index)
      canvas.animate([{ transform: 'rotate(-90deg)' }, { transform: 'rotate(0)' }], { duration: 150 })
      update()
      click(yard.connected)
      if (yard.connected) next.focus()
    }
    b.onkeydown = (event) => {
      const step: Record<string, number> = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }
      if (!step[event.code]) return
      event.preventDefault()
      tiles[(index + step[event.code] + n * n) % (n * n)].focus()
    }
    grid.append(b)
    return b
  })
  function update() {
    const powered = yard.powered
    tiles.forEach((button, i) => {
      const open = ['north', 'east', 'south', 'west'].filter((_, d) => yard.tiles[i] & (1 << d))
      const on = powered.includes(i)
      button.setAttribute('aria-label', 'Track ' + (i + 1) + ', ' + open.join(' to ') + (on ? ', lit' : ''))
      button.classList.toggle('lit', on)
      paint(button.querySelector('canvas')!, yard.tiles[i], on)
    })
    grid.classList.toggle('connected', yard.connected)
    next.disabled = !yard.connected
    counter.textContent = yard.expert
      ? yard.turns + ' / ' + yard.budget + ' turns'
      : powered.length + ' tiles lit here'
  }
  update()
  tiles[0].focus()
}
