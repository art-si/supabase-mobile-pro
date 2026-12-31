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
// glass-date-reel.tsx at eb79ea7. Keep the upstream geometry, draw and
// motion loop intact. The Vue adapter supplies segment labels and ISO values.
import { rubberBand, stepSpring, type Spring } from './engine'
import { bindReelInput } from '../../utils/glass/web/web-glass-reel-input'

export const DATE_REEL = {
  row: 36,
  angle: (20 * Math.PI) / 180,
  radius: 3.36,
  depth: 4,
  fade: 1.5,
  drag: 42,
  friction: 3,
  spring: { omega: 17.5, zeta: 1.04 },
  set: { omega: 12.75, zeta: 1.04 },
  stretch: { limit: 3, resistance: 0.5 },
  wheel: 60,
  wheelSpring: { omega: 52.5, zeta: 1.18 },
  stagger: 0.07,
  intro: 6,
  reveal: { duration: 0.36, ease: 'cubic-bezier(.22,1,.36,1)', turn: 0.12 },
}

// Rows drawn on each side of the band: past 4, a row has turned away (its angle passes 90°).
const SIDE = 5
const NODES = SIDE * 2 + 1
const fade = (order: number) => `opacity ${DATE_REEL.reveal.duration}s ${DATE_REEL.reveal.ease} ${order * DATE_REEL.stagger}s`
const mod = (a: number, n: number) => ((a % n) + n) % n
type Type = string
type Spec = { type: Type; min: number; count: number; step: number; cyclic: boolean; label: (value: number) => string }

type Reel = {
  spec: Spec
  /** Position in entries (fractional while it turns; a cyclic reel's may leave 0…count, its names go round). */
  pos: number
  /** The entry the reel was last sent to (an index), and the value UI SDK holds for it. */
  target: number
  value: number | null
  motion: 'rest' | 'drag' | 'glide' | 'spring' | 'wheel'
  spring: Spring
  /** The spring it settles on (DATE_REEL.spring, or DATE_REEL.set for a value set from outside). */
  pace: { omega: number; zeta: number }
  /** Glide: the rate the remaining distance falls at (per second). */
  rate: number
  /** Seconds before its motion starts (a stagger). */
  wait: number
  /** The motion is the user's: commit the entry it lands on. */
  commit: boolean
  wheelTarget: number
  wheelIdle: number
  drag: { y0: number; pos0: number; samples: { t: number; y: number }[]; moved: number; pointer: number } | null
  el: HTMLElement | null
  drum: HTMLElement[]
  lens: HTMLElement[]
  shown: string[]
}
const valueAt = (spec: Spec, i: number) => spec.min + (spec.cyclic ? mod(i, spec.count) : Math.max(0, Math.min(spec.count - 1, i))) * spec.step
class Reels {
  reels = new Map<Type, Reel>()
  raf = 0
  last = 0
  reduced = false
  commit: (type: Type, value: number) => void = () => {}
  /** When a key last went down in a reel: a value that changes just after it is the key's. */
  keyAt = -Infinity

