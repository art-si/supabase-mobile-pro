// H5 equivalent of GlassCarousel's Arrives and the single GlassLayer bud.
// MIT © 2026 Bilal Abdullah Gürşen. See vendor/liquid-glass/LICENSE.
import { BUD, lerp, smooth, SPRINGS, stepSpring } from '../../../../vendor/liquid-glass/engine'
import { CAROUSEL } from '../../../../vendor/liquid-glass/glass-carousel'

const seen = new WeakSet<HTMLElement>()
const clamp = (v:number) => Math.min(1,Math.max(0,v))
const settled = (s:{x:number;v:number},at:number) => Math.abs(s.x-at)<.002 && Math.abs(s.v)<.02

export function carouselArrival(host:HTMLElement, wake:()=>void, awaiting:()=>boolean) {
  const row = host.parentElement
  if (!row || seen.has(row) || typeof IntersectionObserver === 'undefined') return
  const arrows = row.classList.contains('glass-carousel__arrows')
  const bodyHost = arrows ? row.lastElementChild === host : host.classList.contains('glass-carousel__dots')
  if (!bodyHost || host.getAttribute('aria-disabled') === 'true' || row.contains(document.activeElement)) return
  const previous = host.previousElementSibling
  const bud = previous instanceof HTMLElement && previous.classList.contains('glass-carousel__play') ? previous : null
  const vertical = !!host.closest('.glass-carousel--vertical')
  const { rise, spring, part, icon } = CAROUSEL.arrive
  const up={x:1,v:0},body={x:0,v:0},out={x:0,v:0}
  let waited=0, started=false, parted=false, done=false, elapsed=0, rested=0
  let reach=0, diameter=0
  let pressed: number | undefined
  let resumeTimer: number | undefined
  const events = new AbortController()
  const observer = new IntersectionObserver(entries=>{
    if (done || !entries.some(entry=>entry.isIntersecting)) return
    started=true
    row.style.translate='0 '+rise+'px'
    observer.disconnect()
    wake()
  },{threshold:.6})
  function finish() {
    if (done || !row) return
    done=true
    if (started || row.isConnected) seen.add(row)
    observer.disconnect()
    events.abort()
    window.clearTimeout(resumeTimer)
    row.style.removeProperty('translate')
    row.style.removeProperty('opacity')
    row.removeAttribute('data-glass-carousel-arriving')
    bud?.removeAttribute('data-carousel-bud')
    bud?.style.removeProperty('--bud-icon')
    bud?.style.removeProperty('--bud-scale')
    bud?.style.removeProperty('--bud-blur')
    wake()
  }
  // A narrow vertical tab can move by more than its own height between
  // pointerdown and click. Freeze its hit box until the browser resolves the
  // click. If a scroll cancels it, continue without synthesizing a selection.
  const listen = {capture:true, signal:events.signal}
  row.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return
    window.clearTimeout(resumeTimer)
    pressed = event.pointerId
  }, listen)
  function resume() {
    pressed = undefined
    if (!done) wake()
  }
  window.addEventListener('pointerup', event => {
    if (event.pointerId === pressed) resumeTimer = window.setTimeout(resume, 350)
  }, listen)
  window.addEventListener('pointercancel', event => {
    if (event.pointerId === pressed) resume()
  }, listen)
  // Capturing a descendant's blur here would resume between touchend and
  // focusin, moving the tab before the browser resolves its click target.
  window.addEventListener('blur', resume, {signal:events.signal})
  row.addEventListener('click', finish, listen)
  row.addEventListener('focusin', () => { if (pressed === undefined) finish() }, listen)
  row.setAttribute('data-glass-carousel-arriving','')
  row.style.opacity='0'
  bud?.setAttribute('data-carousel-bud','')
  observer.observe(row)
  function measure() {
    if (!bud || done) return
    const b=bud.getBoundingClientRect(), h=host.getBoundingClientRect()
    diameter=vertical ? b.height : b.width
    reach=vertical ? h.top-b.top : h.left-b.left
  }
  function step(dt:number,still:boolean) {
    if (done || !row) return false
    if (still || !row.isConnected || (bud && bud.parentElement !== row) || host.getAttribute('aria-disabled') === 'true') {
      finish()
      return false
    }
    if (!started || pressed !== undefined) return false
    // Keep the play button joined until its glass is ready, as in GlassCarousel.Arrives.
    if (waited < 5 && awaiting()) {
      waited += dt
      return true
    }
    waited = 5
    stepSpring(up,0,spring,dt)
    row.style.translate='0 '+(up.x*rise).toFixed(2)+'px'
    row.style.opacity=clamp((1-up.x)/.6).toFixed(3)
    if (parted && bud) {
      elapsed+=dt
      stepSpring(body,1,SPRINGS.budBody,dt)
      if (elapsed >= BUD.wait) stepSpring(out,1,SPRINGS.budOut,dt)
      const visible=clamp((out.x-icon.from)/(icon.to-icon.from))
      bud.style.setProperty('--bud-icon',visible.toFixed(3))
      bud.style.setProperty('--bud-scale',lerp(icon.scale,1,visible).toFixed(3))
      bud.style.setProperty('--bud-blur',((1-visible)*icon.blur).toFixed(2)+'px')
    }
    // Arrives publishes the new stage after the current frame. The lens
    // starts to split on the following frame.
    if (!parted && Math.abs(up.x)<part) parted=true
    rested=settled(up,0) && (!bud || (settled(body,1)&&settled(out,1))) ? rested+dt : 0
    if (rested >= .1) finish()
    return true
  }
  function geometry(width:number,height:number) {
    if (done || !bud || reach<=0 || diameter<=0) return
    const stretch=reach*(1-Math.max(0,Math.min(1.2,body.x)))
    const rise=vertical ? stretch : 0
    const aside=vertical ? 0 : stretch
    const d=Math.min(out.x,1+BUD.overshoot)
    const r=diameter/2*lerp(BUD.seed,1,smooth(0,BUD.grown,d))
    const k=diameter*BUD.softness*smooth(0,.15,d)*(1-smooth(.8,1,d))
    const centre=diameter/2-reach
    return { left:vertical ? 0 : reach, top:vertical ? reach : 0, aside, rise,
      droplets:d<=.001 ? undefined : [{x:vertical ? 0 : centre-width/2, y:vertical ? centre-height/2+rise/2 : 0,r,k}] }
  }
  return {measure,step,geometry,dispose:finish}
}
