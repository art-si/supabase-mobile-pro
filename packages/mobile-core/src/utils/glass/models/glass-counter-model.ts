/*! MIT License

Copyright (c) 2026 Bilal Abdullah Gürşen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
// Native display adapter for glass-counter.tsx (eb79ea7). Vapor has no DOM or
// filter layer. Keep the same reel timing, perspective and interruptible landing.
export const REEL = {
  /** Milliseconds a drum takes for one number. */
  stepDur: 130,
  /** Milliseconds between one column starting and the next. */
  stagger: 90,
  ease: [0.35, -0.02, 0.43, 1] as const,
  /** The neighbours of the digit in the middle: how small, how far (em), how dim. */
  sideScale: 0.7,
  sideOffset: 0.52,
  sideOpacity: 0.17,
  /** The digit in the middle while the drum turns: its size. */
  centerScale: 0.9,
  /** The target pulling back before it lands: how long, how small, how far up (em). */
  anticDur: 100,
  anticScale: 0.94,
  anticLift: 0.125,
  /** The spring it lands on, and how far past its size it goes. */
  landDur: 740,
  landPeak: 1.03,
}
const STEP = (50 * Math.PI) / 180 // drum angle between two digits
const ENTER_MS = 120 // rest to rolling
const FADE_END = 1.8 // steps from the middle where a digit is gone
const LAND_AT = 0.6 // steps from the middle where the target starts landing
const ARRIVE_AT = 0.29 // share of the spring where it reaches the middle
const CLEAR_MS = 200 // blur + neighbours clearing at the start of the spring

type Look = { angle: number; scale: number; back: number }
type Land = { scale: number; lift: number; opacity: number; arrive: number }
type Column = {
  digit: number
  pos: number
  from: number
  total: number
  dir: number
  start: number
  carried: boolean
  landAt?: number
  landFrom?: Look
  done: boolean
}

function bezier([x1, y1, x2, y2]: readonly [number, number, number, number]) {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let lo = 0
    let hi = 1
    let t = x
    for (let i = 0; i < 20; i++) {
      if (at(x1, x2, t) < x) lo = t
      else hi = t
      t = (lo + hi) / 2
    }
    return at(y1, y2, t)
  }
}
const ease = bezier(REEL.ease)
function smooth(x: number) {
  x = Math.max(0, Math.min(1, x))
  return x * x * (3 - 2 * x)
}
// Damped wave: starts at 1, crosses 0, swings negative (the bounce), ends at 0.
function wave(s: number) {
  return s >= 1 ? 0 : Math.exp(-3 * s) * Math.cos(3 * Math.PI * s) * (1 - s)
}
const WAVE_TROUGH = (() => {
  let low = 0
  for (let i = 1; i < 400; i++) low = Math.min(low, wave(i / 400))
  return -low
})()

function look(dist: number, middle: number): Look {
  const angle = Math.min(dist * STEP, Math.PI / 2)
  // 1 in the middle, 0 at one step away, below 0 further back.
  const face = (Math.cos(angle) - Math.cos(STEP)) / (1 - Math.cos(STEP))
  return {
    angle,
    scale: REEL.sideScale + (middle - REEL.sideScale) * face,
    back: dist <= 1 ? 1 + (REEL.sideOpacity - 1) * dist : REEL.sideOpacity * (1 - (dist - 1) / (FADE_END - 1)),
  }
}
export type ReelCell = {
  digit: number
  style: { transform: string; opacity: number; zIndex: number }
}

function rest(col: Column, digit: number) {
  col.pos = digit
  return [{ digit, style: { transform: 'translateY(0px) scale(1)', opacity: 1, zIndex: 100 } }]
}

// Only mount the digits that can currently be seen, keyed by digit.
function place(col: Column, pos: number, spread: number, middle: number, em: number, land: Land | null) {
  const radius = REEL.sideOffset * em / Math.sin(STEP)
  const cells: ReelCell[] = []
  for (let index = Math.floor(pos) - 1; index <= Math.floor(pos) + 2; index++) {
    const d = (index % 10 + 10) % 10
    let p = ((d - pos) % 10 + 10) % 10
    if (p > 5) p -= 10
    const dist = Math.abs(p)
    if (dist >= FADE_END) continue
    const l = look(dist, middle)
    // Upcoming digits sit above the middle, so the drum turns downward.
    let y = (p < 0 ? 1 : -1) * radius * Math.sin(l.angle)
    const away = Math.max(0, Math.min(1, (dist - 0.3) / 0.5))
    let opacity = l.back * (1 - (1 - spread) * away)
    let scale = l.scale
    let z = 100 - Math.round(dist * 10)
    if (land && d === col.digit) {
      y = y * land.arrive + land.lift
      scale = land.scale
      opacity = land.opacity
      z = 200
    }
    if (opacity > 0.0005) cells.push({
      digit: d,
      style: {
        transform: `translateY(${y.toFixed(2)}px) scale(${scale.toFixed(4)})`,
        opacity: +opacity.toFixed(3), zIndex: z
      }
    })
  }
  return cells
}

