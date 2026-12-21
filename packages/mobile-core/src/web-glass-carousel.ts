import { CAROUSEL, createBend } from './vendor/liquid-glass/glass-carousel'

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
  if (!edges) return
  frame.append(...canvases)
  function draw() {
    raf = 0
    if (removed || !viewport || !edges) return
    const faces = Array.from(viewport.querySelectorAll<HTMLElement>('.glass-carousel__face'))
    const items = faces.map(face => face.parentElement!)
    const box = viewport.getBoundingClientRect()
    const slides = items.map((item,i) => {
      const { left:x,top:y,width:w,height:h } = item.getBoundingClientRect()
      const d = vertical ? y + h/2 - box.top - box.height/2 : x + w/2 - box.left - box.width/2
      const far = Math.min(1,Math.abs(d)/Math.max(1,vertical ? h : w))
      const scale = 1 - (1 - CAROUSEL.scale)*far
      const opacity = 1 - (1 - CAROUSEL.dim)*far
      faces[i].style.scale = scale.toFixed(4)
      faces[i].style.opacity = opacity.toFixed(4)
      return { x,y,w,h,scale,opacity }
    })
    edges.draw(items,slides)
    if (performance.now() < deadline) raf = requestAnimationFrame(draw)
  }
  function refresh() {
    edges?.retake()
    tick()
  }
  const size = new ResizeObserver(refresh)
  size.observe(viewport)
  const changes = new MutationObserver(records => {
    if (records.some(record => record.type !== 'attributes')) refresh()
    else if (records.some(record => !(record.target as HTMLElement).classList.contains('glass-carousel__face'))) tick()
  })
  changes.observe(viewport,{ subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['style'] })
  tick()
  return () => {
    removed = true
    cancelAnimationFrame(raf)
    changes.disconnect()
    size.disconnect()
    canvases.forEach(canvas => canvas.remove())
    edges.remove()
    viewport.querySelectorAll<HTMLElement>('.glass-carousel__face').forEach(el => {
      el.style.removeProperty('opacity')
      el.style.removeProperty('scale')
    })
  }
}
