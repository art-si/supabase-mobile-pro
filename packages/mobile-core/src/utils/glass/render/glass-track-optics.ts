// Switch, RangeSlider and Checkbox optics at eb79ea7. Copyright (c) 2026 Bilal Abdullah Gürşen.
// MIT, see vendor/liquid-glass/LICENSE. The same lens is used on H5 and APP.
import { pressedLens, sliderOptics } from '../../../vendor/liquid-glass/controls/glass/physics'
import type { GlassTokens } from '../../../vendor/liquid-glass/controls/glass/tokens'
import { restThumb, heldThumb, rangeGeometry } from '../models/glass-slider-model'
import { knob, travel, PRESS, stepSpring, type Spring } from '../models/glass-switch-model'

export function switchLens(position:number, press:number, scale:number, refraction:number) {
  const k = knob.h * scale / 120
  const o = sliderOptics
  const lens = pressedLens(press, knob, { w:knob.w * scale, h:knob.h * scale }, 1, {
    ...o, refraction, cornerRadius:999, restRefraction:o.restRefraction * k,
    bevelWidth:o.bevelWidth * k, shadowSoftness:o.shadowSoftness * k, shadowOffset:o.shadowOffset * k,
  })
  return { ...lens, x:105 + position * travel, y:80, stretchX:1, stretchY:1, shiftX:0,
    frostCenter:'#ffffff', frostEdge:'#e9ebef' }
}

export function rangeLens(fraction:number, press:number, stretch:number, length:number) {
  const lens = pressedLens(press, restThumb, heldThumb, 1,
    { ...sliderOptics, refraction:37, dispersion:.12, rimIntensity:.55, magnification:0 })
  const { x, stretchX, stretchY, shiftX } = rangeGeometry(fraction, press, stretch, length)
  return { ...lens, frostCenter:'#ffffff', frostEdge:'#e9ebef', x:80+x, y:80, stretchX, stretchY, shiftX }
}

export function stepCheck(fill:Spring, press:Spring, target:number, held:boolean, dt:number, reduced:boolean) {
  if (reduced) {
    fill.x = target
    press.x = held ? 1 : 0
    fill.v = press.v = 0
    return false
  }
  const moving = stepSpring(fill, target, 18, 1, dt)
  const swelling = stepSpring(press, held ? 1 : 0, PRESS.omega, PRESS.zeta, dt)
  return moving || swelling
}

// The Harmony Vapor bridge exposes roundRect but throws "Not implemented".
// Use the same closed path as hosts where the method is absent.
export function trackRect(ctx:CanvasRenderingContext2D, x:number, y:number, w:number, h:number, r:number) {
  ctx.beginPath()
  // #ifndef APP-HARMONY
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x,y,w,h,r)
    return
  }
  // #endif
  const half = Math.PI/2
  ctx.arc(x+r,y+r,r,Math.PI,3*half)
  ctx.arc(x+w-r,y+r,r,-half,0)
  ctx.arc(x+w-r,y+h-r,r,0,half)
  ctx.arc(x+r,y+h-r,r,half,Math.PI)
  ctx.closePath()
}

// The stroke is drawn under the refracting lens. Keep the same path length
// when animated dashes are unavailable by interpolating each segment.
function drawMark(bg:CanvasRenderingContext2D, p:number, box:number, cx:number, ink:string) {
  const first = Math.hypot(.19,.18), second = Math.hypot(.37,.4)
  const length = box * (first + second)
  const dashed = typeof bg.setLineDash === 'function' && 'lineDashOffset' in bg
  bg.strokeStyle = ink
  bg.lineWidth = box * .13
  bg.lineJoin = bg.lineCap = 'round'
  if (dashed) {
    bg.setLineDash([length,length])
    bg.lineDashOffset = length * (1-p)
  }
  bg.beginPath()
  bg.moveTo(cx-.27*box,cx+.02*box)
  if (dashed || p >= 1) {
    bg.lineTo(cx-.08*box,cx+.2*box)
    bg.lineTo(cx+.29*box,cx-.2*box)
  } else {
    const t = p * (first+second)
    const a = Math.min(1,t/first)
    bg.lineTo(cx+(-.27+.19*a)*box,cx+(.02+.18*a)*box)
    if (t>first) {
      const b = (t-first)/second
      bg.lineTo(cx+(-.08+.37*b)*box,cx+(.2-.4*b)*box)
    }
  }
  bg.stroke()
}

// Glass 4.0.5 caches this layer while the lens swells. Supply scalar values
// so changes to shape, ink or theme invalidate it even at a steady fill.
type CheckBox = { unit:number; radius:number; p:number; well:string; color:string; ink:string }
function drawCheckBox(bg:CanvasRenderingContext2D, { unit, radius, p, well, color, ink }:CheckBox):[number,number,number,number] {
  const start = 40 * unit, box = 100 * unit
  trackRect(bg,start,start,box,box,radius*unit)
  bg.fillStyle = well
  bg.fill()
  if (p>0) {
    bg.save()
    bg.globalAlpha = p
    bg.fillStyle = color
    bg.fill()
    if (p>.02) drawMark(bg,p,box,90*unit,ink)
    bg.restore()
  }
  return [start,start,start+box,start+box]
}

export function drawCheck(bg:CanvasRenderingContext2D, unit:number, p:number, press:number, square:boolean,
  tokens:GlassTokens, color:string, ink = '#fff',
  paint?:(painter:typeof drawCheckBox, values:CheckBox)=>void) {
  const radius = square ? 30 : 50
  const values = { unit, radius, p, well:tokens.well, color:color || tokens.accent, ink }
  if (paint) paint(drawCheckBox, values)
  else drawCheckBox(bg, values)
  return checkLens(press, square)
}

export function checkLens(press:number, square:boolean) {
  const radius = square ? 30 : 50
  const o = sliderOptics, k = 1.18
  const lens = pressedLens(press,{ w:120, h:120 },{ w:141.6, h:141.6 },0,{
    ...o, refraction:o.refraction*k, restRefraction:o.refraction*k*.55, cornerRadius:radius*1.416,
    bevelWidth:o.bevelWidth*k, shadowSoftness:o.shadowSoftness*k, shadowOffset:o.shadowOffset*k,
  })
  return { ...lens, radius:radius*lens.hy/50, x:90, y:90, stretchX:1, stretchY:1, shiftX:0 }
}