function step(c: Column, t: number, em: number) {
  if (c.done) return rest(c, c.digit)
  // The Web renderer primes a carried column just after its start, without
  // shifting the start time of subsequent frames.
  if (c.carried && t === c.start) t += 0.01
  const local = t - c.start
  if (local <= 0 && !c.carried) return rest(c, c.from)
  // Time per number is fixed, so a longer roll takes longer.
  const share = c.total > 0 ? local / (c.total * REEL.stepDur) : 1
  const left = c.total * (1 - (c.carried ? Math.min(1, share) : ease(share)))
  const pos = c.from + c.dir * (c.total - left)
  c.pos = pos
  const enter = c.carried ? 1 : Math.min(1, local / ENTER_MS)
  if (c.landAt === undefined && left < LAND_AT) c.landAt = t
  const since = c.landAt === undefined ? -1 : t - c.landAt
  if (since >= REEL.anticDur + REEL.landDur) {
    c.done = true
    return rest(c, c.digit)
  }
  const middle = 1 + (REEL.centerScale - 1) * enter
  let spread = enter
  let land: Land | null = null
  if (since >= 0) {
    // Start from how the target looks right now, so nothing jumps.
    if (!c.landFrom) c.landFrom = look(left, middle)
    const arrive = 1 - smooth(since / (REEL.anticDur + REEL.landDur * ARRIVE_AT))
    if (since < REEL.anticDur) {
      // Anticipation: eases to anticScale, pulling back against the roll.
      const a = smooth(since / REEL.anticDur)
      land = {
        scale: c.landFrom.scale + (REEL.anticScale - c.landFrom.scale) * a,
        lift: -REEL.anticLift * em * a,
        opacity: c.landFrom.back + (1 - c.landFrom.back) * a,
        arrive,
      }
    } else {
      // Spring: snaps into the middle, past 100%, then settles.
      const sp = since - REEL.anticDur
      const sn = sp / REEL.landDur
      const w = wave(sn)
      land = {
        scale: sn < 1 / 6 ? 1 + (REEL.anticScale - 1) * w : 1 - ((REEL.landPeak - 1) * w) / WAVE_TROUGH,
        lift: -REEL.anticLift * em * w,
        opacity: 1,
        arrive,
      }
      spread = 1 - Math.min(1, sp / CLEAR_MS)
    }
  }
  return place(c, pos, spread, middle, em, land)
}

export function createNativeReel(initial: string, em = 44) {
  let columns: Column[] = []
  let text = initial
  function update(value: string, now: number, animate: boolean, follow = false) {
    const before = columns
    const dir = follow && Number(value.replace(/,/g, '')) < Number(text.replace(/,/g, '')) ? -1 : 1
    const digits = value.replace(/\D/g, '')
    const oldDigits = text.replace(/\D/g, '')
    text = value
    columns = Array.from(digits, (ch, i): Column => {
      const digit = Number(ch)
      const index = i + before.length - digits.length
      const was = before[index]
      const carried = animate && !!was && !was.done
      if (carried && was.digit === digit && was.start <= now) return was
      const from = !animate ? digit : carried ? (was.pos % 10 + 10) % 10 : Number(oldDigits[index] ?? 0)
      let total = ((digit - from) * dir % 10 + 10) % 10
      const reverse = carried && total > 9.5
      if (reverse) total = 10 - total
      return {
        digit, pos: from, from, total, dir: reverse ? -dir : dir,
        start: carried ? now : now + i * REEL.stagger,
        carried, done: !carried && from === digit
      }
    })
  }
  function sample(now: number) {
    let i = 0
    return Array.from(text, char => ({
      char,
      cells: /[0-9]/.test(char) ? step(columns[i++], now, em) : []
    }))
  }
  update(initial, 0, false)
  return { update, sample, moving: () => columns.some(c => !c.done) }
}
