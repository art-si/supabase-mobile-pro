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
// Pure damped spring from controls/glass/physics.ts at eb79ea7. Native targets
// do not include the browser runtime. audit-mobile-glass-source checks this copy.
export type Spring = { x: number; v: number }

/** Damped spring toward `target` (omega = speed, zeta = damping ratio; 1 = critical). */
export function stepSpring(s: Spring, target: number, omega: number, zeta: number, dt: number) {
  const d = s.x - target
  if (zeta > 0.9995) {
    const b = s.v + omega * d
    const e = Math.exp(-omega * dt)
    s.x = target + (d + b * dt) * e
    s.v = (s.v - omega * b * dt) * e
  } else {
    const wd = omega * Math.sqrt(1 - zeta * zeta)
    const b = (s.v + zeta * omega * d) / wd
    const e = Math.exp(-zeta * omega * dt)
    const cos = Math.cos(wd * dt)
    const sin = Math.sin(wd * dt)
    const x = (d * cos + b * sin) * e
    s.x = target + x
    s.v = e * wd * (b * cos - d * sin) - zeta * omega * x
  }
  const settled = Math.abs(s.x - target) < 5e-4 * Math.max(1, Math.abs(target)) && Math.abs(s.v) < 0.005
  if (settled) {
    s.x = target
    s.v = 0
  }
  return !settled
}

/** The slider's press spring: pressSpeed 16, pressBounce 0.4. */
export const PRESS = { omega: 16, zeta: 0.6 }

// Shared by the WebGL control, Android and HarmonyOS. All coordinates in
// Switch.tsx are expressed relative to a track that is 60 design units high.
export const trackWidth = 137
export const trackHeight = 60
export const knob = { w:81, h:51 }
export const inset = (trackHeight - knob.h) / 2
export const travel = trackWidth - knob.w - 2 * inset
export const heights = { sm:22, md:28, lg:36 }

export type SwitchFinger = { identifier?:number; clientX:number; clientY:number }

// Native touch lists can be reordered as fingers land and lift. Only the
// initiating finger owns the drag. On renderers without IDs keep single touch.
export function switchFinger(touches:ArrayLike<SwitchFinger>, id:number | undefined) {
  if (id === undefined) return touches.length === 1 ? touches[0] : undefined
  for (let i=0; i<touches.length; i++) {
    if (touches[i].identifier === id) return touches[i]
  }
  return undefined
}

export function switchGesture(x:number, t:number, on:boolean) {
  const trail = [{x,t}]
  let dragged:number | undefined
  return {
    move(local:number, time:number, unit:number) {
      trail.push({ x:local, t:time })
      while (trail.length > 2 && time - trail[0].t > 80) trail.shift()
      const dx = local - x
      if (dragged === undefined && Math.abs(dx) < 3) return undefined
      dragged = Math.min(1,Math.max(0, Number(on) + dx / (travel * unit)))
      return dragged
    },
    finish(local:number, time:number) {
      if (dragged === undefined) return !on
      const span = time - trail[0].t
      const speed = span > 0 && span <= 160 ? (local - trail[0].x) / span : 0
      return Math.abs(speed) >= .11 ? speed > 0 : dragged > .5
    },
  }
}

export function stepSwitch(position:Spring, press:Spring, target:number, down:boolean, dragged:number | undefined,
  bounce:number, dt:number, reduced:boolean) {
  const goal = dragged ?? target
  if (reduced) {
    position.x = goal
    // The upstream reduced-motion runtime relights the resting lens on
    // contact without redrawing its geometry. Software canvases repaint
    // every frame, so explicitly keep the same size there as well.
    press.x = 0
    position.v = press.v = 0
    return false
  }
  const travelling = dragged === undefined && Math.abs(position.x - goal) > .08
  const moving = dragged !== undefined ? stepSpring(position, goal, 40, 1, dt) : stepSpring(position, goal, 15, 1 - bounce, dt)
  const swelling = stepSpring(press, down || travelling ? 1 : 0, PRESS.omega, PRESS.zeta, dt)
  return moving || swelling
}