  wake() {
    if (this.raf || typeof window === 'undefined') return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  stop() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  frame = (now: number) => {
    this.raf = 0
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000))
    this.last = now
    let moving = false
    for (const reel of this.reels.values()) {
      const was = reel.pos
      if (this.step(reel, dt)) moving = true
      // (A reel that has not moved is laid out as it is: whatever else moves one draws it there.)
      if (reel.pos !== was) this.draw(reel)
    }
    if (moving) this.wake()
  }

  /** Sends a reel to an entry on the spring, from where it is and as fast as it goes. */
  settle(reel: Reel, target: number, { commit = false, wait = 0, pace = DATE_REEL.spring } = {}) {
    reel.target = target
    reel.pace = pace
    reel.commit = commit
    reel.wait = wait
    reel.motion = 'spring'
    reel.spring.x = reel.pos
    if (this.reduced) reel.wait = 0
    this.wake()
  }

  /** The entry a reel would land on from where it is, going `delta` entries on (clamped when it ends). */
  land(reel: Reel, at: number) {
    const i = Math.round(at)
    return reel.spec.cyclic ? i : Math.max(0, Math.min(reel.spec.count - 1, i))
  }

  step(reel: Reel, dt: number): boolean {
    if (reel.motion === 'rest' || reel.motion === 'drag') return false
    if (reel.wait > 0) {
      reel.wait -= dt
      return true
    }
    if (this.reduced && reel.motion !== 'wheel') {
      reel.pos = reel.target
      return this.rest(reel)
    }
    if (reel.motion === 'glide') {
      const left = (reel.target - reel.pos) * Math.exp(-reel.rate * dt)
      reel.pos = reel.target - left
      reel.spring.v = reel.rate * left
      if (Math.abs(left) < 0.002) {
        reel.pos = reel.target
        return this.rest(reel)
      }
      return true
    }
    if (reel.motion === 'wheel') {
      reel.wheelIdle += dt
      const idle = reel.wheelIdle > 0.15
      if (idle) reel.wheelTarget = this.land(reel, reel.wheelTarget)
      const moving = !this.reduced && stepSpring(reel.spring, reel.wheelTarget, DATE_REEL.wheelSpring, dt)
      reel.pos = this.reduced ? this.land(reel, reel.wheelTarget) : reel.spring.x
      if (!moving && idle) {
        reel.target = reel.wheelTarget
        return this.rest(reel)
      }
      return true
    }
    const moving = stepSpring(reel.spring, reel.target, reel.pace, dt)
    reel.pos = reel.spring.x
    return moving || !this.rest(reel)
  }

  /** The reel has landed: keep its position small, and hand UI SDK the entry if the user turned it there. */
  rest(reel: Reel) {
    const { spec } = reel
    reel.motion = 'rest'
    reel.spring.v = 0
    if (spec.cyclic) {
      const wrapped = mod(reel.target, spec.count)
      reel.pos += wrapped - reel.target
      reel.target = wrapped
    }
    reel.spring.x = reel.pos
    if (reel.commit) {
      reel.commit = false
      const value = valueAt(spec, reel.target)
      if (value !== reel.value) {
        reel.value = value
        this.commit(spec.type, value)
      }
    }
    return false
  }

  /** Lays the reel's rows on the drum: up and down a circle, narrowed by perspective, faded as they turn away. */
  draw(reel: Reel) {
    const { row, angle, radius, depth, fade } = DATE_REEL
    const R = radius * row
    const D = depth * R
    const base = Math.round(reel.pos)
    for (let k = -SIDE; k <= SIDE; k++) {
      const i = base + k
      const slot = mod(i, NODES)
      const off = i - reel.pos
      const theta = off * angle
      const inside = reel.spec.cyclic || (i >= 0 && i < reel.spec.count)
      const text = inside ? reel.spec.label(valueAt(reel.spec, i)) : ''
      const visible = Math.abs(theta) < Math.PI / 2 - 1e-3
      const cos = Math.cos(theta)
      const p = D / (D + R * (1 - cos))
      const transform = visible ? `translate3d(0px, ${(R * Math.sin(theta)).toFixed(2)}px, 0px) scale(${p.toFixed(4)}, ${(p * cos).toFixed(4)})` : 'scale(0)'
      const opacity = visible ? Math.pow(cos, fade).toFixed(3) : '0'
      for (const [nodes, lens] of [
        [reel.drum, false],
        [reel.lens, true],
      ] as const) {
        const node = nodes[slot]
        if (!node) continue
        if (reel.shown[slot + (lens ? NODES : 0)] !== text) {
          node.textContent = text
          reel.shown[slot + (lens ? NODES : 0)] = text
        }
        node.style.transform = transform
        node.style.opacity = lens ? (visible ? '1' : '0') : opacity
      }
    }
  }
}


export type ReelSegment = {
  label: string
  options: string[]
  value: number
  raw: number | null
  clear: () => void
  typeMinute?: (minute: number) => void
  choose: (index: number) => void
}

