import { carouselGlide } from '../../motion/glass-carousel-motion'
import { CAROUSEL, createBend } from '../../../../vendor/liquid-glass/glass-carousel'

// Only the non-sensitive gallery opts in. The texture contains the slide items,
// never the surrounding page. uni-swiper owns drag, snapping and current index.
export function bindCarousel(frame:HTMLElement) {
  const viewport = frame.querySelector<HTMLElement>('.glass-carousel__window')
  if (!viewport || viewport.querySelector('input,textarea,video,[contenteditable]')) return
  const canvases = [0,1].map(() => {
    const canvas = document.createElement('canvas')
    canvas.className = 'mobile-carousel-edge'
    canvas.setAttribute('aria-hidden','true')
    return canvas
  })
  let raf = 0
  let deadline = 0
  let removed = false
  const vertical = frame.classList.contains('glass-carousel--vertical')
  function tick() {
    if (removed) return
    deadline = performance.now() + CAROUSEL.watch
    if (!raf) raf = requestAnimationFrame(draw)
  }
  const edges = createBend(frame,viewport,canvases,() => ({bend:CAROUSEL.bend,soft:null}),tick,vertical)
  if (edges) frame.append(...canvases)
  frame.setAttribute('data-glass-carousel-glide','')
  const glide = carouselGlide(CAROUSEL.glide)
  let held = false
  let dragged = false
  let from = 0
  function contact(e:TouchEvent) {
    const finger = e.touches[0]
    held = !!finger
    if (finger) {
      const axis = vertical ? finger.clientY : finger.clientX
      if (e.type==='touchstart') {
        from = axis
        dragged = false
      } else if (Math.abs(axis-from)>CAROUSEL.slop) dragged = true
    }
    tick()
  }
  const touchEvents = ['touchstart','touchmove','touchend','touchcancel'] as const
  touchEvents.forEach(name => viewport.addEventListener(name,contact,{capture:true,passive:true}))
  function down(e:PointerEvent) {
    if (!e.isPrimary || e.pointerType==='touch') return
    held = true
    dragged = false
    from = vertical ? e.clientY : e.clientX
    tick()
  }
  function move(e:PointerEvent) {
    if (held && e.pointerType!=='touch' && e.isPrimary && Math.abs((vertical ? e.clientY : e.clientX)-from)>CAROUSEL.slop) dragged = true
  }
  function up(e:PointerEvent) {
    if (!held || !e.isPrimary || e.pointerType==='touch') return
    held = false
    if (e.type==='pointercancel') dragged = true
    tick()
  }
  viewport.addEventListener('pointerdown',down,true)
  viewport.addEventListener('pointermove',move,true)
  window.addEventListener('pointerup',up,true)
  window.addEventListener('pointercancel',up,true)
  function draw() {
    raf = 0
    if (removed || !viewport) return
    const items = Array.from(viewport.querySelectorAll<HTMLElement>('.glass-carousel__item'))
    if (!items.length) return
    const box = viewport.getBoundingClientRect()
    const rects = items.map(item => item.getBoundingClientRect())
    const faces = items.map(item => item.firstElementChild as HTMLElement)
    const selected = faces.findIndex(face => face.classList.contains('glass-carousel__face--current'))
    const offsets = rects.map(r => vertical
      ? r.top + r.height/2 - box.top - box.height/2
      : r.left + r.width/2 - box.left - box.width/2)
    const by = glide.frame(performance.now(),offsets,selected,held,dragged)
    const translate = by ? (vertical ? '0 '+by.toFixed(2)+'px' : by.toFixed(2)+'px 0') : ''
    const stride = items[0].parentElement!.getBoundingClientRect()
    const step = Math.max(1,vertical ? stride.height : stride.width)
    const slides = rects.map(({left:x,top:y,width:w,height:h},i) => {
      const far = Math.min(1,Math.abs(offsets[i]+by)/step)
      const scale = 1 - (1 - CAROUSEL.scale)*far
      const opacity = 1 - (1 - CAROUSEL.dim)*far
      const face = faces[i]
      face.style.scale = scale.toFixed(4)
      face.style.opacity = opacity.toFixed(4)
      if (face.style.translate !== translate) face.style.translate = translate
      return { x:vertical ? x : x+by, y:vertical ? y+by : y, w,h,scale,opacity }
    })
    edges?.draw(items,slides)
    if (!held) dragged = false
    if (performance.now() < deadline || (!held && glide.active())) raf = requestAnimationFrame(draw)
  }
  function refresh() {
    edges?.retake()
    tick()
  }
  const size = new ResizeObserver(() => { glide.reset(); refresh() })
  size.observe(viewport)
  const changes = new MutationObserver(records => {
    if (records.some(record => record.type !== 'attributes')) { glide.reset(); refresh() }
    else if (records.some(record => record.attributeName==='class' &&
      (record.target as HTMLElement).classList.contains('glass-carousel__face'))) {
      // A second command can arrive during the previous spring's tail.
      // Requeue after uni-swiper's new transform callback or the face will
      // move by a stale slot delta while the edge texture stays in place.
      glide.command(performance.now())
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      tick()
    }
    else if (records.some(record => !(record.target as HTMLElement).classList.contains('glass-carousel__face'))) tick()
  })
  changes.observe(viewport,{ subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['style','class'] })
  tick()
  return () => {
    removed = true
    cancelAnimationFrame(raf)
    changes.disconnect()
    size.disconnect()
    canvases.forEach(canvas => canvas.remove())
    edges?.remove()
    frame.removeAttribute('data-glass-carousel-glide')
    touchEvents.forEach(name => viewport.removeEventListener(name,contact,true))
    viewport.removeEventListener('pointerdown',down,true)
    viewport.removeEventListener('pointermove',move,true)
    window.removeEventListener('pointerup',up,true)
    window.removeEventListener('pointercancel',up,true)
    viewport.querySelectorAll<HTMLElement>('.glass-carousel__face').forEach(el => {
      el.style.removeProperty('opacity')
      el.style.removeProperty('scale')
      el.style.removeProperty('translate')
    })
  }
}
