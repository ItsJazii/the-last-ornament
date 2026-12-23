import type { Scene } from 'three'
import { type Game, letter, smooth, station } from './game'
import { ball, batch, box, brass, cyl, glow, group, iron, mat, tin, tube, v } from './geo'

export function christmasPost(scene: Scene) {
  const paper = mat(0xffebbd)
  paper.emissive.set(0x62411e)
  const envelope = group(scene)
  const fold = mat(0xa86538)
  box(envelope, paper, 0, 0, 0, 0.081, 0.053, 0.004, 0.002)
  for (const side of [-1, 1]) {
    for (const y of [-0.025, 0.025]) {
      tube(envelope, fold, [v(side * 0.039, y, 0.002), v(0, -0.005, 0.002)], 0.0008, 2)
    }
  }
  ball(envelope, tin, 0, -0.005, 0.003, 0.009, 0.009, 0.003)
  ball(envelope, brass, 0, -0.005, 0.006, 0.004, 0.004, 0.001)
  batch(envelope)
  glow(envelope, 0, 0, -0.01, 0.16)

  const boxRoot = group(scene, 0.178, station.y, 2.081)
  const pillar = group(boxRoot)
  cyl(pillar, iron, 0, 0.009, 0, 0.04, 0.018, 0.045)
  cyl(pillar, tin, 0, 0.044, 0, 0.015, 0.06)
  box(pillar, tin, 0, 0.117, 0, 0.113, 0.095, 0.078, 0.014)
  box(pillar, brass, 0, 0.074, 0, 0.119, 0.01, 0.082, 0.004)
  box(pillar, brass, 0, 0.13, 0.04, 0.093, 0.021, 0.006, 0.003)
  box(pillar, iron, 0, 0.13, 0.044, 0.085, 0.012, 0.004)
  ball(pillar, brass, 0, 0.1, 0.039, 0.008, 0.008, 0.003)
  batch(pillar)
  const flag = group(boxRoot, -0.058, 0.115, 0)
  cyl(flag, brass, 0, 0.047, 0, 0.003, 0.094)
  box(flag, tin, -0.02, 0.078, 0, 0.04, 0.028, 0.004, 0.002)
  const slot = boxRoot.position.clone().add(v(0, 0.13, 0.045))
  return (g: Game) => {
    const age = g.time - g.mailTime
    boxRoot.visible = g.story && (g.mode === 'sofa' || g.mode === 'slide' || g.mail === 'delivered')
    flag.rotation.x = g.mail === 'delivered' ? -1.45 * (1 - smooth((age - 0.4) / 0.35)) : -1.45
    envelope.visible = g.story && (
      (g.mail === 'waiting' && g.mode === 'sofa') ||
      (g.mail === 'carrying' && age < 0.45) ||
      (g.mail === 'delivered' && age < 0.65)
    )
    if (!envelope.visible) return
    envelope.rotation.y = Math.sin(g.time * 2) * 0.23
    envelope.position.copy(letter)
    envelope.position.y += Math.sin(g.time * 3) * 0.009
    envelope.scale.setScalar(1)
    if (g.mail === 'waiting') return
    if (g.mail === 'carrying') {
      const t = smooth(age / 0.45)
      envelope.position.lerp(v(g.position.x, g.position.y + 0.065, g.position.z + 0.04), t)
      envelope.position.y += 0.08 * Math.sin(Math.PI * t)
      envelope.scale.setScalar(1 - t)
    } else {
      const t = smooth(age / 0.65)
      envelope.position.copy(station).add(v(0, 0.065, 0.04)).lerp(slot, t)
      envelope.position.y += Math.sin(Math.PI * t) * 0.1
      envelope.position.z += Math.sin(Math.PI * t) * 0.095
      envelope.scale.setScalar(0.79 * smooth(t / 0.2) * (1 - smooth((t - 0.8) / 0.2)))
    }
  }
}