// H5 only. Bind one set of pointer, wheel and keyboard handlers to each column.
// Keep the DOM stable when a month changes length or an external preset changes.
export function mountDateReel(root:HTMLElement, segments:ReelSegment[]) {
  const reels = new Reels()
  const events = new AbortController()
  const { signal } = events
  const media = matchMedia('(prefers-reduced-motion:reduce)')
  const motion = () => { reels.reduced = media.matches }
  motion()
  media.addEventListener('change', motion, {signal})
  const columns = Array.from(root.querySelectorAll<HTMLElement>('[data-reel]'))
  const rowPx = DATE_REEL.drag
  let values = segments
  const resets = new Map<string, () => void>()
  reels.commit = (label, index) => values.find(s => s.label === label)?.choose(index)
  for (const [order,node] of columns.entries()) {
    const segment = segments[order]
    const type = segment.label
    const spec:Spec = {
      type, min:0, step:1, count:segment.options.length,
      cyclic:node.dataset.reel !== 'year', label:i => values[order].options[i] ?? '',
    }
    const at = segment.value
    const reel:Reel = {
      spec, pos:at, target:at, value:at, motion:'rest', spring:{ x:at,v:0 },
      pace:DATE_REEL.spring, rate:DATE_REEL.friction, wait:0, commit:false,
      wheelTarget:at, wheelIdle:0, drag:null, el:node, shown:[],
      drum:Array.from(node.querySelectorAll<HTMLElement>('[data-drum] > *')),
      lens:Array.from(node.querySelectorAll<HTMLElement>('[data-window] > *')),
    }
    reels.reels.set(type,reel)
    reels.draw(reel)
    for (const layer of node.querySelectorAll<HTMLElement>('[data-drum],[data-window]')) {
      layer.style.transition = fade(order)
    }
    resets.set(type, bindReelInput({
      columns, order, signal,
      labels: () => values[order].options,
      current: () => values[order].value,
      raw: () => values[order].raw,
      clear: () => values[order].clear(),
      typeMinute: n => values[order].typeMinute?.(n),
      turn(at, commit) {
        reels.keyAt = performance.now()
        const current = reel.target
        let distance = at - current
        if (spec.cyclic) {
          distance = mod(distance, spec.count)
          if (distance > spec.count / 2) distance -= spec.count
        }
        if (reel.motion !== 'drag') reels.settle(reel, current + distance)
        if (commit) reels.commit(type, at)
      }
    }))
    node.addEventListener('wheel', e => {
      e.preventDefault()
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * node.clientHeight : e.deltaY
      if (reel.motion !== 'wheel') {
        reel.wheelTarget = reel.motion === 'rest' ? reel.target : reel.pos
        reel.spring.x = reel.pos
      }
      reel.motion = 'wheel'
      reel.commit = true
      reel.wait = 0
      reel.wheelIdle = 0
      reel.wheelTarget += dy / DATE_REEL.wheel
      if (!spec.cyclic) reel.wheelTarget = Math.max(0, Math.min(spec.count - 1, reel.wheelTarget))
      reels.wake()
    }, {passive:false,signal})
    node.addEventListener('pointerdown', e => {
      if (e.button !== 0 || reel.drag || !e.isPrimary) return
      e.preventDefault()
      node.focus({preventScroll:true})
      node.setPointerCapture(e.pointerId)
      reel.spring.v = 0
      reel.motion = 'drag'
      reel.wait = 0
      reel.drag = { y0:e.clientY, pos0:reel.pos, samples:[{t:performance.now(),y:e.clientY}], moved:0, pointer:e.pointerId }
      node.dataset.dragging = ''
    }, {signal})
    node.addEventListener('pointermove', e => {
      const drag = reel.drag
      if (!drag || drag.pointer !== e.pointerId) return
    drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y0))
    drag.samples.push({ t: performance.now(), y: e.clientY })
    if (drag.samples.length > 8) drag.samples.shift()
    // One row per row of arc at the band: the drum's face moves with the finger.
    const raw = drag.pos0 - (e.clientY - drag.y0) / rowPx
    const { limit, resistance } = DATE_REEL.stretch
    const last = reel.spec.count - 1
    reel.pos = reel.spec.cyclic ? raw : raw < 0 ? -rubberBand(-raw, limit, resistance) : raw > last ? last + rubberBand(raw - last, limit, resistance) : raw
    reels.draw(reel)
    }, {signal})
    const finish = (e:PointerEvent) => {
      const drag = reel.drag
      if (!drag || drag.pointer !== e.pointerId) return
      reel.drag = null
      delete node.dataset.dragging
      if (e.type !== 'pointerup') {
        reels.settle(reel, reel.value ?? 0)
        return
      }
      // A tap off the band turns the entry that was tapped in.
      if (drag.moved < 4 && e.type === 'pointerup') {
        const box = node.getBoundingClientRect()
        const R = DATE_REEL.radius * DATE_REEL.row
        const y = Math.max(-1, Math.min(1, (e.clientY - (box.top + box.height / 2)) / R))
        const rows = Math.asin(y) / DATE_REEL.angle
        reels.settle(reel, reels.land(reel, reel.pos + rows), { commit: true })
        return
      }
      // The finger's speed over its last moves (60 ms), in entries a second: none if it had stopped.
      const now = performance.now()
      const recent = drag.samples.filter((s) => now - s.t < 60)
      const first = recent[0]
      const end = recent[recent.length - 1]
      const span = first && end ? (end.t - first.t) / 1000 : 0
      const v = span > 0.004 ? -((end.y - first.y) / rowPx) / span : 0
      reel.spring.v = v
      const past = !spec.cyclic && (reel.pos < 0 || reel.pos > spec.count - 1)
      if (!past && Math.abs(v) > 0.5) {
        // A flick glides on and slows by friction; it lands on the entry it reaches, and the glide is
        // reshaped a little so that it ends there exactly.
        const target = reels.land(reel, reel.pos + v / DATE_REEL.friction)
        const rate = v / (target - reel.pos)
        if (rate > 1 && rate < 8) {
          reel.target = target
          reel.rate = rate
          reel.motion = 'glide'
          reel.commit = true
          reel.wait = 0
          reels.wake()
          return
        }
        reels.settle(reel, target, { commit: true })
        reel.spring.v = v
        return
      }
      reels.settle(reel, reels.land(reel, reel.pos), { commit: true })
    }

    node.addEventListener('pointerup', finish, {signal})
    node.addEventListener('pointercancel', finish, {signal})
    node.addEventListener('lostpointercapture', finish, {signal})
  }
  function sync(next:ReelSegment[]) {
    const prior = values
    values = next
    const pace = performance.now() - reels.keyAt < 250 ? DATE_REEL.spring : DATE_REEL.set
    let order = 0
    for (const s of next) {
      const reel = reels.reels.get(s.label)
      if (!reel) continue
      const changed = reel.spec.count !== s.options.length
      reel.spec.count = s.options.length
      // When a month shortens, the new day list must show the clamped day
      // immediately. The old index can otherwise wrap to the start of the month.
      if (changed && reel.motion === 'rest') reel.pos = reel.target = reel.spring.x = s.value
      if (changed || reel.motion === 'rest') reels.draw(reel)
      if (s.raw === null) { reel.value = null; continue }
      const previous = prior.find(v => v.label === s.label)
      if (!changed && reel.value === s.value && previous?.raw === s.raw) continue
      if (s.raw === parseInt(s.options[s.value],10)) resets.get(s.label)?.()
      const want = s.value
      const current = reel.spec.cyclic ? mod(reel.target, reel.spec.count) : reel.target
      reel.value = s.value
      if (want === current) continue
      if (reel.motion === 'drag') continue
      let to = want
      if (reel.spec.cyclic) {
        const n = reel.spec.count
        let d = mod(want - current, n)
        if (d > n / 2) d -= n
        to = reel.target + d
      }
      reels.settle(reel, to, { wait: order * DATE_REEL.stagger, pace })
      order++
    }
  }
  let observer:IntersectionObserver | undefined
  if (!reels.reduced && typeof IntersectionObserver !== 'undefined') {
    root.dataset.reelIntro = ''
    observer = new IntersectionObserver(entries => {
      if (!entries.some(e=>e.isIntersecting)) return
      observer?.disconnect()
      let order = 0
      for (const reel of reels.reels.values()) {
        if (reel.motion !== 'rest' || reels.reduced) continue
        const { spec } = reel
        const to = reel.target
        let from = to - DATE_REEL.intro - order
        if (!spec.cyclic && from < 0) from = to + DATE_REEL.intro + order < spec.count ? to + DATE_REEL.intro + order : to === 0 ? Math.min(spec.count - 1, 1) : 0
        reel.pos = from
        reel.motion = 'glide'
        reel.rate = DATE_REEL.friction
        reel.wait = order * DATE_REEL.stagger + DATE_REEL.reveal.turn
        reel.commit = false
        reels.draw(reel)
        order++

      }
      delete root.dataset.reelIntro
      reels.wake()
    }, { threshold:.5 })
    observer.observe(root)
  }
  return { sync, remove:() => {
    observer?.disconnect()
    delete root.dataset.reelIntro
    events.abort()
    reels.stop()
  } }
}