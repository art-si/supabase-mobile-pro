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
// Native adaptation of the default GlassAccordion at eb79ea7. The source audit
// checks the motion primitives without importing the browser engine into Vapor.
const MORPH = { seconds: 0.45, closeSeconds: 0.45, ease: [0.645, 0.045, 0.355, 1] as const }
const STIFFNESS = 300
const DAMPING = { bounce: 20, flat: 35 }
/** How far the open tile steps away from its neighbours, and how round a tile's free corners are (px). Both are in TILE too. */
const GAP = 10
const CORNER = 18
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  const slope = (a: number, b: number, t: number) => 3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t * t
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const d = slope(x1, x2, t)
      if (Math.abs(d) < 1e-6) break
      t = Math.min(1, Math.max(0, t - (at(x1, x2, t) - x) / d))
    }
    return at(y1, y2, t)
  }
}

const EASE = bezier(...MORPH.ease)

/** One side of a pill on its way from one size to another: where it is (`x`), `t` seconds into `d`. `k`: how much shorter than MORPH this way is (see `head`). */
type Tween = { from: number; to: number; x: number; t: number; d: number; k: number }


const tween = (): Tween => ({ from: 0, to: 0, x: 0, t: 0, d: 0, k: 1 })

/**
 * Heads a side for a new size, from where it is. Turned back before it arrived, the way back
 * takes as much less time as the way it had come was short of the whole: what a CSS transition
 * does when it is reversed, so a pill pressed again half way does not crawl back.
 */
function head(side: Tween, from: number, to: number, time: { seconds: number; closeSeconds: number }) {
  const back = side.t < side.d && Math.abs(to - side.from) < 0.5
  const come = side.d > 0 ? EASE(Math.min(1, side.t / side.d)) : 1
  side.k = back ? Math.min(1, Math.max(0, come * side.k + (1 - side.k))) : 1
  side.from = side.x = from
  side.to = to
  side.t = 0
  side.d = (to >= from ? time.seconds : time.closeSeconds) * side.k
}

/** `dt` seconds on. Returns whether the side still moves. */
function walk(side: Tween, dt: number) {
  side.t += dt
  if (side.t >= side.d) {
    side.x = side.to
    return false
  }
  side.x = side.from + (side.to - side.from) * EASE(side.t / side.d)
  return true
}

type Spring = { x: number; v: number; to: number }
const spring = (x: number): Spring => ({ x, v: 0, to: x })

/** One step of a spring on a mass of 1, in slices of a quarter of a millisecond at most (coarser ones lose some of the bounce). Returns whether it still moves. */
function step(s: Spring, stiffness: number, damping: number, dt: number) {
  if (s.x === s.to && s.v === 0) return false
  const slices = Math.max(1, Math.ceil(dt / 0.00025))
  const h = dt / slices
  for (let i = 0; i < slices; i++) {
    s.v += (-stiffness * (s.x - s.to) - damping * s.v) * h
    s.x += s.v * h
  }
  if (Math.abs(s.x - s.to) < 0.05 && Math.abs(s.v) < 0.5) {
    s.x = s.to
    s.v = 0
    return false
  }
  return true
}

// Height, spacing and the two exposed edges are independent springs.
// A reversal changes only the targets. Retain the velocity of every edge.
const out = bezier(0, 0, .2, 1)
const arrow = bezier(.4, 0, .2, 1)
const fade = bezier(.22, 1, .36, 1)
const px = (x:number) => x.toFixed(2) + 'px'
export function foldMotion() {
  const width = tween(), height = tween()
  const body = spring(0), before = spring(0), after = spring(0), top = spring(0), bottom = spring(0)
  let active = false, elapsed = 1, starting = true
  let title = 1, content = 0, turn = 0
  let fromTitle = title, fromContent = content, fromTurn = turn
  let glow = 0, speed = 0
  function aim(tile:boolean, open:boolean, freeTop:boolean, freeBottom:boolean,
    w:number, h:number, snap:boolean) {
    if (starting || snap || active !== open) {
      active = open
      elapsed = starting || snap ? 2 : 0
      fromTitle = title
      fromContent = content
      fromTurn = turn
      if (starting || snap) glow = speed = 0
    }
    before.to = open ? GAP : freeTop ? 0 : -1
    after.to = open ? GAP : 0
    top.to = open || freeTop ? CORNER : 0
    bottom.to = open || freeBottom ? CORNER : 0
    body.to = open ? h : 0
    if (tile) {
      if (starting || snap) {
        for (const s of [body, before, after, top, bottom]) {
          s.x = s.to
          s.v = 0
        }
      }
    } else {
      const time = starting || snap ? { seconds:0, closeSeconds:0 } : MORPH
      if (w !== width.to || snap) head(width,width.x,w,time)
      if (h !== height.to || snap) head(height,height.x,h,time)
    }
    starting = false
  }
  function advance(tile:boolean, dt:number) {
    elapsed += dt
    let moving = false
    if (tile) {
      for (const s of [body, before, after, top, bottom]) {
        if (step(s,STIFFNESS,DAMPING.bounce,dt)) moving = true
      }
      turn = fromTurn + (+active - fromTurn) * arrow(elapsed / .2)
      content = fromContent + (+active - fromContent) * fade(elapsed / .3)
      moving ||= elapsed < .3
    } else {
      const wide = walk(width,dt), tall = walk(height,dt)
      title = fromTitle + (+!active - fromTitle) * out(active ? elapsed / .15 : (elapsed - .2) / .3)
      content = fromContent + (+active - fromContent) * out(active ? (elapsed - .15) / .4 : elapsed / .15)
      moving = wide || tall || elapsed < (active ? .55 : .5)
    }
    // GLOW's choice timing. Keep the light on the material, behind the text.
    if ((elapsed < .2 && active) || glow > .003 || Math.abs(speed) > .015) {
      const on = active && elapsed < .2
      const k = on ? 60 : 5.5
      const delta = glow - Number(on)
      const v = speed + delta * k
      const decay = Math.exp(-k * dt)
      glow = Number(on) + (delta + v * dt) * decay
      speed = (speed - k * v * dt) * decay
      moving = true
    } else glow = speed = 0
    const upper = px(Math.max(0,top.x)), lower = px(Math.max(0,bottom.x))
    return {
      moving, active, glow, title, content, turn,
      frame:tile ? {
        marginTop:px(before.x), marginBottom:px(after.x),
        borderTopLeftRadius:upper, borderTopRightRadius:upper,
        borderBottomLeftRadius:lower, borderBottomRightRadius:lower
      } : { width:px(width.x), height:px(height.x) },
      panel:{ height:px(Math.max(0,body.x)), marginBottom:px(Math.min(0,body.x)) }
    }
  }
  return { aim, advance }
}
