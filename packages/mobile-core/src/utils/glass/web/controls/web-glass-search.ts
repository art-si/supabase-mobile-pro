// H5 bridge for the GlassLayer row of droplets (eb79ea7).
// Keep springs and optical output separate from Vue's search state.
import { BUD, lerp, smooth, SPRINGS, stepSpring } from '../../../../vendor/liquid-glass/engine'
import { searchOpening, searchRevealLimitMs } from '../../../forms/search-reveal-motion'

const clamp = (n:number) => Math.max(0,Math.min(1,n))
const spring = () => ({x:0,v:0})
const diameter = 48
const pitch = 56
const meltMs = 91 // GlassSearch SEARCH.meltMs

export function searchDroplets(host:HTMLElement, business = false) {
  const body = spring()
  let buds: { el:HTMLElement; motion:ReturnType<typeof spring>; key:string }[] = []
  let clock = 0
  let closing = 1
  let apart = false

  // The host is the entry row. Its sibling results stay in normal flow so
  // consumers and the keyboard can scroll to them while the lens opens.
  const panel = host.parentElement!
  let rest = business ? host.offsetHeight || diameter : diameter
  const tall = {x:rest,v:0}
  const closingHeight = {omega:Math.sqrt(307/4),zeta:132/(2*Math.sqrt(307*4))}
  // GlassSearch keeps the last list as a picture until the spring shuts.
  // Copy the rendered glyphs, chips and text without Vue listeners. The
  // picture is out of flow so the measured target is the single input row.
  let picture: HTMLElement | undefined
  function releasePicture() {
    picture?.remove()
    picture = undefined
  }
  function keepPicture() {
    if (tall.x <= rest || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const list = panel.querySelector<HTMLElement>(':scope > .mobile-search__suggestions')
    if (!list) return
    releasePicture()
    picture = document.createElement('div')
    picture.dataset.glassSearchExit = ''
    picture.setAttribute('inert','')
    picture.setAttribute('aria-hidden','true')
    const chips = panel.querySelector<HTMLElement>(':scope > .glass-search__layers')
    if (chips?.offsetHeight) picture.append(chips.cloneNode(true))
    const rows = list.cloneNode(true) as HTMLElement
    picture.append(rows)
    picture.querySelectorAll('[id],[role],[tabindex]').forEach(node => {
      node.removeAttribute('id')
      node.removeAttribute('role')
      node.removeAttribute('tabindex')
      node.removeAttribute('aria-selected')
    })
    rows.querySelectorAll('.mobile-search__suggestion').forEach((row, index) => {
      row.classList.toggle('mobile-search__suggestion--active', index === 0)
    })
    panel.append(picture)
    rows.scrollTop = list.scrollTop
  }
  if (!business && typeof window !== 'undefined') {
    host.addEventListener('glass-search-close', keepPicture)
    host.addEventListener('glass-search-open', releasePicture)
  }
  let goal = rest, meltUntil = 0, revealDeadline = 0
  function advanceHeight(dt:number,still:boolean) {
    // The best match returns when the droplets give the field back its
    // trailing edge. Use elapsed time even when the spring caps its delta.
    const now = performance.now()
    if (meltUntil && (still || now >= meltUntil)) {
      meltUntil = 0
      delete host.dataset.glassMelting
    }
    const target = meltUntil ? rest : goal
    const before = tall.x
    let moving = false
    if (still || (revealDeadline && now >= revealDeadline) ||
        (target>rest && Math.abs(tall.v)<=.5 && tall.x>rest+.5)) {
      tall.x = target
      tall.v = 0
    } else {
      moving = stepSpring(tall,target,target>rest ? searchOpening : closingHeight,Math.min(dt,1/30))
    }
    if (before !== tall.x || !moving) {
      const value = Math.max(0,(moving ? before : tall.x)-rest)+'px'
      if (panel.style.getPropertyValue('--search-reveal')!==value) panel.style.setProperty('--search-reveal',value)
    }
    if (picture && !moving && target === rest) releasePicture()
    return moving || meltUntil > 0 || before!==tall.x
  }

  function measure() {
    const lastGoal = goal
    const buttons = Array.from(host.querySelectorAll<HTMLElement>('[data-glass-drop]'))
    buds = buttons.map(el => buds.find(b=>b.el===el) ?? {el,motion:spring(),key:''})
    const next = buttons.length>1 && buttons[0].hasAttribute('data-apart')
    if (apart && !next) {
      meltUntil = performance.now() + meltMs
      host.dataset.glassMelting = ''
    }
    apart = next
    if (!business) {
      goal = Math.max(diameter,panel.offsetHeight)
      if (picture && goal > rest) releasePicture()
    } else {
      // Floating results are out of flow. MobileSearch reports their actual
      // block extent from the same row used by the non-WebGL surface.
      rest = host.offsetHeight || diameter
      goal = Math.max(rest, Number.parseFloat(panel.style.getPropertyValue('--mobile-search-body-height')) || 0)
    }
    if (lastGoal !== goal) revealDeadline = performance.now() + searchRevealLimitMs
  }
  function step(dt:number,still:boolean) {
    const resizing = advanceHeight(dt,still)
    if (!buds.length) {
      body.x = body.v = clock = 0
      closing = 1
      return resizing
    }
    if (still) {
      body.x = Number(apart)
      body.v = clock = 0
      closing = apart ? 0 : 1
      for (const {motion} of buds) { motion.x = body.x; motion.v = 0 }
      return false
    }
    clock = apart ? clock + dt : 0
    closing = clamp(closing + (apart ? -1 : 1) * dt * 12)
    let active = stepSpring(body,Number(apart),apart ? SPRINGS.budBody : SPRINGS.budIn,dt)
    buds.forEach(({motion},i)=>{
      const visible = apart && clock >= BUD.wait + (i ? BUD.lead + (i-1)*BUD.stagger : 0)
      if (stepSpring(motion,Number(visible),visible ? SPRINGS.budOut : SPRINGS.budIn,dt) || (apart && !visible)) active = true
    })
    return active || resizing
  }
  function paint(width:number) {
    const first = width/2 - diameter/2 - pitch*(buds.length-1)
    return buds.flatMap((bud,i)=>{
      const rest = first + i*pitch
      const d = Math.min(bud.motion.x,1+BUD.overshoot)
      const size = lerp(BUD.seed,1,smooth(0,Math.min(1,BUD.grown+i*BUD.grownStep),d))
      const x = lerp(lerp(first,rest,clamp(BUD.from)),rest,d)
      const dx = (x-rest).toFixed(1)+'px'
      const scale = size.toFixed(3)
      const progress = clamp(d).toFixed(3)
      const key = [dx,scale,progress].join('|')
      if (bud.key !== key) {
        bud.key = key
        bud.el.style.setProperty('--glass-drop-x',dx)
        bud.el.style.setProperty('--glass-drop-size',scale)
        bud.el.style.setProperty('--glass-drop-out',progress)
      }
      if (d<=.001) return []
      const bridge = diameter * BUD.softness * smooth(0,.15,d) * (1-smooth(.8,1,d))
      return [{ x,y:0,r:diameter/2*size,k:bridge*(1-.6*closing) }]
    })
  }
  function dispose() {
    if (!business && typeof window !== 'undefined') {
      host.removeEventListener('glass-search-close', keepPicture)
      host.removeEventListener('glass-search-open', releasePicture)
      delete host.dataset.glassMelting
      releasePicture()
    }
    panel.style.removeProperty('--search-reveal')
    for (const {el} of buds) for (const key of ['x','size','out']) el.style.removeProperty('--glass-drop-'+key)
    buds = []
  }
  return {measure,step,paint,dispose,panel,get height(){return Math.max(rest,tall.x)},get pull(){ return pitch*buds.length*Math.min(1.2,Math.max(0,body.x)) }}
}
