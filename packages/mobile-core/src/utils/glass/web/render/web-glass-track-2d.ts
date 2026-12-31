// Software track renderer for WebViews without WebGL2. Uses the same gesture,
// spring, drawing and optical parameters as the WebGL adapter.
import { LIGHT, stepSpring } from '../../../../vendor/liquid-glass/engine'
import type { LensState } from '../../../../vendor/liquid-glass/controls/glass/physics'
import type { GlassViewHandle, GlassViewSpec } from '../../../../vendor/liquid-glass/controls/glass/runtime'
import { glassTokens } from '../../../../vendor/liquid-glass/controls/glass/tokens'
import { paintTrackLens } from '../../render/glass-track-raster'

export function bindCanvasTrack(canvas: HTMLCanvasElement, spec: () => GlassViewSpec): GlassViewHandle & { stats(): { renders: number; ms: number } } {
  const ctx = canvas.getContext('2d',{ willReadFrequently:true })
  const layer = document.createElement('canvas')
  const track = layer.getContext('2d')
  const host = canvas.parentElement
  if (!host || !ctx || typeof ctx.roundRect !== 'function') throw Error('Canvas track unavailable')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const events = new AbortController()
  const options = { signal:events.signal, passive:true, capture:true }
  const light = { x:0, y:0, span:1, strength:0, aim:-Math.PI/2, mix:0 }
  const glow = { x:0, v:0 }
  let previous:LensState | undefined
  let pointer:number | undefined, key = false
  let contact: { id:number; x:number; y:number } | undefined
  let cursorX = 0, cursorY = 0, cursor = false
  let raf = 0, last = 0, renders = 0, ms = 0

  function invalidate() {
    if (!raf && !events.signal.aborted) raf = requestAnimationFrame(frame)
  }

  // A track tap can begin outside the glass. Keep checking the last
  // painted lens until it reaches the finger, then lock the light there.
  function illuminate(e:PointerEvent) {
    if (!LIGHT.on || pointer!==undefined || !e.isPrimary || !e.buttons ||
      !(e.target instanceof Node) || !host?.contains(e.target) ||
      host.closest(':disabled,[aria-disabled="true"],[data-disabled]')) return
    contact = { id:e.pointerId, x:e.clientX, y:e.clientY }
    invalidate()
  }
  function catchLight(unit:number) {
    if (!contact || !previous || previous.visible===false) return
    const rect = canvas.getBoundingClientRect()
    const x = (contact.x-rect.left)/unit-previous.x
    const y = (contact.y-rect.top)/unit-previous.y
    if (Math.abs(x)>previous.hx*previous.stretchX || Math.abs(y)>previous.hy*previous.stretchY) return
    pointer = contact.id
    contact = undefined
    light.x = x
    light.y = y
  }
  function lift(e:PointerEvent) {
    if (contact?.id===e.pointerId) contact = undefined
    if (pointer!==e.pointerId) return
    pointer = undefined
    invalidate()
  }
  host.addEventListener('pointerdown',illuminate,options)
  host.addEventListener('pointermove',illuminate,options)
  window.addEventListener('pointerup',lift,options)
  window.addEventListener('pointercancel',lift,options)
  window.addEventListener('pointermove',e=>{
    cursorX = e.clientX
    cursorY = e.clientY
    cursor = true
    invalidate()
  },options)
  document.documentElement.addEventListener('pointerleave',()=>{
    cursor = false
    invalidate()
  },options)
  window.addEventListener('keydown',e=>{
    if (!LIGHT.on || e.repeat || (e.key!==' ' && e.key!=='Enter') || !(e.target instanceof Node) ||
      !(host.contains(e.target) || e.target.contains(host)) || host.closest(':disabled,[aria-disabled="true"]')) return
    if (pointer===undefined) light.x = light.y = 0
    key = true
    invalidate()
  },options)
  function releaseKey() {
    if (!key) return
    key = false
    invalidate()
  }
  window.addEventListener('keyup',e=>{ if (e.key===' ' || e.key==='Enter') releaseKey() },options)
  window.addEventListener('focusout',releaseKey,options)
  window.addEventListener('blur',()=>{
    key = cursor = false
    contact = undefined
    pointer = undefined
    invalidate()
  },options)

  function frame(now:number) {
    raf = 0
    const start = performance.now()
    const view = spec()
    const { width:w, height:h, unit } = view
    if (!ctx || !track || !w || !h) return
    const dt = last ? Math.min((now-last)/1000,1/30) : 1/60
    const moving = view.step?.(dt,reduce.matches)
    const d = Math.min(devicePixelRatio || 1,2)
    if (canvas.width!==Math.round(d*w) || canvas.height!==Math.round(d*h)) {
      layer.width = canvas.width = Math.round(d*w)
      layer.height = canvas.height = Math.round(d*h)
    }
    const dark = canvas.dataset.theme==='dark'
    const theme = dark ? 'dark' : 'light'
    const colors = glassTokens[theme]
    ctx.setTransform(1,0,0,1,0,0)
    ctx.clearRect(0,0,canvas.width,canvas.height)
    track.setTransform(1,0,0,1,0,0)
    track.clearRect(0,0,layer.width,layer.height)
    track.setTransform(d,0,0,d,0,0)
    // All three track specs draw only into the background.
    catchLight(unit)
    const lens = previous = view.draw(track,ctx,colors,theme,(painter, values) => { painter(track, values) })
    ctx.drawImage(layer,0,0)
    const held = key || pointer!==undefined
    const target = held ? LIGHT.press : 0
    const mix = cursor && view.cursorLight ? 1 : 0
    let glowing = false
    if (reduce.matches) {
      glow.x = target
      glow.v = 0
      light.mix = mix
    } else {
      glowing = stepSpring(glow,target,{
        omega:2*Math.PI/(held ? LIGHT.rise : LIGHT.fade),
        zeta:held ? 1-LIGHT.riseBounce : 1,
      },dt)
      light.mix += (mix-light.mix)*Math.min(1,dt*6)
      if (Math.abs(light.mix-mix)<.002) light.mix = mix
    }
    if (light.mix) {
      const rect = canvas.getBoundingClientRect()
      const dx = cursorX-rect.left-lens.x*unit, dy = cursorY-rect.top-lens.y*unit
      if (Math.hypot(dx,dy)>.5) light.aim = Math.round(Math.atan2(dy,dx)*360/Math.PI)*Math.PI/360
    }
    light.span = Math.min(LIGHT.sizeMax,Math.max(LIGHT.sizeMin,LIGHT.size*2*Math.max(lens.hx,lens.hy)*unit))/unit
    light.strength = Math.min(1,Math.max(0,glow.x))*(dark ? LIGHT.strengthDark : LIGHT.strength)
    const surface = getComputedStyle(canvas).getPropertyValue('--glass-surface').trim()
    paintTrackLens(ctx,lens,unit*d,colors,surface,light)
    renders++
    ms += performance.now()-start
    last = moving || glowing || light.mix!==mix ? now : 0
    if (last) invalidate()
  }
  return {
    invalidate,
    dispose() {
      events.abort()
      cancelAnimationFrame(raf)
    },
    stats:()=>({renders,ms}),
  }
}
