// GlassInput and the single-droplet branch of GlassLayer, 2107a389 (MIT).
// Distances are multiples of the rendered lens height on every renderer.
import { stepSpring, type Spring } from '../../../vendor/liquid-glass/controls/glass/physics'

export const inputDropOut = { omega: 5, zeta: .72 }
export const inputDropIn = { omega: 13, zeta: .7 }
export const inputCross = { delay: 150, enter: 300, leave: 150 }

const clamp = (n: number, max = 1) => Math.max(0, Math.min(max, n))
function smooth(from: number, to: number, value: number) {
  const t = clamp((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

export function inputShape(position: number, closing: number) {
  const t = clamp(position, 1.06)
  const pull = 1.25 * t
  const bridge = .34 * smooth(0, .15, t) * (1 - smooth(.8, 1, t))
  const dip = Math.hypot(.5, pull / 2) - .5
  const softness = bridge + (Math.min(bridge, 4 * dip) - bridge) * closing
  return { pull, softness }
}

// The cross uses the same cubic-bezier(.2,.8,.2,1) as GlassInput.
function ease(time: number) {
  if (time <= 0 || time >= 1) return clamp(time)
  let lo = 0, hi = 1
  for (let i = 0; i < 12; i++) {
    const x = (lo + hi) / 2
    if (x * (.6 - .6 * x + x * x) < time) lo = x
    else hi = x
  }
  const t = (lo + hi) / 2
  return t * (2.4 - 1.8 * t + .4 * t * t)
}

export function inputMotion(initial: boolean) {
  const drop: Spring = { x: Number(initial), v: 0 }
  let closing = 1 - drop.x
  let cross = drop.x, from = cross, elapsed = 0, apart = initial
  return (out: boolean, seconds: number, still: boolean) => {
    const dt = Math.max(0, seconds)
    if (out !== apart) {
      apart = out
      elapsed = 0
      from = cross
    }
    const goal = Number(apart)
    const spring = apart ? inputDropOut : inputDropIn
    if (still) {
      cross = from = drop.x = goal
      drop.v = 0
      closing = 1 - goal
    }
    const moving = stepSpring(drop, goal, spring.omega, spring.zeta, dt)
    closing = clamp(closing + (apart ? -1 : 1) * dt * 12)
    elapsed += dt * 1000
    const progress = apart ? (elapsed - inputCross.delay) / inputCross.enter : elapsed / inputCross.leave
    cross = from + (goal - from) * ease(progress)
    return { ...inputShape(drop.x, closing), cross, moving: moving || cross !== goal }
  }
}
