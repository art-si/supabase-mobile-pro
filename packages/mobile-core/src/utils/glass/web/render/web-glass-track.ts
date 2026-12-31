// Port of Switch, Checkbox and RangeSlider from bilalgursen/liquid-glass.
// Copyright (c) 2026 Bilal Abdullah Gürşen. MIT, see vendor/liquid-glass/LICENSE.
import { drawTrack } from '../../../../vendor/liquid-glass/controls/glass/draw'
import { saturate } from '../../../../vendor/liquid-glass/controls/glass/physics'
import { getGlassRuntime, type GlassViewHandle, type GlassViewSpec } from '../../../../vendor/liquid-glass/controls/glass/runtime'

import { bindCanvasTrack } from './web-glass-track-2d'
import { rangeUnit, stepRange } from '../../models/glass-slider-model'
import { switchLens, rangeLens, stepCheck, drawCheck } from '../../render/glass-track-optics'
import { stepSwitch, switchGesture } from '../../models/glass-switch-model'

type Gesture = { id:number; input: ReturnType<typeof switchGesture> }

export function bindTrack(host: HTMLElement, commit?: (checked: boolean) => void) {
  const slider = host.classList.contains('glass-range')
  const selection = host.classList.contains('mobile-selection-mark--multiple')
  const check = selection || host.classList.contains('mobile-checkbox__indicator')
  const control = host.closest<HTMLElement>('[role="switch"],[role="checkbox"],[aria-pressed]') || host
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'pointer-events:none;position:absolute;z-index:2;max-width:none'
  const events = new AbortController()
  const opts = { signal: events.signal }
  const press = { x: 0, v: 0 }
  const position = { x: 0, v: 0 }
  let handle: GlassViewHandle | undefined
  let width = 0, height = 0, unit = 1, target = 0, held = false, accent = '', checkInk = ''
  let gesture: Gesture | undefined
  let scale = 1.55, refraction = 26, bounce = .3
  let dragged: number | undefined
  const stretch = { x:0 }
  let canvasWidth = 0, canvasHeight = 0
  const spec = (): GlassViewSpec => ({
    width: canvasWidth, height: canvasHeight, unit, cursorLight: true,
    step(dt, reduced) {
      if (commit) return stepSwitch(position, press, target, held, dragged, bounce, dt, reduced)
      if (slider) return stepRange(position, press, stretch, target, held, width / unit, dt, reduced)
      return stepCheck(position, press, target, held, dt, reduced)
    },
    draw(bg, _fg, tokens, _theme, paint) {
      const p = saturate(position.x)
      const color = accent || tokens.accent
      if (check) return drawCheck(bg,unit,p,press.x,host.dataset.checkShape === 'square',tokens,color,checkInk,paint)
      if (slider) {
        paint(drawTrack, { x:80 * unit, y:80 * unit, length:width, height:32 * unit,
          fillEnd:80 * unit + position.x * width, track:tokens.track, accent:color })
        return rangeLens(position.x,press.x,stretch.x,width/unit)
      }
      paint(drawTrack, { x:60 * unit, y:80 * unit, length:137 * unit, height:60 * unit,
        fillEnd:197 * unit, fillOpacity:p, track:tokens.track, accent:color })
      return switchLens(position.x,press.x,scale,refraction)
    },
  })
  function refresh() {
    if (gesture && control.matches('[aria-disabled="true"],:disabled')) cancel()
    if (!host.clientWidth || !host.clientHeight) return
    width = host.clientWidth
    height = slider ? host.getBoundingClientRect().height : host.clientHeight
    unit = slider ? rangeUnit : check ? Math.min(width,height) / 100 : height / 60
    canvasWidth = slider ? width + 160 * unit : (check ? 180 : 257) * unit
    canvasHeight = (slider ? 300 : check ? 260 : 240) * unit
    const left = -(slider ? 80 : check ? 40 : 60) * unit
    const top = slider ? height / 2 - 80 * unit : -(check ? 40 : 50) * unit
    Object.assign(canvas.style, { left:left + 'px', top:top + 'px', width:canvasWidth + 'px', height:canvasHeight + 'px' })
    const style = getComputedStyle(host)
    const dark = host.closest('.mobile-appearance-dark,.mobile-appearance-light')?.classList.contains('mobile-appearance-dark') ?? getComputedStyle(host).colorScheme === 'dark'
    canvas.dataset.theme = dark ? 'dark' : 'light'
    const custom = style.getPropertyValue('--glass-checked').trim()
    accent = custom || style.getPropertyValue('--mobile-workspace-accent').trim()
    if (check) checkInk = (!custom && style.getPropertyValue('--mobile-workspace-on-accent').trim()) || '#fff'
    if (commit) {
      scale = Number(host.dataset.lensScale ?? 1.55)
      refraction = Number(host.dataset.refraction ?? 26)
      bounce = Number(host.dataset.knobBounce ?? .3)
    }
    target = slider ? Number(host.dataset.fraction || 0) : Number(selection ? host.classList.contains('mobile-selection-mark--selected') : control.getAttribute('aria-checked') === 'true')
    if (!handle) position.x = target
    handle?.invalidate()
  }
  // The upstream WebGL runtime already wakes on pointer input. Invalidating
  // an unchanged value also redraws the geometry, which makes a reduced-motion
  // press jump to full size instead of simply lighting the resting lens.
  function onPointerInput() {
    if (canvas.dataset.renderer === 'canvas2d') handle?.invalidate()
  }
  function cancel() {
    gesture = undefined
    dragged = undefined
    held = false
    onPointerInput()
  }
  function interrupt() {
    if (!gesture) return
    cancel()
    // Unlike a normal release, loss of focus may not schedule a pointer frame.
    handle?.invalidate()
  }
  const indicatorPress = check && host.dataset.reactActivation === 'indicator'
  const surface = commit || indicatorPress ? host : control
  const localX = (event:PointerEvent) => event.clientX - surface.getBoundingClientRect().left
  surface.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || gesture || control.matches('[aria-disabled="true"],:disabled')) return
    if (commit) surface.setPointerCapture(e.pointerId)
    held = true
    gesture = { id:e.pointerId, input:switchGesture(localX(e), e.timeStamp, target === 1) }
    onPointerInput()
  }, opts)
  if (indicatorPress) {
    // In React the label is outside the checkbox. Only pressing that label
    // leaves the focused box until the click transfers focus back. Pressing
    // the box itself preserves the browser's existing :focus-visible state.
    const onLabel = (event: MouseEvent) => event.button === 0 && event.target instanceof Node &&
      !host.contains(event.target) && !control.matches('[aria-disabled="true"],:disabled')
    // Let the browser see a real pointer focus before the label transfers
    // it back. Blurring and refocusing the row in script alone inherits the
    // previous keyboard ring in Chromium. The label is never a tab stop.
    const label = host.nextElementSibling
    const takesFocus = label instanceof HTMLElement && !label.hasAttribute('tabindex')
    if (takesFocus) {
      label.tabIndex = -1
      events.signal.addEventListener('abort', () => label.removeAttribute('tabindex'), { once:true })
    }
    control.addEventListener('click', e => {
      if (e.detail && onLabel(e)) control.focus({ preventScroll:true })
    }, opts)
    surface.addEventListener('pointerleave', e => { if (gesture?.id === e.pointerId) interrupt() }, opts)
  }
  if (commit) {
    // Own pointer completion once. Leave keyboard and label activation to Vue.
    surface.addEventListener('click', e => { if (e.detail) e.stopPropagation() }, opts)
    surface.addEventListener('pointermove', e => {
      if (gesture?.id !== e.pointerId) return
      dragged = gesture.input.move(localX(e), e.timeStamp, unit)
      onPointerInput()
    }, opts)
  }
  surface.addEventListener('lostpointercapture', e => { if (gesture?.id === e.pointerId) interrupt() }, opts)
  window.addEventListener('pointerup', e => {
    if (gesture?.id !== e.pointerId) return
    const next = commit && gesture.input.finish(localX(e), e.timeStamp)
    cancel()
    if (next !== undefined && !control.matches('[aria-disabled="true"],:disabled')) commit?.(next)
  }, opts)
  window.addEventListener('pointercancel', e => { if (gesture?.id === e.pointerId) interrupt() }, opts)
  window.addEventListener('blur', interrupt, opts)
  const changes = new MutationObserver(refresh)
  const resize = new ResizeObserver(refresh)
  changes.observe(control, { attributes:true, attributeFilter:['aria-checked','aria-disabled','disabled','data-fraction','style'] })
  if (selection && host !== control) changes.observe(host, {attributes:true, attributeFilter:['class']})
  if (check && !selection) changes.observe(host, {attributes:true, attributeFilter:['data-check-shape','style']})
  const root = host.closest('.mobile-workspace, .mobile-sheet--vue')
  if (commit) changes.observe(host, {attributes:true, attributeFilter:['style','data-lens-scale','data-refraction','data-knob-bounce']})
  if ((slider || commit || check) && root) changes.observe(root, { attributes:true, attributeFilter:['class','style'] })
  resize.observe(host)
  refresh()
  function remove() {
    events.abort()
    resize.disconnect()
    changes.disconnect()
    handle?.dispose()
    canvas.remove()
    delete host.dataset.glassTrack
  }
  if (commit && host.dataset.reactActivation === 'solid') return { refresh, remove }
  host.append(canvas)
  void getGlassRuntime(spec()).then(runtime => runtime.createView(canvas, spec, gone => { canvas.hidden = gone })).then(view => {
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
  return { refresh, remove }
}
