import { dt, type Game, jump as launch, gravity } from '../src/game.ts'

import { floeX } from '../src/crossing.ts'

// Keyboard input for deterministic development captures and regression runs.
export function climbSteer(index: number) {
  if ([3, 5, 8, 10].includes(index)) return -1
  if ([4, 6, 9].includes(index)) return 1
  return 0
}
export function demoInput(g: Game) {
  if (g.mode === 'signal') {
    const signal = g.signal
    const chime = signal.listening && signal.lit === -1 ? signal.sequence[signal.cursor] : undefined
    return { jump: false, use: false, forward: 0, right: 0, chime }
  }
  if (g.mode === 'river') {
    const use = g.atBell || !g.next
    const air = g.grounded
      ? (2 * launch) / gravity
      : (g.vy + Math.sqrt(g.vy ** 2 + 2 * gravity * Math.max(0, g.position.y - g.pad.y))) / gravity
    const dx = use ? 0 : floeX(g.index + 1, g.riverTime + air + dt) - g.position.x
    const right = Math.abs(dx) < 0.004 ? 0 : Math.sign(dx)
    return { jump: !use && g.grounded && g.landingHold === 0, use, right, forward: 1 }
  }
  const jump =
    (g.mode === 'sofa' && g.index === 2 && g.position.z < 1.604) ||
    (g.mode === 'station' && g.leverOn && g.grounded) ||
    (g.mode === 'train' && Math.abs(g.untilPaw - 0.35) < 0.008) ||
    (g.mode === 'climb' && g.grounded && !g.bounce)
  let right = 0
  if (g.mode === 'slide' && Math.abs(g.lateral) > 0.045) right = -Math.sign(g.lateral)
  if (g.mode === 'climb') right = climbSteer(g.index)
  return { jump, use: true, right, forward: 1 }
}
