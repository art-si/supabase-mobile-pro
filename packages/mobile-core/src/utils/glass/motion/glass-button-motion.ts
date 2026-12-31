// GlassLayer PULL and GLOW, adapted from vendor/liquid-glass/engine.ts
// (Bilal Abdullah Gürşen, MIT). Neither a DOM nor a screen capture is needed.
import { PRESS, stepSpring } from '../models/glass-switch-model'
import { glassGrowth } from '../models/glass-growth'

// Numeric subset of GlassLayer (eb79ea7). Tests compare each value with
// the vendored source. Do not load the WebGL engine in a native runtime.
export const GLOW = {
  amount: 3.55, stack: 3, reach: 1.65, spread: 3,
  hold: .2, riseSpeed: 60, fadeSpeed: 5.5, spreadSpeed: 5
}
export const GLOW_SMALL = { reach: .7, spread: .7, riseSpeed: 24 }
export const LIGHT = {
  strength: .3, strengthDark: .16, size: .9, sizeMin: 36, sizeMax: 180,
  rise: .24, riseBounce: .2, fade: .42
}
export const PULL = {
  smallUntil: 72, smallReach: 4, smallReachPerPx: .15,
  reach: 3, reachPerPx: .04, reachMax: 10, resistance: .55,
  follow: .18, followPerPx: .0005, release: .5, releaseBounce: .42,
  stretch: .5, stretchPerSpeed: .00007, smallStretchMax: .2, stretchMax: .12
}
export type PressLight = {
  x: number; y: number; reach: number; amount: number
  span: number; shine: number; lift: number
}
const unit = (value: number) => Math.min(1, Math.max(0, value))

// GlassLayer's 120-unit action lens lifts its shadow with the bevel.
// A native view exposes one shadow, in logical pixels.
export function pressShadow(height: number, lift: number) {
  const u = height / 120
  const offset = 22 * u * (.5 + .5 * lift)
  const softness = 34 * u * (.6 + .4 * lift)
  const alpha = .12 * (.55 + .45 * lift)
  return '0 ' + offset.toFixed(2) + 'px ' + softness.toFixed(2) + 'px rgba(0,0,0,' + alpha.toFixed(3) + ')'
}

function rubberBand(offset: number, limit: number) {
  return Math.sign(offset) * limit * (1 - 1 / (Math.abs(offset) * PULL.resistance / limit + 1))
}

export function glassButtonMotion() {
  const scale = { x: 1, v: 0 }, x = { x: 0, v: 0 }, y = { x: 0, v: 0 }
  const light = { x: 0, v: 0 }, spread = { x: 0, v: 0 }, shine = { x: 0, v: 0 }
  let width = 1, height = 1, startX = 0, startY = 0, tx = 0, ty = 0
  let held = false, age = 0, pull = true, level = 0, narrow = 0
  const tune = (key: keyof typeof GLOW_SMALL) => GLOW[key] + narrow * (GLOW_SMALL[key] - GLOW[key])
  function down(w: number, h: number, px: number, py: number, movable: boolean) {
    width = Math.max(1, w)
    height = Math.max(1, h)
    startX = px
    startY = py
    tx = ty = age = 0
    if (light.x < .08) spread.x = spread.v = 0
    level = Math.min(Math.max(0, light.x) + 1, GLOW.stack)
    const t = unit((width / height - 2) / .4)
    narrow = 1 - t * t * (3 - 2 * t)
    pull = movable
    held = true
  }
  function move(px: number, py: number) {
    if (!held || !pull) return
    const size = Math.max(width, height)
    const small = size <= PULL.smallUntil
    const limit = small ? PULL.smallReach + PULL.smallReachPerPx * size : Math.min(PULL.reachMax, PULL.reach + PULL.reachPerPx * size)
    tx = rubberBand(small ? px - startX : px - Math.max(0, Math.min(width, px)), limit)
    ty = rubberBand(small ? py - startY : py - Math.max(0, Math.min(height, py)), limit)
  }
  function release(cancelled = false) {
    held = false
    if (cancelled) age = GLOW.hold
    tx = ty = 0
  }
  function step(seconds: number) {
    const dt = Math.min(.064, Math.max(0, seconds))
    const size = Math.max(width, height)
    const follow = 2 * Math.PI / (held ? PULL.follow + PULL.followPerPx * size : PULL.release)
    const damping = held ? 1 : 1 - PULL.releaseBounce
    const growing = stepSpring(scale, held ? glassGrowth(width, true) : 1, PRESS.omega, PRESS.zeta, dt)
    const mx = stepSpring(x, tx, follow, damping, dt)
    const my = stepSpring(y, ty, follow, damping, dt)
    const lit = held || age < GLOW.hold
    age += dt
    const flash = stepSpring(light, lit ? level : 0, lit ? tune('riseSpeed') : GLOW.fadeSpeed, 1, dt)
    const spreading = stepSpring(spread, lit || light.x > .004 ? 1 : 0, GLOW.spreadSpeed, 1, dt)
    const shining = stepSpring(shine, Number(held), 2 * Math.PI / (held ? LIGHT.rise : LIGHT.fade),
      held ? 1 - LIGHT.riseBounce : 1, dt)
    const strain = (axis: typeof x, length: number) => Math.min(size <= PULL.smallUntil ? PULL.smallStretchMax : PULL.stretchMax,
      PULL.stretch * Math.abs(axis.x) / length + PULL.stretchPerSpeed * Math.abs(axis.v))
    const kx = strain(x, width), ky = strain(y, height)
    return {
      x: x.x, y: y.x,
      sx: scale.x * (1 + kx) / Math.sqrt(1 + ky),
      sy: scale.x * (1 + ky) / Math.sqrt(1 + kx),
      light: light.x, moving: growing || mx || my || flash || shining || (spreading && light.x > .004) || (!held && lit)
    }
  }
  function lighting(tinted: boolean): PressLight {
    const lift = unit((scale.x - 1) / (glassGrowth(width, true) - 1))
    const k = tinted ? 1 : Math.max(.5, scale.x)
    return {
      x: width / 2 + (startX - width / 2) / k,
      y: height / 2 + (startY - height / 2) / k,
      reach: height * (tinted ? GLOW.reach + GLOW.spread * lift : tune('reach') + tune('spread') * unit(spread.x)),
      // As in web-glass.ts, keep the primary label legible under a held finger.
      amount: tinted ? .16 * lift : light.x > .004 ? GLOW.amount * light.x : 0,
      span: Math.min(LIGHT.sizeMax, Math.max(LIGHT.sizeMin, Math.max(width, height) * LIGHT.size)),
      shine: tinted ? 0 : unit(shine.x), lift
    }
  }
  return { down, move, release, step, lighting }
}
