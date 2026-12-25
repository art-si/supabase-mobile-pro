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
// RangeSlider.tsx at eb79ea7. The browser shader and Vapor views share
// the motion and lens geometry. Numbers below are in 32-unit track space.
import { stepSpring, PRESS, type Spring } from './glass-switch-model'

export const rangeUnit = 12 / 32
export const restThumb = { w:132, h:68 }
export const heldThumb = { w:245, h:120 }

export function stepRange(position:Spring, press:Spring, stretch:{ x:number },
  target:number, held:boolean, length:number, dt:number, reduced:boolean) {
  if (reduced) {
    position.x = target
    press.x = held ? 1 : 0
    position.v = press.v = stretch.x = 0
    return false
  }
  const moving = stepSpring(position, target, 30, 1, dt)
  const speed = position.v * length
  const squash = Math.max(-.04, Math.min(.04, speed * 9e-5))
  stretch.x += (squash - stretch.x) * Math.min(1, dt * 18)
  const swelling = stepSpring(press, held ? 1 : 0, PRESS.omega, PRESS.zeta, dt)
  return moving || swelling || Math.abs(stretch.x) > 1e-4
}

export function rangeGeometry(fraction:number, lift:number, stretch:number, length:number) {
  const p = Math.max(-.12, Math.min(1.15, lift))
  const clear = Math.min(1, Math.max(0, lift))
  const w = restThumb.w + (heldThumb.w - restThumb.w) * p
  const h = restThumb.h + (heldThumb.h - restThumb.h) * p
  const inset = Math.min(length / 2, w / 2 * (1 - .44 * clear))
  const x = Math.min(length - inset, Math.max(inset, fraction * length - 22 * clear))
  return { x, w, h, clear, stretchX:1 + Math.abs(stretch),
    stretchY:1 - Math.abs(stretch) * .45, shiftX:stretch * -60 }
}
