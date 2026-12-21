// Port of Switch, Checkbox and RangeSlider from bilalgursen/liquid-glass.
// Copyright (c) 2026 Bilal Abdullah Gürşen. MIT, see vendor/liquid-glass/LICENSE.
import { drawTrack, roundRect, scaleOptics } from './vendor/liquid-glass/controls/glass/draw'
import { PRESS, pressedLens, saturate, sliderOptics, stepSpring } from './vendor/liquid-glass/controls/glass/physics'
import { getGlassRuntime, type GlassViewHandle, type GlassViewSpec } from './vendor/liquid-glass/controls/glass/runtime'

import { bindCanvasTrack } from './web-glass-track-2d'
import { knob, stepSwitch, switchGesture, travel } from './glass-switch-model'

const cap = scaleOptics(sliderOptics, 1.18)
const white = { frostCenter: '#ffffff', frostEdge: '#e9ebef' }
type Gesture = { id:number; input: ReturnType<typeof switchGesture> }

export function bindTrack(host: HTMLElement, commit?: (checked: boolean) => void) {
  const slider = host.classList.contains('glass-range')
  const check = host.classList.contains('mobile-checkbox__indicator')
  const control = host.closest<HTMLElement>('[role="switch"],[role="checkbox"]') || host
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'pointer-events:none;position:absolute;z-index:2;max-width:none'
  const events = new AbortController()
  const opts = { signal: events.signal }
  const press = { x: 0, v: 0 }
  const position = { x: 0, v: 0 }
  let handle: GlassViewHandle | undefined
  let width = 0, height = 0, unit = 1, target = 0, held = false, accent = ''
  let gesture: Gesture | undefined
  let scale = 1.55, refraction = 26, bounce = .3
  let dragged: number | undefined
  let stretch = 0, canvasWidth = 0, canvasHeight = 0
  const spec = (): GlassViewSpec => ({
    width: canvasWidth, height: canvasHeight, unit, cursorLight: true,
    step(dt, reduced) {
      if (commit) return stepSwitch(position, press, target, held, dragged, bounce, dt, reduced)
      const goal = target
      if (reduced) {
        position.x = goal
        position.v = press.v = stretch = 0
        press.x = held ? 1 : 0
        return false
      }
      const moving = stepSpring(position, goal, check ? 18 : 30, 1, dt)
      const swelling = stepSpring(press, held ? 1 : 0, PRESS.omega, PRESS.zeta, dt)
      if (slider) {
        const speed = position.v * width / unit
        stretch += (Math.max(-.04, Math.min(.04, speed * 9e-5)) - stretch) * Math.min(1, dt * 18)
      }
      return moving || swelling || Math.abs(stretch) > 1e-4
    },
    draw(bg, _fg, tokens) {
      const p = saturate(position.x)
      const color = accent || tokens.accent
      if (check) {
        const box = unit * 100
        const cx = unit * 90
        const radius = host.querySelector('.mobile-checkbox__square') ? 30 : 50
        roundRect(bg, 40 * unit, 40 * unit, box, box, radius * unit)
        bg.fillStyle = tokens.well
        bg.fill()
        if (p > .02) {
          bg.save()
          bg.globalAlpha = p
          bg.fillStyle = color
          bg.fill()
          bg.strokeStyle = '#fff'
          bg.lineWidth = box * .13
          bg.lineJoin = bg.lineCap = 'round'
          const length = box * (Math.hypot(.19, .18) + Math.hypot(.37, .4))
          bg.setLineDash([length, length])
          bg.lineDashOffset = length * (1 - p)
          bg.beginPath()
          bg.moveTo(cx - .27 * box, cx + .02 * box)
          bg.lineTo(cx - .08 * box, cx + .2 * box)
          bg.lineTo(cx + .29 * box, cx - .2 * box)
          bg.stroke()
          bg.restore()
        }
        const lens = pressedLens(press.x, { w:120, h:120 }, { w:141.6, h:141.6 }, 0,
          { ...cap, restRefraction: cap.refraction * .55, cornerRadius: radius * 1.416 })
        return { ...lens, radius: radius * lens.hy / 50, x:90, y:90, stretchX:1, stretchY:1, shiftX:0 }
      }
      if (slider) {
        const length = width / unit
        const lens = pressedLens(press.x, { w:132, h:68 }, { w:245, h:120 }, 1,
          { ...sliderOptics, refraction:37, dispersion:.12, rimIntensity:.55, magnification:0 })
        const pc = saturate(press.x)
        const inset = lens.hx * (1 - .44 * pc)
        const x = Math.min(length - inset, Math.max(inset, position.x * length - 22 * pc))
        drawTrack(bg, { x:80 * unit, y:80 * unit, length:width, height:32 * unit,
          fillEnd:80 * unit + position.x * width, track:tokens.track, accent:color })
        return { ...lens, ...white, x:80 + x, y:80, stretchX:1 + Math.abs(stretch),
          stretchY:1 - Math.abs(stretch) * .45, shiftX:stretch * -60 }
      }
      drawTrack(bg, { x:60 * unit, y:80 * unit, length:137 * unit, height:60 * unit,
        fillEnd:197 * unit, fillOpacity:p, track:tokens.track, accent:color })
      const toggleOptics = { ...scaleOptics(sliderOptics, knob.h * scale / 120), refraction, cornerRadius:999 }
      const lens = pressedLens(press.x, knob, { w:knob.w * scale, h:knob.h * scale }, 1, toggleOptics)
      return { ...lens, ...white, x:105 + position.x * travel, y:80, stretchX:1, stretchY:1, shiftX:0 }
    },
  })
  function refresh() {
    if (!host.clientWidth || !host.clientHeight) return
    width = host.clientWidth
    height = host.clientHeight
    unit = slider ? 12 / 32 : check ? Math.min(width,height) / 100 : height / 60
    canvasWidth = slider ? width + 160 * unit : (check ? 180 : 257) * unit
    canvasHeight = (slider ? 300 : check ? 260 : 240) * unit
    const left = -(slider ? 80 : check ? 40 : 60) * unit
    const top = slider ? height / 2 - 80 * unit : -(check ? 40 : 50) * unit
    Object.assign(canvas.style, { left:left + 'px', top:top + 'px', width:canvasWidth + 'px', height:canvasHeight + 'px' })
    const style = getComputedStyle(host)
    const dark = host.closest('.mobile-appearance-dark,.mobile-appearance-light')?.classList.contains('mobile-appearance-dark')
    canvas.dataset.theme = dark ? 'dark' : 'light'
    accent = style.getPropertyValue('--glass-checked').trim() || style.getPropertyValue('--mobile-workspace-accent').trim()
    if (commit) {
      scale = Number(host.dataset.lensScale ?? 1.55)
      refraction = Number(host.dataset.refraction ?? 26)
      bounce = Number(host.dataset.knobBounce ?? .3)
    }
    target = slider ? Number(host.dataset.fraction || 0) : Number(control.getAttribute('aria-checked') === 'true')
    if (!handle) position.x = target
    handle?.invalidate()
  }
  function cancel() {
    gesture = undefined
    dragged = undefined
    held = false
    handle?.invalidate()
  }
  const surface = commit ? host : control
  const localX = (event:PointerEvent) => event.clientX - surface.getBoundingClientRect().left
  surface.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || gesture || control.matches('[aria-disabled="true"],:disabled')) return
    if (commit) surface.setPointerCapture(e.pointerId)
    held = true
    gesture = { id:e.pointerId, input:switchGesture(localX(e), e.timeStamp, target === 1) }
    handle?.invalidate()
  }, opts)
  if (commit) {
    // Own pointer completion once. Leave keyboard and label activation to Vue.
    surface.addEventListener('click', e => { if (e.detail) e.stopPropagation() }, opts)
    surface.addEventListener('pointermove', e => {
      if (gesture?.id !== e.pointerId) return
      dragged = gesture.input.move(localX(e), e.timeStamp, unit)
      handle?.invalidate()
    }, opts)
    surface.addEventListener('lostpointercapture', e => { if (gesture?.id === e.pointerId) cancel() }, opts)
  }
  window.addEventListener('pointerup', e => {
    if (gesture?.id !== e.pointerId) return
    const next = commit && gesture.input.finish(localX(e), e.timeStamp)
    cancel()
    if (next !== undefined && !control.matches('[aria-disabled="true"],:disabled')) commit?.(next)
  }, opts)
  window.addEventListener('pointercancel', e => { if (gesture?.id === e.pointerId) cancel() }, opts)
  window.addEventListener('blur', cancel, opts)
  const changes = new MutationObserver(refresh)
  const resize = new ResizeObserver(refresh)
  changes.observe(control, { attributes:true, attributeFilter:['aria-checked','data-fraction','style'] })
  const root = host.closest('.mobile-workspace')
  if (commit) changes.observe(host, {attributes:true, attributeFilter:['style','data-lens-scale','data-refraction','data-knob-bounce']})
  if (commit && root) changes.observe(root, { attributes:true, attributeFilter:['class','style'] })
  resize.observe(host)
  refresh()
  host.append(canvas)
  void getGlassRuntime().then(runtime => runtime.createView(canvas, spec)).then(view => {
    canvas.dataset.renderer = 'webgl2'
    return view
  }).catch(() => {
    if (events.signal.aborted) return
    canvas.dataset.renderer = 'canvas2d'
    return bindCanvasTrack(canvas, spec)
  }).then(view => {
    if (!view) return
    if (events.signal.aborted) return view.dispose()
    handle = view
    host.dataset.glassTrack = ''
    refresh()
  }).catch(() => { canvas.remove() })
  return { refresh, remove() {
    events.abort()
    resize.disconnect()
    changes.disconnect()
    handle?.dispose()
    canvas.remove()
    delete host.dataset.glassTrack
  } }
}
