// GlassPopup stretch mode, adapted from vendor/liquid-glass/glass-popup.ts
// (Bilal Abdullah Gürşen, MIT). All coordinates are logical pixels.
import { stepSpring } from '../models/glass-switch-model'

export const stretchTune = {
  openSpeed: 11, openDamping: 1, closeSpeed: 26, detachAt: .1, snapSpeed: 5.6,
  neckSoftness: 50, neckPull: 11, smallNeckSoftness: 14, smallNeck: .6, smallNeckWide: 1.2,
  smallEdgeFade: 1, smallEdgeReach: .5, triggerSag: 6, weight: 6, kick: 6, recoilSpeed: 4, recoilDamping: 1,
  itemsAt: .85, itemsGap: .06, itemsFade: .22
}
const clamp = (n: number) => Math.max(0, Math.min(n, 1))
function smooth(t: number) { return t * t * (3 - 2 * t) }
function progress(t: number) {
  const spring = { x: 0, v: 0 }
  stepSpring(spring, 1, stretchTune.openSpeed, stretchTune.openDamping, t)
  return spring.x
}
// The working duration comes from the reference spring, not the sheet's CSS
// transition. Rewinding a partially opened list keeps both edges continuous.
function timeAt(fraction: number) {
  let a = 0, b = 1
  for (let i = 0; i < 16; i++) {
    const t = (a + b) / 2
    if (progress(t) < fraction) a = t
    else b = t
  }
  return b
}
const split = timeAt(stretchTune.detachAt)
const revealAt = timeAt(stretchTune.itemsAt)
const duration = Math.max(timeAt(.999), revealAt + 7 * stretchTune.itemsGap + stretchTune.itemsFade)
export function stretchRows(time: number, index: number, out: number) {
  const amount = clamp((time - Math.min(index, 7) * stretchTune.itemsGap) / stretchTune.itemsFade)
  return { opacity: amount * out, transform: 'translateY(' + ((1 - amount) * 6).toFixed(2) + 'px)' }
}
// Geometry relative to the resting trigger edge, positive toward the list.
// The two springs run on the same clock in either direction, including a
// reversal while the panel is still attached. See GlassPopup.shape/advance.
export const popupGap = 6
const pushAt = timeAt(.02)
function tension(time: number) {
  const s = { x: 0, v: 0 }
  stepSpring(s, 1, 28, 1, Math.min(time, split))
  if (time > split) stepSpring(s, 0, stretchTune.snapSpeed, 1, time - split)
  return s
}
function recoil(time: number, impulse: number) {
  if (time <= 0) return 0
  const s = {x:0, v:impulse * stretchTune.kick / stretchTune.weight}
  stepSpring(s, 0, stretchTune.recoilSpeed / Math.sqrt(stretchTune.weight),
    Math.min(stretchTune.recoilDamping, .999), time)
  return s.x
}

export function createMenuStretch(width: number, triggerHeight: number, height: number, above: boolean, gap = popupGap) {
  const small = 1 - smooth(clamp((width / triggerHeight - 2) / .4))
  const softness = stretchTune.neckSoftness + (stretchTune.smallNeckSoftness - stretchTune.neckSoftness) * small
  const sign = above ? -1 : 1
  let releaseAt = Infinity
  function at(time: number) {
    const done = time >= duration
    const p = done ? 1 : progress(time)
    const bridge = tension(Math.min(time, releaseAt))
    if (time > releaseAt) stepSpring(bridge, 0, 16, 1, time - releaseAt)
    const b = done ? 0 : Math.max(0, Math.min(bridge.x, 1.1))
    const hold = b * smooth(clamp(p / .6))
    const kick = done ? 0 : Math.round((recoil(time - pushAt, .5) + recoil(time - releaseAt, 1)) * 128) / 128
    const sag = stretchTune.triggerSag * hold
    const bodyHalfWidth = width / 2 - 1.5 * hold + 3.2 * kick
    const bodyHalfHeight = triggerHeight / 2 + hold - 2 * kick
    const edge = sag + bodyHalfHeight - triggerHeight / 2
    const near = -6 + (6 + gap - stretchTune.neckPull * b) * smooth(clamp(p / .3))
    const far = -1 + (height + gap + 1) * p
    const h = Math.max(1, far - near)
    const scaleX = (.6 + .4 * p) * (1 - .012 * kick)
    const k = Math.max(.05, softness * b * smooth(clamp(far / 90)))
    const neck = Math.max(width * (.2 + .4 * clamp(b)),
      small * triggerHeight * (stretchTune.smallNeck + (stretchTune.smallNeckWide - stretchTune.smallNeck) * clamp(b)))
    return {
      p, scaleX, scaleY: h / height,
      offset: sign * (near + far - 2 * gap - height) / 2,
      radius: Math.min(24 * (1 + .8 * b), width * scaleX / 2, h / 2),
      reveal: Math.max(0, time - revealAt),
      trigger: 'translateY(' + (sign * sag).toFixed(2) + 'px) scaleX(' +
        (2 * bodyHalfWidth / width).toFixed(4) + ') scaleY(' + (2 * bodyHalfHeight / triggerHeight).toFixed(4) + ')',
      joined: time > 0 && time < releaseAt && k > 2 * Math.max(near - edge, 0),
      width, above, edge, bodyHalfWidth, bodyHalfHeight, near, far, neck, k, small
    }
  }
  // After separation the reference uses the faster LET_GO spring. Find
  // that instant once per measured menu, independent of the display's Hz.
  let low = split, high = duration
  for (let i = 0; i < 14; i++) {
    const mid = (low + high) / 2
    if (at(mid).joined) low = mid
    else high = mid
  }
  releaseAt = high
  return at
}
export type MenuShape = ReturnType<ReturnType<typeof createMenuStretch>>
export function createSelectMotion() {
  let time = 0, out = 1
  return {
    step(open: boolean, seconds: number) {
      time = Math.max(0, Math.min(duration, time + (open ? seconds : -seconds * stretchTune.closeSpeed / stretchTune.openSpeed)))
      out = open ? 1 : clamp(out - seconds / .07)
      return { time, out, done: open ? time >= duration : time <= 0 }
    }
  }
}
