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
SOFTWARE.
 */
// H5 adapter for bilalgursen/liquid-glass. See vendor/liquid-glass/LICENSE.
// Business controls only sample their own labels, icons and opted-in decoration.
import { glassField, glassSearch, glassBrand, glassBevel, paintCardLight } from '../render/glass-surface'
import { TAB_BAR } from '../../../vendor/liquid-glass/glass-tab-bar-motion'
import { bindGlassLens } from '../../../vendor/liquid-glass/glass-lens'
import { drawAround, drawDom } from '../../../vendor/liquid-glass/dom-snapshot'
import { bindTrack } from './render/web-glass-track'
import { inActiveOverlay } from '../../../composables/overlays/overlay-focus'
import { carouselArrival } from './controls/web-glass-carousel-arrival'
import { searchDroplets } from './controls/web-glass-search'
import { bindPopupTrigger } from './controls/web-glass-popup'
import { createMorph, popupCSS } from '../../../vendor/liquid-glass/glass-popup'
import { bindGlassMotion, glassGrowth } from './render/web-glass-motion'
import { badgeInk, badgeMotion } from '../models/glass-badge-model'
import { createAdapting, readLevels } from '../../../vendor/liquid-glass/glass-adapt'
import { inputShape } from '../motion/glass-input-motion'
import { faceOf, frameOf, FROSTED, PANEL_DARK } from '../../../vendor/liquid-glass/glass-surface'
import { cohesionSoftness, getGlassEngine, GLOW, lerp, PULL, SPRINGS, stepSpring, surfaceColorOf, type GlassEngine, type GlassView, type Rgb } from '../../../vendor/liquid-glass/engine'

const segments = '.mobile-native-directory-tabs:not(.tabs--inline),.mobile-segmented--single-row.mobile-segmented--enabled,.mobile-appearance-mode__choices'
const dock = '.bottom-nav__bar--spring'
const clearAction = '.top-bar__icon.mobile-action,.mobile-action.secondary,.mobile-action[data-material="clear"],.mobile-auth-providers__icon[data-material="clear"],.mobile-calendar__action--cancel,.mobile-time__button--first,.mobile-evidence__add:not(.mobile-evidence__add--solid),.mobile-action[class*="-secondary-action"]'
const button = '.mobile-action.primary,.mobile-action[data-material="tinted"],.mobile-calendar__action--confirm,.mobile-action--primary,.login-form__workbench-submit,.mobile-action[class*="-primary-action"]'
const disabled = '[aria-disabled="true"],[aria-busy="true"],:disabled,.mobile-action--disabled'
const tracks = '.glass-range,.mobile-selection-mark--multiple,.mobile-checkbox__indicator:has(.mobile-checkbox__circle,.mobile-checkbox__square)'
const badge = '.glass-badge--flow'
const action = '.glass-action--on'
const field = '.mobile-field--grouped .mobile-field__textarea-wrap--framed:not(.mobile-field__input-wrap--surface),.login-wb-field.login-wb-lens,.mobile-field--grouped .mobile-field__input-wrap--single:not(.mobile-field__input-wrap--surface),.mobile-field__input-wrap--single.mobile-field__input-wrap--clearable,.mobile-search.mobile-search--liquid'
const popup = '[data-mobile-popup],.mobile-picker-trigger:not(.mobile-picker-trigger--compact,.mobile-picker-trigger--icon-only)'
const clear = ':is(.mobile-field__clear,.mobile-search__clear,.login-wb-affordance[aria-label="清除账号"]):not(.glass-cross-leave-active)'
const group = '.glass-buttons--lit,.glass-carousel--lit .glass-carousel__dots,.glass-carousel--lit .glass-carousel__play'
const accordion = '.glass-fold--lit [data-glass-accordion-item]'
const overlayPanel = '.glass-toast--lit,.mobile-confirm--glass'
// Only explicit, aria-hidden decoration can be read into the lens. Never
// sample a form, its labels, business data or other page siblings.
function decoration(host:HTMLElement) {
  return host.closest('[data-glass-scene]')?.querySelector<HTMLElement>(':scope > [data-glass-decor][aria-hidden="true"]')
}
// The React documentation reflects adjacent printed examples in clear rims.
// Keep the source list local to that example. Never include selected values,
// open notices, the colour inputs or the surrounding workspace.
function exampleMirrors(host:HTMLElement) {
  const scene = host.closest('.paired[data-glass-scene]')
  if (!scene) return []
  if (scene.matches('.glass-select-basic,.glass-select-search')) {
    const label = host.closest('.speed')?.querySelector<HTMLElement>(':scope > .mobile-field__label')
    return label ? [label] : []
  }
  if (scene.matches('.glass-sweep-options') && host.matches(segments)) {
    const colours = scene.querySelector<HTMLElement>('.kit-wave-colors')
    return colours ? [colours] : []
  }
  if (host.matches('.glass-toast--lit')) {
    // The static demo trigger is behind the stack. Never sample an earlier
    // notification, the custom reply, or a surrounding application screen.
    if (scene.matches('.glass-toast-basic')) return Array.from(scene.querySelectorAll<HTMLElement>(':scope > .kit-open'))
    if (scene.matches('.glass-toast-types')) return Array.from(scene.querySelectorAll<HTMLElement>(':scope > .kit-types > .sample-btn'))
    return []
  }
  if (scene.matches('.glass-toast-types') && host.matches('.kit-types > .sample-btn')) {
    return Array.from(scene.querySelectorAll<HTMLElement>('.kit-types > .sample-btn')).filter(peer => peer !== host)
  }
  return []
}

type MirrorBox = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>
function facePadding(face: ReturnType<typeof faceOf>) {
  return Math.ceil(2.5 * Math.max(FROSTED.frost, face.frost ?? 0, face.shadow.sigma)) + 2
}
function mirrorExamples(ctx:CanvasRenderingContext2D, sources:HTMLElement[], box:MirrorBox, reach:number, joined?:Element[]) {
  for (const peer of sources) {
    if (joined?.includes(peer)) continue
    // Only the five static Toast examples mirror each other's glass. Let
    // drawDom settle the neighbouring lens before copying its current frame.
    const lens = peer.matches('.kit-types > .sample-btn[data-material="clear"]')
      ? peer.querySelector(':scope > canvas[data-glass-lens]') : null
    drawAround(ctx,peer,box,reach,{
      skip: el => el.matches('[data-glass-skip],input,textarea,video,img,[contenteditable]') ||
        (el instanceof HTMLCanvasElement && el !== lens),
    })
  }
}
// The widget demo has several frosted panels on one decorative background.
// Their silhouettes change the light along adjacent edges. Only use the
// outer rectangles here, never the neighbouring cards' pixels or contents.
function paintCardSilhouettes(ctx:CanvasRenderingContext2D, host:HTMLElement, box:{left:number;top:number}, dark:boolean) {
  const group = host.parentElement
  if (!group?.hasAttribute('data-glass-card-group')) return
  ctx.save()
  ctx.fillStyle = dark ? 'rgba(30,30,30,.25)' : 'rgba(255,255,255,.5)'
  for (const peer of Array.from(group.children)) {
    if (peer === host || !peer.matches('.glass-card--backdrop[data-surface="frosted"]')) continue
    const r = peer.getBoundingClientRect()
    if (!r.width || !r.height) continue
    const style = getComputedStyle(peer)
    if (style.visibility !== 'visible') continue
    ctx.globalAlpha = Number(style.opacity)
    ctx.beginPath()
    ctx.roundRect(r.left-box.left,r.top-box.top,r.width,r.height,parseFloat(style.borderTopLeftRadius) || 0)
    ctx.fill()
  }
  ctx.restore()
}
// A clear button can mirror the pigment of another glass button in its row.
// Read only box geometry and a solid CSS colour. No DOM snapshot, canvas,
// user text, icons, images or contents of adjacent controls enter this pass.
const pigment = ':is(.mobile-action:is([data-material="tinted"],.primary,.mobile-action--primary):not([data-glass-skip]),.glass-buttons--lit:not([data-material="clear"]),.glass-menu[data-glass-fill])'
function mirrorPigment(ctx:CanvasRenderingContext2D, peers:HTMLElement[], box:MirrorBox, reach:number) {
  for (const peer of peers) {
    const r = peer.getBoundingClientRect()
    if (!r.width || !r.height || r.left > box.left + box.width + reach || r.right < box.left - reach ||
        r.top > box.top + box.height + reach || r.bottom < box.top - reach) continue
    const style = getComputedStyle(peer)
    if (style.visibility !== 'visible') continue
    const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0,r.width/2,r.height/2)
    ctx.save()
    ctx.globalAlpha = Number(style.opacity)
    // Painted group hosts have a transparent background once the lens is ready.
    ctx.fillStyle = peer.matches('.glass-buttons--lit,.glass-menu')
      ? style.getPropertyValue('--glass-group-fill').trim() || '#fff'
      : style.getPropertyValue('--glass-button-fill').trim() || style.backgroundColor
    ctx.beginPath()
    ctx.roundRect(r.left-box.left,r.top-box.top,r.width,r.height,radius)
    ctx.fill()
    ctx.restore()
  }
}
const spring = () => ({ x: 0, v: 0 })
const limit = (x: number, max = 1) => Math.min(max, Math.max(0, x))
const rgb = (engine: GlassEngine, css: string): Rgb => {
  const [r, g, b] = engine.resolveColor(css)
  return [r, g, b]
}

// GlassLayer.followGlass (eb79ea7). A label can move its neighbours without
// resizing them. Measure on the same engine tick, including the return trip.
const following = new WeakSet<HTMLElement>()
function followToolbar(root:HTMLElement,engine:GlassEngine) {
  if (following.has(root)) return
  following.add(root)
  const placed = new Map<Element,string>()
  let still = 0
  engine.drive(dt => {
    let moved = false
    const hosts = root.querySelectorAll('[data-glass-host]')
    for (const el of root.matches('[data-glass-host]') ? [root,...hosts] : hosts) {
      const box = el.getBoundingClientRect()
      const at = [box.left,box.top,box.width,box.height].map(n=>n.toFixed(2)).join('|')
      if (placed.get(el) === at) continue
      placed.set(el,at)
      el.dispatchEvent(new Event('glass-measure'))
      moved = true
    }
    still = moved ? 0 : still + dt
    if (still < .25 && root.isConnected) return true
    following.delete(root)
    return false
  })
}

function isClearAction(host: HTMLElement) {
  return host.matches(clearAction) || (host.dataset.material === 'clear' && host.matches(group))
}

function isDarkSurface(host: HTMLElement, css?: CSSStyleDeclaration) {
  return Boolean(host.closest('.mobile-appearance-dark')) || (css ?? getComputedStyle(host)).colorScheme === 'dark'
}

function cardHasFace(host: HTMLElement, dark?: boolean) {
  const surface = host.dataset.surface
  return surface === 'frosted' || (surface !== 'liquid' && !(dark ?? isDarkSurface(host)))
}

// Face and liquid programs cannot substitute for one another. engine.add
// prepares the first variant before measurement. A theme change can switch
// that variant while the first frame is still waiting for its program.
function setCardParts(view: GlassView, engine: GlassEngine, face: boolean) {
  const previous = view.parts
  if (previous?.includes('face') === face) return
  view.parts = face ? ['face', 'lit', 'bend', 'pass'] : ['bend', 'pass']
  if (previous) engine.prepare(view.parts)
}

// Inset fields omit the hybrid face. Prepare the matching droplet shader
// while the field is empty so its first clear animation can start on time.
function setInputParts(view: GlassView, engine: GlassEngine, inset: boolean, drops: boolean) {
  if (view.parts?.includes('face') === !inset && view.parts.includes('drops') === drops) return
  view.parts = inset
    ? drops ? ['lit', 'drops'] : ['lit']
    : drops ? ['face', 'lit', 'drops'] : ['face', 'lit']
  engine.prepare(view.parts)
}

function bind(host: HTMLElement, engine: GlassEngine, staticOnly: boolean, card: string, recover: () => void) {
  // Hybrid GlassTabs draws two layers. Its fixed track goes first so the
  // travelling lens can sample the painted track beneath the current choice.
  const tabs = host.matches(segments)
  if (tabs && host.dataset.surface !== 'hybrid') return bindGlassLens(host, engine)
  const flow = host.matches(badge)
  const merge = host.matches(action)
  const input = host.matches(field)
  const fieldExample = input && host.closest('.paired[data-glass-scene]:is(.glass-input-basic,.glass-search-basic)')
  const businessSearch = input && host.hasAttribute('data-mobile-search-results')
  const scopes = input && (businessSearch || host.closest('.glass-search')) ? searchDroplets(host, businessSearch) : undefined
  const multiline = input && host.classList.contains('mobile-field__textarea-wrap')
  let insetField = false
  let separated = input && Boolean(host.querySelector(clear))
  // GlassToast and GlassDialog share the accordion's radial bend, but use
  // frameOf for their rim. The accordion alone has a tinted hairline.
  const overlay = host.matches(overlayPanel)
  const demoToast = overlay && host.matches('.glass-toast--lit') &&
    !!host.closest('.paired[data-glass-scene]:is(.glass-toast-basic,.glass-toast-types)')
  const fold = overlay || host.matches(accordion)
  const frosted = fold || host.matches(card)
  const tile = fold && host.classList.contains('glass-fold__tile')
  let corners: [number,number,number,number] | undefined
  const decor = (!overlay || demoToast) && (tabs || frosted || input || flow || host.dataset.material === 'clear') ? decoration(host) : null
  const shared = host.matches(group)
  const carousel = shared ? host.closest('.glass-carousel--lit') : null
  const floatingBar = shared && host.classList.contains('tab-bar')
  const clearButton = tabs || !!carousel || isClearAction(host)
  const mirrors = clearButton || demoToast ? exampleMirrors(host) : []
  const staticButton = !tabs && !carousel && (host.matches(button) || clearButton)
  const sampleButton = staticButton && host.matches('.paired :is(.sample-btn,.subscribe)')
  let stretchRoom = 0
  // A sustained touch on a brand button otherwise combines both white
  // pointer light and the full GLOW flash behind small, light labels.
  const brandAction = staticButton && !clearButton && !host.closest('.paired')
  let pressX = 0, pressY = 0
  const borderBox = tabs || staticButton || frosted || !!carousel
  let peers:HTMLElement[] = []
  // The tab bar has its own pull and scale springs. The base glass only
  // receives a quarter flash, while the lifted lens carries the pointer light.
  const interactive = !carousel && !floatingBar && (staticButton || merge || shared)
  // Disabled buttons keep the same lens at rest. They cannot pull, grow
  // or fuse with the neighbouring controls.
  let locked = staticButton && (staticOnly || host.matches(disabled))
  const joined = spring()
  let closing = 1
  // GlassLayer pulse and droplet nod. Only action buttons opt in.
  let actionState = host.dataset.state
  let pulse = 0, nod = 0, nodDue = false, bend = 0, even = 0
  if (merge) joined.x = Number(host.classList.contains('glass-action--merged'))
  // GlassLayer scales the host (including its text) and compensates the
  // lens inside the canvas. Limit growth to six CSS pixels per side.
  const scale = { x:1, v:0 }
  const marquee = flow ? badgeMotion() : undefined
  let speed = .4, tint = .82, dot = '', corner = 999
  let stationary = false
  const badgeBackdrop = flow && decor ? document.createElement('canvas') : null
  let backdropTime = -Infinity
  const rail = host.matches(dock)
  // GlassButtonGroup keeps its full height and only shortens the shadow.
  // Vertical carousel indicators instead set GlassLayer's restHeight to their width.
  const stacked = shared && host.classList.contains('glass-buttons--vertical')
  const verticalPager = !!carousel && host.classList.contains('glass-carousel__dots--vertical')
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const arrival = carousel && !staticOnly ? carouselArrival(host, () => {
    view.dirty = true
    engine.wake()
  }, () => engine.awaits(host)) : undefined
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:absolute;pointer-events:none;max-width:none;width:0;height:0;z-index:' + (rail || flow ? 5 : -1)
  if (businessSearch) canvas.style.opacity = '0'
  const events = new AbortController()
  const listen = { signal: events.signal }
  const x = spring(), lift = spring(), hoverX = spring(), hoverY = spring()
  let width = 0, height = 0, cell = 0, selected = -1
  let pointer = -1, hovering = false, active = false
  let color: Rgb = [1, 1, 1], surface: Rgb = [1, 1, 1]
  let sampleBorder: Rgb | undefined
  let options: HTMLElement[] = []
  const railInk = rail ? document.createElement('canvas') : null
  let railInkDirty = true
  let railFrame: {up:number; size:number; w:number; h:number} | undefined
  let track = '', ink = ''
  // Only explicitly frosted cards adapt to their decoration. Hybrid uses
  // the stock face on light pages and the kit's liquid card on dark ones.
  const frostedCard = frosted && !fold && host.dataset.surface === 'frosted'
  let adaptive: ReturnType<typeof createAdapting> | undefined
  let nextReading = 0
  let darkSurface = false
  let darkCard = false
  let cardEdge = .45
  const reset = () => {
    active = false
    railFrame = undefined
    railInkDirty = true
    if (rail || businessSearch) canvas.style.opacity = '0'
    delete host.dataset.glassMoving
    delete host.dataset.glassPaint
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  }
  function measure(animate: boolean) {
    if (rail) railInkDirty = true
    // GlassLayer covers a button’s entire border box. Absolute positioning
    // below starts at the padding box, so compensate once for its border.
    width = borderBox ? host.offsetWidth : host.clientWidth
    height = borderBox ? host.offsetHeight : host.clientHeight
    if (!width || !height) return
    arrival?.measure()
    if (merge && actionState !== host.dataset.state) {
      nodDue = (actionState === 'idle') !== (host.dataset.state === 'idle')
      actionState = host.dataset.state
      const length = Array.from(host.getAttribute('aria-label') || '').length
      pulse = actionState === 'success' ? Math.max(.54, .25 + .01 * (length - 1)) + .6 : 0
      if (pulse && hovering) { hoverX.v += 24; hoverY.v += 20 }
    }
    const css = getComputedStyle(host)
    surface = rgb(engine, surfaceColorOf(host.parentElement))
    if (interactive) {
      locked = staticButton && (staticOnly || host.matches(disabled))
      view.pull = !locked && host.dataset.pull !== 'off'
    }
    if (interactive || tabs) {
      const rounding = css.borderTopLeftRadius
      const edge = Math.min(width, height)
      const px = (parseFloat(rounding) || 0) * (rounding.endsWith('%') ? edge / 100 : 1)
      corner = px >= edge / 2 - .5 ? 999 : px
    }
    if (merge || shared || frosted || input || clearButton) {
      if (input) {
        scopes?.measure()
        // Command surfaces wear Search's fine neutral edge rather than the form inset.
        insetField = !businessSearch && (css.getPropertyValue('--glass-inset-field').trim() === '1' || multiline)
        // A compact amount field needs room for digits. A native suffix
        // (such as location) also occupies the end of the field.
        const inline = host.classList.contains('mobile-field__input-wrap--dual') ||
          (host.classList.contains('mobile-field__input-wrap--single') && width < 200)
        host.toggleAttribute('data-inline-clear',inline)
        separated = !scopes && !multiline && !inline && Boolean(host.querySelector(clear))
        const canSplit = !inline && !multiline && host.matches('.login-account-field,.mobile-field__input-wrap--clearable,.mobile-search--liquid')
        setInputParts(view, engine, insetField, separated || canSplit || Boolean(scopes))
        if (!animate && !host.hasAttribute('data-glass-paint')) {
          joined.x = Number(separated)
          closing = 1 - joined.x
        }
      }
      color = rgb(engine, css.getPropertyValue(merge ? '--mobile-workspace-accent' : '--mobile-workspace-surface').trim() || '#fff')
      if (input || clearButton || frosted) {
        const dark = isDarkSurface(host, css)
        if (frostedCard && decor && (!adaptive || dark !== darkSurface)) adaptive = createAdapting(false, dark)
        darkSurface = dark
        darkCard = frosted && dark
        if (frosted && !fold) {
          const face = cardHasFace(host, dark)
          setCardParts(view, engine, face)
          host.toggleAttribute('data-glass-face', face)
        }
        if (darkCard) {
          const alpha = Number.parseFloat(css.getPropertyValue('--mobile-glass-card-edge-alpha'))
          cardEdge = !decor && !host.closest('.paired') && Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : .45
        }
        // A scheme change can precede the parent background's final paint.
        // Never cache the old workspace colour behind a new light or dark lens.
        const lightBackdrop = .2126 * surface[0] + .7152 * surface[1] + .0722 * surface[2] > .5
        if (!decor && !fold && !host.hasAttribute('data-backdrop') && lightBackdrop === dark
          && (dark || host.closest('.mobile-appearance-light'))) {
          const canvas = css.getPropertyValue('--mobile-workspace-canvas').trim()
          if (canvas || dark) surface = rgb(engine, canvas || '#181818')
        }
      }
      if (input || clearButton) {
        // Keep the consumer's raised surface in dark mode. A fixed black
        // frost cuts a hole through tinted night themes and loses their hue.
        const light = .2126 * surface[0] + .7152 * surface[1] + .0722 * surface[2] > .5
        if (light) color = [1,1,1]
        else if (host.closest('.paired') || host.classList.contains('glass-toaster__pill')) color = [0,0,0]
      }
      if (frosted) {
        const warning = tile && host.dataset.accordionTone === 'warning' ? css.getPropertyValue('--fold-warning-fill').trim() : ''
        color = warning ? rgb(engine, warning) : darkCard ? (fold ? PANEL_DARK.controls.rgb : rgb(engine, '#282828')) : [1, 1, 1]
        if (warning) surface = color
        ink = css.getPropertyValue('--mobile-workspace-accent').trim()
        corner = parseFloat(css.borderTopLeftRadius) || 0
        if (tile) {
          // Adjacent tiles only round the two exposed corners. The upstream
          // spring updates the top and bottom radii independently.
          const bottom = parseFloat(css.borderBottomLeftRadius) || 0
          corners = [corner,corner,bottom,bottom]
          corner = Math.max(corner,bottom)
        }
      }
    } else if (flow) {
      backdropTime = -Infinity
      const painted = host.hasAttribute('data-glass-moving')
      if (painted) delete host.dataset.glassMoving
      track = css.backgroundColor
      ink = css.color
      dot = host.dataset.dot || ink
      speed = Number(host.dataset.speed ?? .4)
      tint = limit(Number(host.dataset.tint ?? .82))
      if (painted) host.dataset.glassMoving = ''
    } else if (rail) {
      darkSurface = isDarkSurface(host, css)
      options = Array.from(host.querySelectorAll<HTMLElement>(':scope > .bottom-nav__item'))
      selected = options.findIndex(el => el.hasAttribute('aria-current'))
      if (selected < 0 || options.length < 2 || options.length > 5) {
        reset()
        return
      }
      cell = (width - 8) / options.length
      ink = css.getPropertyValue('--mobile-workspace-accent').trim() || getComputedStyle(options[selected]).color
      track = css.backgroundColor
      color = rgb(engine, css.getPropertyValue('--mobile-workspace-surface').trim() || '#fff')
      if (!active) { x.x = 4 + cell * (selected + .5); x.v = 0 }
    } else {
      // Portal styles clear the backing fill once the lens is painted.
      // A resize must retain the original tint of its primary action.
      const primary = host.matches('.mobile-calendar__action--confirm,.mobile-time__button.mobile-action--primary')
      const fill = css.getPropertyValue('--glass-button-fill').trim() || css.backgroundColor
      const transparent = fill === 'transparent' || fill === 'rgba(0, 0, 0, 0)'
      // Resizing a painted sheet (keyboard, snap or reopen) can clear the CSS
      // fill. The transparent colour's RGB components are black, not its tint.
      const themeAction = transparent && host.matches('.mobile-action--primary,.primary,[class*="-primary-action"]')
      const tint = (primary || themeAction) && css.getPropertyValue('--mobile-workspace-accent').trim()
      if (tint || !transparent) color = rgb(engine, tint || fill)
      if (sampleButton) {
        const border = css.getPropertyValue('--glass-button-border').trim()
        sampleBorder = undefined
        if (border) {
          const [r,g,b,a] = engine.resolveColor(border)
          sampleBorder = [lerp(color[0],r,a),lerp(color[1],g,a),lerp(color[2],b,a)]
        }
      }
    }
    view.dirty = true
    engine.wake()
  }
  // GlassTabBar's optical inputs are disjoint. Putting a glyph on the
  // backdrop as well as on the foreground creates a second, unmagnified row.
  // Capture only the dock artwork (including a consumer's layered brand mark).
  function paintDock(back: CanvasRenderingContext2D, front: CanvasRenderingContext2D) {
    back.fillStyle = 'rgb(' + surface.map(v => Math.round(v * 255)).join(',') + ')'
    back.fillRect(0, 0, width + 40, height + 64)
    back.fillStyle = track
    back.beginPath()
    back.roundRect(20, 16, width, height, height / 2)
    back.fill()
    if (!railInk) return
    const dpr=Math.min(window.devicePixelRatio || 1,2)
    const iw=Math.max(1,Math.round(width*dpr)), ih=Math.max(1,Math.round(height*dpr))
    if (railInk.width!==iw || railInk.height!==ih || railInkDirty) {
      railInkDirty=false
      railInk.width=iw;railInk.height=ih
      const layer=railInk.getContext('2d')
      if (!layer) return
      layer.setTransform(dpr,0,0,dpr,0,0)
      // A press uses one unstretched label snapshot, like GlassTabBar. Do
      // not reflow or rasterize the four labels on every spring frame.
      const originalTransform=host.style.transform
      host.style.transform='none'
      try {
        const box=host.getBoundingClientRect()
        for (const option of options) {
          const icon = option.querySelector<HTMLElement>('.bottom-nav__icon-box')
          if (icon) drawDom(layer,icon,{origin:box,skip:el => el instanceof HTMLCanvasElement, onStale: () => { railInkDirty=true; view.repaint=true; engine.wake() }})
          const label = option.querySelector<HTMLElement>('.bottom-nav__label')
          if (!label) continue
          const walker = document.createTreeWalker(label,NodeFilter.SHOW_TEXT)
          while (walker.nextNode()) {
            const n=walker.currentNode, text=n.textContent?.trim()
            if (!text) continue
            const range=document.createRange(); range.selectNodeContents(n)
            const r=range.getBoundingClientRect(), st=getComputedStyle(n.parentElement ?? label)
            if (!r.width) continue
            layer.font=st.fontStyle+' '+st.fontWeight+' '+st.fontSize+' '+st.fontFamily
            layer.letterSpacing=st.letterSpacing==='normal'?'0px':st.letterSpacing
            layer.fillStyle=ink; layer.textAlign='left'; layer.textBaseline='alphabetic'
            const m=layer.measureText(text)
            layer.fillText(text,r.left-box.left,r.top-box.top+(r.height-m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2+m.fontBoundingBoxAscent)
          }
        }
      } finally { host.style.transform=originalTransform }
    }
    front.drawImage(railInk,20,16,width,height)
  }
  const view: GlassView = {
    canvas, ctx, dirty: true, visible: false, pull:interactive,
    // GlassAccordion mounts GlassLayer with swell=false and the layer's
    // default flash=0. Omitting it here makes the engine use a full flash.
    flash: fold ? 0 : floatingBar ? .25 : undefined,
    // COHESION uses screen positions. Never fuse a drawer action with a
    // button on the page behind the scrim, even if their pixels overlap.
    get button() { return interactive && !locked && inActiveOverlay(host) },
    step(dt, still) {
      if (flow && stationary !== still) {
        stationary = still
        view.repaint = true
      }
      if (interactive && (locked || still || !view.visible)) {
        if (merge) {
          joined.x = Number(host.classList.contains('glass-action--merged'))
          pulse = nod = bend = even = joined.v = 0
          nodDue = false
          host.style.removeProperty('--glass-bend')
        }
        scale.x = view.grow = 1
        scale.v = lift.x = lift.v = hoverX.x = hoverX.v = hoverY.x = hoverY.v = 0
      }
      const adapting = adaptive?.step(dt,still)
      if (adapting) view.repaint = true
      const arriving = arrival?.step(dt, still)
      const budding = scopes?.step(dt,still || !view.visible)
      if (input && (still || !view.visible || locked)) {
        joined.x = Number(separated)
        joined.v = 0
        closing = 1 - joined.x
      }
      if (tabs || !view.visible || still || locked || !width || (rail && !active)) return false
      if (!staticOnly && frosted && decor && host.dataset.backdrop === 'live') {
        view.repaint = true
        return true
      }
      if (flow) {
        marquee?.advance(dt, speed, hovering)
        view.repaint = true
        return true
      }
      const pressed = pointer >= 0 || (interactive && view.held === true)
      const joinedNow = merge && (host.classList.contains('glass-action--merged') || pressed)
      // An input spring follows the drop, an action spring follows the body.
      if (input) closing = limit(closing + (separated ? -1 : 1) * dt * 12)
      const returning = input ? !separated : joinedNow
      const merging = (merge || input) && stepSpring(joined, input ? Number(separated) : Number(joinedNow),
        returning ? SPRINGS.dropletIn : SPRINGS.dropletOut, dt)
      if (nodDue && (!joinedNow || joined.x > .85)) {
        nodDue = false
        nod = .16
      }
      const greeting = pulse > 0
      const swellAction = hovering || greeting || nod > 0
      pulse = Math.max(0, pulse - dt)
      nod = Math.max(0, nod - dt)
      if (rail) return false // motion and release are owned by the business dock, not a second spring
      const open = !input && !frosted && (pressed || greeting)
      const rising = stepSpring(lift, open ? 1 : 0, SPRINGS.press, dt)
      const a = stepSpring(hoverX, swellAction ? 1 : 0, SPRINGS.hoverX, dt)
      const b = stepSpring(hoverY, swellAction ? 1 : 0, SPRINGS.hoverY, dt)
      const scaling = interactive && stepSpring(scale, open ? glassGrowth(width, true) : swellAction ? glassGrowth(width, false) : 1, SPRINGS.press, dt)
      if (merge && (greeting || bend > 0)) {
        bend += (Number(greeting) - bend) * Math.min(1, dt * (greeting ? 30 : 5))
        if (!greeting && bend < .004) bend = 0
        even += (Number(swellAction) - even) * Math.min(1, dt * (swellAction ? 4 : 12))
        const by = bend * .08
        if (bend) host.style.setProperty('--glass-bend', (1 + by * (hoverX.x - even) * height / width).toFixed(4) + ' ' + (1 + by * (hoverY.x - even)).toFixed(4))
        else host.style.removeProperty('--glass-bend')
      }
      if (interactive) view.grow = scale.x

      return adapting || arriving || budding || greeting || nod > 0 || bend > 0 || rising || merging || a || b || scaling
    },
    lens() {
      if (!width || !height || (rail ? !active || selected < 0 : !staticButton && !merge && host.matches(disabled))) return null
      const bounds = host.getBoundingClientRect()
      const p = rail ? railFrame?.up ?? 0 : limit(lift.x), swell = rail ? railFrame?.size ?? 0 : limit(lift.x, 1.15)
      if (flow) {
        // GlassBadge uses the same 80-unit lens as a tab, with its own
        // narrow paint margins. Only explicit decoration may show through.
        const bottom = Math.round(height*.9+6)
        return {
          left:-6, top:-8, width:width+12, height:height+8+bottom,
          unit:height/80, cx:6+width/2, cy:8+height/2, hx:width/2, hy:height/2,
          radius:999, bodyX:0, bevel:33.6, shadow:.1, shadowSoftness:27, shadowOffset:10.8,
          strength:1, color:surface, surface, edgeClear:0, cursorLight:true, pointerLight:true,
          screenX:bounds.left+width/2, screenY:bounds.top+height/2,
          reflection: tint > .6 || !decor ? undefined : {
            height, paint(around,reach) {
              drawAround(around,decor,{left:bounds.left-6,top:bounds.top-8,width:width+12,height:height+8+bottom},reach,{})
            }
          },
          refraction:{
            paint(back) {
              const label = host.querySelector('.glass-badge__label')
              if (!label) return
              const style = getComputedStyle(label)
              back.translate(6,8)
              back.fillStyle = 'rgb(' + surface.map(v => Math.round(v * 255)).join(',') + ')'
              back.fillRect(-6,-8,width+12,height+8+bottom)
              // GlassBadge blurs its backdrop at quarter resolution. Restrict
              // the cached layer to explicit decoration, omitting all labels.
              if (badgeBackdrop && decor) {
                const w = back.canvas.width, h = back.canvas.height
                const now = performance.now()
                const sw = Math.max(1,Math.round(w/4)), sh = Math.max(1,Math.round(h/4))
                if (badgeBackdrop.width !== sw || badgeBackdrop.height !== sh || now - backdropTime > 500) {
                  badgeBackdrop.width = sw
                  badgeBackdrop.height = sh
                  const small = badgeBackdrop.getContext('2d')
                  if (small) {
                    const d = back.getTransform().a / 4
                    small.setTransform(d,0,0,d,6*d,8*d)
                    small.fillStyle = back.fillStyle
                    small.fillRect(-6,-8,w,h)
                    drawDom(small,decor,{origin:bounds,onStale:() => {
                      backdropTime = -Infinity
                      view.dirty = true
                      engine.wake()
                    }})
                    backdropTime = now
                  }
                }
                back.save()
                back.setTransform(1,0,0,1,0,0)
                back.imageSmoothingQuality = 'high'
                back.drawImage(badgeBackdrop,0,0,w,h)
                back.restore()
              }
              back.globalAlpha = tint
              back.fillStyle = track
              back.fillRect(-6,-8,width+12,height+8+bottom)
              back.globalAlpha = 1
              back.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
              badgeInk(back,label.textContent || '',ink,dot,width,height,marquee?.phase ?? 0,stationary)
            },
            refract:19.8, magnify:.1, dispersion:.12, blurCenter:0, blurEdge:2.2, frost:0
          }
        }
      }
      const split = input ? limit(joined.x, 1.06) : merge ? 1 - limit(joined.x) : 0
      const drop = input ? inputShape(split, closing) : null
      const gap = (scopes?.pull ?? 0) + height * (drop?.pull ?? 1.25 * split)
      const h = rail ? height - 8 : (scopes?.height ?? height)
      const cx = rail ? x.x : width / 2
      const cy = height / 2
      const size = Math.max(.5,scale.x)
      const zoom = lerp(1,glassGrowth(width, true),Math.max(-.12,Math.min(1.15,lift.x))) / size
      const hover = h * .08 / size
      const hx = interactive ? width / 2 * zoom + hover * hoverX.x : input || frosted ? width / 2 : rail ? (railFrame?.w ?? cell) / 2 : width / 2 + 2 * hoverX.x + 3 * swell
      const hy = interactive ? h / 2 * zoom + hover * hoverY.x : input || frosted ? h / 2 : rail ? (railFrame?.h ?? h) / 2 : h / 2 * (1 + .1 * swell + .07 * hoverY.x)
      // GlassInput and GlassSearch use the same clear, non-swelling GlassLayer.
      // Keep its cast shadow outside the field and away from the caret layer.
      if (input) {
        // Keep the 48px rim on an extended multiline field. GlassInput
        // borrows Card's full shadow only when it stands on its own.
        const unit = (multiline || scopes ? 48 : h) / 120
        const softness = 34 * .6 * (insetField ? 1 : 4.17)
        const offset = 22 * .5 * (insetField ? 1 : 1.82)
        const spread = Math.ceil(unit * softness * 1.5) + 8
        // The examples already clip the whole stage. Outside it the canvas
        // must stay within the viewport so it cannot extend the scroll area.
        const side = fieldExample ? spread
          : Math.max(0, Math.floor(Math.min(spread, bounds.left, document.documentElement.clientWidth - bounds.right)))
        // GlassInput and GlassSearch use the same hybrid face. In dark
        // mode GlassLayer uses the field's own tint to set its rim light.
        const face = insetField ? undefined : faceOf('hybrid', width, h, darkSurface)
        if (face?.kitLight !== undefined) face.kitLight = .74
        const room = face ? facePadding(face) : 0
        const top = Math.max(room, Math.ceil(spread / 3))
        const bottom = face ? room + face.shadow.y : Math.round(unit * (offset * 1.6 + softness * 1.5) + h * .08) + 12
        const scene = host.parentElement
        return {
          left: -side, top: -top, width: width + 2 * side, height: h + top + bottom,
          cx: cx + side, cy: h / 2 + top, hx: hx - gap / 2, hy, radius: multiline || scopes ? 24 : 999, bodyX: -gap / 2,
          face,
          droplets: scopes?.paint(width),
          droplet: drop && split > .001 ? { x: width / 2 - h / 2, r: hy, k: h * drop.softness } : undefined,
          unit, bevel: glassBevel, shadow: .12 * .55 * (insetField ? 1 : 1.74), shadowSoftness: softness,
          shadowOffset: offset, shadowFlush: !insetField, strength: 1,
          // Retain the compact shadow in a form, but reduce the inner shade so
          // the edge stays translucent over a tinted or dark page.
          tune: insetField
            ? glassField
            : glassSearch,
          outline: insetField ? undefined : { color: [0, 0, 0], alpha: .13, width: .85 },
          color, surface, edgeClear: .2,
          pointerLight: true, cursorLight: true, screenX: bounds.left + cx, screenY: bounds.top + h / 2,
          reflection: peers.length ? {
            height: h,
            paint(around, reach) {
              const box = {
                left: bounds.left + (bounds.width - width) / 2 - side,
                top: bounds.top + (bounds.height - h) / 2 - top,
                width: width + 2 * side, height: h + top + bottom,
              }
              if (decor) drawAround(around, decor, box, reach, {})
              mirrorPigment(around, peers, box, reach)
            },
          } : undefined,
          refraction: {
            paint(back) {
              // Never sample form values or adjacent content into the texture.
              back.fillStyle = 'rgb(' + surface.map(v => Math.round(v * 255)).join(',') + ')'
              back.fillRect(0, 0, width + 2 * side, h + top + bottom)
              if (decor) drawDom(back, decor, { origin:{ left:bounds.left-side, top:bounds.top-top } })
              else if (scene) drawDom(back, scene, {
                origin: { left: bounds.left - side, top: bounds.top - top }, skip: node => node !== scene,
              })
            },
            refract: 44, magnify: 0, dispersion: .12, blurCenter: .35, blurEdge: 2.2, frost: insetField ? .6 : 0, blur: insetField ? 0 : FROSTED.frost,
          },
        }
      }
      const hybrid = (frosted && !fold && cardHasFace(host, darkCard)) || (clearButton && !host.hasAttribute('data-tint') && !host.hasAttribute('data-liquid'))
      const face = rail ? faceOf('frosted', hx * 2, hy * 2, darkSurface)
        : frostedCard ? faceOf('frosted',width,height,darkSurface)
        : hybrid ? faceOf('hybrid',width,height,darkSurface,floatingBar) : undefined
      if (face && frostedCard) {
        face.squircle = true
        adaptive?.apply(face)
      }
      // Match GlassLayer's sampling origin and shadow extent, including the
      // fractional drop on cards whose shorter side is between 64 and 160px.
      const faceRoom = (frostedCard || sampleButton || carousel || mirrors.length) && face ? facePadding(face) : 0
      // Like GlassLayer, keep the maximum stretch once a pull starts. The
      // canvas must not resize on every frame while the pointer is moving.
      if (sampleButton && !stretchRoom && view.pulled && (view.pulled.sx !== 1 || view.pulled.sy !== 1)) {
        stretchRoom = Math.max(width,h) <= PULL.smallUntil ? PULL.smallStretchMax : PULL.stretchMax
        view.dirty = true
      }
      const bridge = sampleButton ? Math.ceil(cohesionSoftness(h) / 4) + 3 : 0
      // GlassCarouselIndicators does not swell. The reflection mip levels
      // depend on the texture extent, even when the visible pill is unchanged.
      const pager = carousel && host.classList.contains('glass-carousel__dots')
      const bottom = faceRoom && face ? faceRoom + face.shadow.y : floatingBar ? 80
        : pager || sampleButton ? Math.round((verticalPager ? width : height) * .8 + 4) : 48
      const side = sampleButton ? Math.max(8,faceRoom,bridge,Math.ceil(hx * (1 + stretchRoom) - width / 2 + 2))
        : pager ? 8 : floatingBar ? 64 : faceRoom || (frosted && !fold && !decor ? 0 : rail || (frosted && !fold) ? 20
        : Math.max(0, Math.floor(Math.min(20, bounds.left, document.documentElement.clientWidth - bounds.right))))
      const unit = (verticalPager ? width : h) / (rail ? 80 : 120)
      const shaped = (interactive || tabs) && corner !== 999
      const radius = shaped ? corner * (2 * hy / h) : corner
      const bevel = lerp(50.4, 62, p)
      const bud = arrival?.geometry(width, height)
      const above = sampleButton ? Math.max(10,faceRoom,bridge,Math.ceil(hy * (1 + stretchRoom) - height / 2 + 2))
        : pager ? 10 : floatingBar ? 64 : faceRoom || 16
      const left = side + (bud?.left ?? 0), top = above + (bud?.top ?? 0)
      const rise = bud?.rise ?? 0, aside = bud?.aside ?? 0
      // The renderer measures whole layout pixels. Centre both reads on the
      // actual on-screen surface, even when text produces a fractional height.
      const sampleBox = demoToast || (frostedCard && decor) || (clearButton && (decor || peers.length || mirrors.length)) ? {
        left: bounds.left + (bounds.width - width) / 2 - left,
        top: bounds.top + (bounds.height - height) / 2 - top,
        width: width + left + side, height: height + top + bottom,
      } : undefined
      return {
        left: -left - (borderBox ? host.clientLeft : 0),
        top: -top - (borderBox ? host.clientTop : 0),
        width: width + left + side, height: height + top + bottom,
        face,
        frame: overlay ? frameOf(darkCard) : undefined,
        cx: cx + left, cy: cy + top - rise/2, hx: hx + (aside - gap)/2, hy: hy + rise/2,
        radius, corners, bodyX: -(gap + aside)/2, droplets: bud?.droplets,
        droplet: split > .01 ? { x: width/2 - h/2, r: h/2, k: h * split * (.18 + .32*(1-split)) } : undefined,
        unit,
        bevel: frosted ? Math.min(50.4, corner * 120 / h * 1.2) : rail ? 55.8 : shaped ? Math.min(bevel, radius / unit * 1.2) : bevel,
        band: frosted ? 50.4 * .35 * .7 : shaped && split <= .01 ? bevel * .35 : undefined,
        shadow: frosted ? 0 : rail ? .12 : .12 * lerp(.55, 1, p), shadowSoftness: rail ? 30.6 : (stacked ? 11.9 : 34) * lerp(.6, 1, p),
        shadowOffset: rail ? 19.8 : (stacked ? 7.7 : 22) * lerp(.5, 1, p), strength: rail ? p : frosted ? .0001 : 1,
        color, surface, edgeClear: rail ? 0 : .2, pointerLight: !tabs && !locked && !frosted && !brandAction && !floatingBar, cursorLight: !locked && !frosted,
        glow: brandAction ? {
          x: pressX, y: pressY, r: h * (GLOW.reach + GLOW.spread * p), amount: .16 * p,
        } : undefined,
        tune: frosted ? { frostEdge:fold ? 1.15 : 1, saturation:1.5, bendDepth:.7, bendCurve:12 }
          : brandAction ? glassBrand : undefined,
        border: overlay ? undefined : frosted && darkCard ? [1,1,1] : fold ? [0,0,0] : sampleBorder,
        borderAlpha:sampleBorder ? 1 : fold ? (darkCard ? .79 : .08) : darkCard ? cardEdge : 0,
        borderWidth:sampleBorder ? 1 : fold ? .3 : .95,
        outline: frosted && !fold && darkCard ? { color:[0,0,0], width:.1, alpha:.17 } : undefined,
        // Use the screen centre after growth and ancestor transforms, as GlassLayer does.
        screenX: bounds.left + (interactive ? bounds.width / 2 : cx),
        screenY: bounds.top + (interactive ? bounds.height / 2 : cy) - rise/2,
        scale: interactive ? bounds.width / width : undefined,
        // Bend is explicitly opted into for non-sensitive slides only.
        reflection: carousel && carousel.hasAttribute('data-glass-carousel-bent') ? {
          height:verticalPager ? width : height, live:true,
          paint(around,reach) {
            const face=carousel.querySelector('.glass-carousel__face--current')
            if (face && !face.querySelector('input,textarea,video,[contenteditable]')) {
              drawAround(around,face,{left:bounds.left-left,top:bounds.top-top,width:width+left+side,height:height+top+bottom},reach,{})
            }
          }
        } : frostedCard && sampleBox && decor ? {
          // The frosted rim reflects nearby colour separately from the blurred
          // backdrop. Both reads use the same decoration and panel outlines.
          height: h,
          live: !staticOnly && host.dataset.backdrop === 'live',
          paint(around,reach) {
            drawAround(around,decor,sampleBox,reach,{})
            paintCardSilhouettes(around,host,sampleBox,darkSurface)
          },
        } : clearButton && sampleBox ? {
          height:h,
          paint(around,reach) {
            if (decor) drawAround(around,decor,sampleBox,reach,{})
            mirrorExamples(around,mirrors,sampleBox,reach)
            mirrorPigment(around,peers,sampleBox,reach)
          }
        } : undefined,
        refraction: frosted ? {
          paint(back) {
            const scene = host.parentElement
            if (!scene) return
            if (decor || fold || !host.hasAttribute('data-backdrop')) {
              back.fillStyle = 'rgb(' + surface.map(v => Math.round(v * 255)).join(',') + ')'
              back.fillRect(0,0,width+side*2,height+top+bottom)
              if (decor) drawDom(back, decor, {origin:sampleBox ?? {left:bounds.left-left,top:bounds.top-top}})
              if (demoToast && sampleBox) mirrorExamples(back,mirrors,sampleBox,0)
              if (frostedCard && sampleBox) paintCardSilhouettes(back,host,sampleBox,darkSurface)
              if (adaptive && performance.now() >= nextReading) {
                // Sample only the opted-in decoration already painted above.
                nextReading = performance.now() + 120
                const { a, d, e, f } = back.getTransform()
                const levels = readLevels(back.canvas, { x:e+side*a, y:f+top*d, w:width*a, h:height*d }, a, '#fff')
                if (levels && adaptive.read(levels)) {
                  adaptive.step(0, staticOnly)
                  view.dirty = true
                  engine.wake()
                }
              }
              if (!decor && !fold) {
                back.save()
                back.translate(0,top-16)
                paintCardLight(back, width, height, side, ink, darkCard)
                back.restore()
              }
              return
            }
            // The decorated background belongs to the direct parent only. Skip
            // every child, including the card and all of its business content.
            drawDom(back, scene, { origin:{left:bounds.left-left,top:bounds.top-top}, skip: node => node !== scene })
          },
          radial:.065, blur:face ? FROSTED.frost : fold ? 10.25 : 3, blurMix:fold ? .89 : 1, refract:44,
          magnify:0, dispersion:0, blurCenter:.35, blurEdge:2.2, frost:face ? 0 : fold ? (darkCard ? PANEL_DARK.controls.tint : .6) : darkCard ? .62 : .85,
        } : clearButton ? {
          paint(back) {
            back.fillStyle = 'rgb(' + surface.map(v => Math.round(v * 255)).join(',') + ')'
            back.fillRect(0, 0, width + left + side, height + top + bottom)
            if (decor) drawDom(back,decor,{origin:(mirrors.length || sampleButton) && sampleBox ? sampleBox : {left:bounds.left-left,top:bounds.top-top}})
            if (sampleBox && mirrors.length) mirrorExamples(back,mirrors,sampleBox,0,view.near)
          },
          refract:lerp(44,37,p), magnify:0, dispersion:.12, blurCenter:.35, blurEdge:2.2,
          frost:face ? 0 : limit(Number(host.dataset.tint ?? .6)), blur:face ? FROSTED.frost : 0,
        } : rail ? {
          paint: paintDock, refract: 0, magnify: 0, dispersion: 0, blurCenter: 0, blurEdge: 0, frost: 0,
          tab: { lift: Math.max(p,.0001), size: swell, zoom: 1 + TAB_BAR.magnify * swell, dark: darkSurface },
        } : undefined,
      }
    },
    drawn() {
      if (rail && active) {
        const up=railFrame?.up ?? 0
        host.toggleAttribute('data-glass-moving',up >= .25)
        canvas.style.opacity=String(Math.min(1,up/.25))
      } else if (flow) host.dataset.glassMoving = ''
      else if (!rail) {
        host.dataset.glassPaint = ''
        if (businessSearch) canvas.style.opacity = '1'
      }
    },
    lost() { events.abort(); arrival?.dispose(); reset(); delete host.dataset.glassHost; recover() },
  }
  function release(e?: PointerEvent) {
    if (pointer < 0 || (e && pointer !== e.pointerId)) return
    pointer = -1
    view.dirty = true
    engine.wake()
  }
  host.addEventListener('pointerdown', e => {
    if (tabs || staticOnly || rail || floatingBar || !e.isPrimary || e.button !== 0 || host.matches(disabled)) return
    if (brandAction) {
      const rect = host.getBoundingClientRect()
      pressX = (e.clientX - rect.left - rect.width / 2) / scale.x
      pressY = (e.clientY - rect.top - rect.height / 2) / scale.x
    }
    pointer = e.pointerId
    view.dirty = true
    active = true
    engine.wake()
  }, listen)
  const hoverTarget = flow ? host.offsetParent as HTMLElement || host : host
  const enter = (e: PointerEvent) => {
    if (tabs || hovering || rail || floatingBar || locked || e.pointerType !== 'mouse' || host.matches(disabled)) return
    hovering = view.dirty = true
    engine.wake()
  }
  const leave = () => {
    release()
    if (!hovering) return
    hovering = false
    view.dirty = true
    engine.wake()
  }
  hoverTarget.addEventListener('pointerenter', enter, listen)
  // Lazy mounting or enabling under a stationary cursor can miss pointerenter.
  if (interactive) hoverTarget.addEventListener('pointermove', enter, listen)
  hoverTarget.addEventListener('pointerleave', leave, listen)
  window.addEventListener('pointerup', release, listen)
  window.addEventListener('pointercancel', release, listen)
  window.addEventListener('blur', leave, listen)
  // A transformed ancestor moves the lens without firing ResizeObserver.
  // Recompute proximity at rest, also after an interrupted drawer transition.
  if (interactive) {
    const panel = host.closest('.mobile-sheet-frame__surface')
    const refresh = (event:Event) => {
      if (event.target !== panel) return
      view.dirty = true
      engine.wake()
    }
    panel?.addEventListener('transitionend', refresh, listen)
    panel?.addEventListener('transitioncancel', refresh, listen)
  }
  const resize = new ResizeObserver(() => measure(false))
  // A flex row can reflow or change colour without resizing the clear
  // button. Rebuild its small list only on sibling changes, never per frame.
  // The email example can mirror the Subscribe button's solid colour, never
  // the field, its contents, the validation message or a business form.
  const row = fieldExample ? fieldExample.querySelector<HTMLElement>(':scope > .subscription')
    : clearButton && staticButton ? host.parentElement : null
  const refreshPeers = () => {
    if (!row) return
    peers = Array.from(row.querySelectorAll<HTMLElement>(input ? ':scope > .subscribe.mobile-action--primary' : ':scope > ' + pigment))
      .filter(peer => peer !== host && !peer.matches(clearAction))
    view.dirty = true
    engine.wake()
  }
  const neighbors = row && new MutationObserver(records => {
    if (records.some(record => {
      if (record.type === 'childList') return record.target === row
      const peer = record.target as HTMLElement
      return peer !== host && peer.parentElement === row && (peers.includes(peer) || peer.matches(pigment))
    })) refreshPeers()
  })
  if (row && neighbors) {
    refreshPeers()
    resize.observe(row)
    if (input) {
      row.addEventListener('transitionend', refreshPeers, listen)
      row.addEventListener('transitioncancel', refreshPeers, listen)
    }
    neighbors.observe(row,{childList:true, subtree:true, attributes:true,
      attributeFilter:['style','class','hidden','data-material','data-glass-skip','data-glass-fill']})
  }
  const changes = new MutationObserver(records => {
    // An icon's accessible name can change with the active page. Only the
    // merging action uses label length for painting. ResizeObserver handles
    // any actual change in the button's bounds.
    if (staticButton && !merge && records.every(record => record.attributeName === 'aria-label')) return
    // Switching panels can invalidate the entire feed. The selection and
    // icon can change without changing the rail's measured cells.
    if (rail && cell > 0 && records.every(record => record.attributeName === 'aria-current' ||
        (record.type === 'childList' && record.target !== host))) {
      railInkDirty = true
      selected = options.findIndex(el => el.hasAttribute('aria-current'))
      if (selected < 0) { reset(); return }
      if (!active) { x.x = 4 + cell * (selected + .5); x.v = 0 }
      view.dirty = true
      engine.wake()
      return
    }
    if (input && records.every(r => r.attributeName === 'class') &&
        !records.some(r => r.target instanceof Element && r.target.matches('.glass-cross-leave-active,.glass-cross-enter-active'))) return
    if (!input && records.every(r => r.attributeName === 'class') &&
        (!records.some(r => r.target === host) || locked === (staticOnly || host.matches(disabled)))) return
    if (!merge && host.matches(disabled)) {
      if (staticButton) {
        hovering = false
        release()
      } else reset()
    }
    measure(true)
  })
  const visibility = new IntersectionObserver(entries => {
    view.visible = entries[entries.length - 1].isIntersecting
    if (view.visible) measure(false)
    else {
      release()
      hovering = false
      // GlassLayer retains the last paint while clipped. Clearing the canvas
      // alone desynchronises it from the engine's identical-frame cache.
      if (rail) reset()
    }
  })
  host.dataset.glassHost = tabs ? 'tabs' : input ? 'input' : overlay ? 'panel' : fold ? 'accordion' : frosted ? 'card' : shared ? 'group' : merge ? 'action' : flow ? 'badge' : rail ? 'dock' : 'button'
  canvas.dataset.glassLens = ''
  // GlassCard puts the lens first. A trailing canvas breaks :last-child
  // dividers on grouped settings and list rows.
  // The lifted tab lens samples the first canvas, which must be the base.
  if ((frosted && !fold) || floatingBar) host.prepend(canvas)
  else host.append(canvas)
  // Give the engine the first visible variant before it starts linking.
  if (rail) view.parts = ['tab', 'lit']
  else if (fold) view.parts = ['bend', 'pass']
  else if (frosted) setCardParts(view, engine, cardHasFace(host))
  else if (input || clearButton && !host.hasAttribute('data-tint') && !host.hasAttribute('data-liquid')) {
    view.parts = separated ? ['face', 'lit', 'drops'] : ['face', 'lit']
  } else view.parts = merge ? ['drops'] : []
  engine.add(view)
  const tabLens = tabs ? bindGlassLens(host, engine) : undefined
  // bindAccordion dispatches this after all pill/tile positions are written,
  // including when only margins or corners changed and ResizeObserver is silent.
  const toolbar = shared && !carousel ? host.closest<HTMLElement>('[role="toolbar"]') : null
  if (toolbar) host.addEventListener('glass-follow',() => followToolbar(toolbar,engine),listen)
  if (fold || toolbar) {
    host.addEventListener('glass-measure', () => {
      measure(false)
      view.repaint = true
    }, listen)
  }
  if (fold && !overlay) {
    host.addEventListener('glass-accordion-light', () => {
      engine.light(view)
      view.repaint = true
    }, listen)
  }
  resize.observe(host)
  // Palette selection changes the light under the tab bar without changing
  // its size. Never observe another lens's canvas writes.
  const refreshMirrors = () => {
    view.repaint = true
    view.dirty = true
    engine.wake()
  }
  const palette = tabs && mirrors.length ? new MutationObserver(refreshMirrors) : undefined
  for (const peer of mirrors) {
    resize.observe(peer)
    palette?.observe(peer,{subtree:true,attributes:true,attributeFilter:['aria-pressed']})
    peer.addEventListener('transitionend',refreshMirrors,listen)
  }
  if (scopes) resize.observe(scopes.panel)
  if (businessSearch) host.addEventListener('glass-search-measure', () => measure(false), listen)
  if (flow && hoverTarget !== host) resize.observe(hoverTarget)
  visibility.observe(host)
  changes.observe(host, { childList: true, characterData: flow, attributes: true, subtree: true, attributeFilter: ['aria-label','aria-pressed', 'aria-current', 'aria-disabled', 'aria-busy','disabled', ...(staticButton || input ? ['class'] : []),'data-state','data-speed','data-tint','data-dot','data-pull','data-apart','data-accordion-tone'] })
  // The dock already owns selection, drag, action-only entries and velocity.
  // Track its real indicator instead of installing a second gesture handler.
  const follow = new MutationObserver(records => {
    if (frosted || merge) { measure(false); return }
    if (!records.some(r => r.target instanceof Element && r.target.classList.contains('bottom-nav__indicator'))) return
    const indicator = host.querySelector<HTMLElement>('.bottom-nav__indicator--travel')
    if (!indicator) { reset(); return }
    const center = Number.parseFloat(indicator.style.getPropertyValue('--mobile-dock-center'))
    if (Number.isFinite(center)) x.x = center
    else {
      const rect = indicator.getBoundingClientRect()
      x.x = rect.left + rect.width / 2 - host.getBoundingClientRect().left
    }
    const prop=(name: string) => Number.parseFloat(indicator.style.getPropertyValue('--mobile-dock-'+name))
    const w=prop('width'), h=prop('height'), up=prop('up'), size=prop('size')
    if (![w,h,up,size].every(Number.isFinite) || up < .002) { reset(); return }
    railFrame={w,h,up,size}
    active = true
    view.dirty = true
    engine.wake()
  })
  if (merge || (frosted && !fold && host.parentElement)) follow.observe(merge ? host : host.parentElement!, {attributes:true, attributeFilter:['class']})
  if (rail) document.fonts?.addEventListener('loadingdone', () => { railInkDirty=true;view.repaint=true;engine.wake() }, listen)
  if (rail) follow.observe(host, { attributes: true, subtree: true, attributeFilter: ['style', 'class'] })
  return {
    refresh() { measure(false); tabLens?.refresh() },
    remove() {
      tabLens?.remove()
      events.abort()
      if (merge) host.style.removeProperty('--glass-bend')
      resize.disconnect()
      changes.disconnect()
      scopes?.dispose()
      arrival?.dispose()
      neighbors?.disconnect()
      palette?.disconnect()
      follow.disconnect()
      visibility.disconnect()
      engine.remove(view)
      reset()
      canvas.remove()
      delete host.dataset.glassFace
      delete host.dataset.inlineClear
      delete host.dataset.glassHost
    }
  }
}

export function attachWebGlass(root: HTMLElement, staticOnly = false, stillSurface: 'glass' | 'css' = 'glass') {
  const supported = !!window.CanvasRenderingContext2D?.prototype.roundRect && CSS.supports('selector(:has(*))')
  let engine = !supported || staticOnly ? null : getGlassEngine()
  // Tracks own a Canvas 2D renderer even when the shared WebGL engine
  // is unavailable. The other controls keep their CSS treatment.
  // Tracks read the motion preference on each frame and snap to the pointer.
  // Popup morphs and travelling decorations stay on the static CSS path.
  // The theme supplies the same selector used by its fallback, including
  // prefixed business cards. Standalone component previews have no theme.
  const card = getComputedStyle(root).getPropertyValue('--mobile-glass-cards').trim()
    || '.glass-card--lit,.mobile-native-directory-grid,.mobile-card-surface,.mobile-group'
  const candidates = [segments, button, clearAction, dock, tracks, badge, action, group, card, accordion, overlayPanel, field, popup].join(',')
  const fallback = [button, clearAction, popup, action, group].join(',')
  // Static CSS keeps the theme's live enabled/disabled colours. Tracks still
  // observe the pointer and follow preference changes without a spring.
  const still = stillSurface === 'css' ? tracks
    : `${tracks},${card},:is(${badge},${button},${clearAction}):not(${popup},[data-glass-skip])`
  const materials = !supported ? (staticOnly ? '' : fallback)
    : staticOnly ? still : engine ? candidates : tracks + ',' + fallback
  if (!materials) return
  // A GlassDialog trigger may swell. Its footer is a flat set of actions
  // even when consumers supply a custom primary or secondary button.
  const activeSelectors = `:is(${materials}):not(.mobile-confirm__actions *, .mobile-action--link)`
  const controls = new Map<HTMLElement, NonNullable<ReturnType<typeof bind>> & {
    renderer?: GlassEngine
    clear?: boolean
    surface?: string
  }>()
  // A lost context invalidates all its lenses at once. Rebind after the engine
  // finishes releasing them, leaving live 2D tracks and popup handlers alone.
  let recoveryFrame: number | undefined
  function recover() {
    if (recoveryFrame !== undefined) return
    recoveryFrame = requestAnimationFrame(() => {
      recoveryFrame = undefined
      update()
    })
  }
  // Vue can reuse one button for both primary and secondary actions. The
  // lens captures its material when bound, even if both classes match.
  function changed(el: HTMLElement) {
    const mounted = controls.get(el)
    if (!mounted) return el.matches(activeSelectors)
    if (mounted.renderer && mounted.renderer !== engine) return true
    return !el.matches(activeSelectors) || (mounted.clear !== undefined && (mounted.clear !== isClearAction(el) || mounted.surface !== el.dataset.surface))
  }
  function update() {
    if (recoveryFrame !== undefined) return
    // Even an empty root may have cached a renderer lost on a different page.
    if (engine) engine = getGlassEngine()
    for (const [el, binding] of controls) if (!root.contains(el) || changed(el)) {
      binding.remove()
      controls.delete(el)
    }
    root.querySelectorAll<HTMLElement>(activeSelectors).forEach(el => {
      if (controls.has(el)) return
      // A pinned reading header has an opaque background. Use the shared
      // glass surface and press spring without drawing a lens over scrolling text.
      if (el.matches('.top-bar--sticky .top-bar__icon')) {
        if (!staticOnly) controls.set(el, bindGlassMotion(el, disabled))
        return
      }
      const track = el.matches(tracks)
      if (staticOnly && !engine && !track) engine = getGlassEngine()
      if (!engine && !staticOnly && el.matches(fallback)) {
        controls.set(el, bindGlassMotion(el, disabled))
        return
      }
      if (el.matches(popup)) {
        const mode = el.dataset.mobilePopup
        const opening = mode === 'grow' || mode === 'morph' ? mode : 'stretch'
        const decor = decoration(el)
        const mirrors = exampleMirrors(el)
        const morph = createMorph(mode === 'select', opening, opening === 'morph' && !el.hasAttribute('data-dropdown') ? 'bottom' : 'top',
          decor ? (back,left,top) => drawDom(back, decor, {origin:{left,top}}) : undefined,
          mirrors.length ? (around,box,reach) => {
            if (decor) drawAround(around,decor,box,reach,{})
            mirrorExamples(around,mirrors,box,reach)
          } : undefined)
        controls.set(el, bindPopupTrigger(el, morph, popupCSS))
        return
      }
      const binding = track ? bindTrack(el) : engine && bind(el, engine, staticOnly, card, recover)
      if (binding) controls.set(el, {
        ...binding, renderer: track ? undefined : engine ?? undefined,
        clear: isClearAction(el), surface: el.dataset.surface,
      })
    })
  }
  update()
  // A sheet inside the workspace inherits its palette in a later Vue
  // update. Read the final colours together, even if no control resized.
  let themeFrame: number | undefined
  function refreshTheme() {
    if (themeFrame !== undefined) return
    themeFrame = requestAnimationFrame(() => {
      themeFrame = undefined
      controls.forEach(c => c.refresh())
    })
  }
  const tree = new MutationObserver(records => {
    if (records.some(({ attributeName, target }) =>
      attributeName === 'class' && target !== root && target instanceof HTMLElement &&
      target.classList.contains('mobile-sheet--portal-glass')
    )) refreshTheme()
    if (records.some(({ type, target, addedNodes, removedNodes }) =>
      type === 'attributes'
        ? target instanceof HTMLElement && changed(target)
        : [...addedNodes, ...removedNodes].some(n => n instanceof HTMLElement && n.tagName !== 'CANVAS')
    )) update()
  })
  tree.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class','data-mobile-popup','data-material','data-surface'] })
  const theme = new MutationObserver(refreshTheme)
  theme.observe(root, { attributes: true, attributeFilter: ['class', 'style'] })
  return () => {
    tree.disconnect()
    theme.disconnect()
    if (recoveryFrame !== undefined) cancelAnimationFrame(recoveryFrame)
    if (themeFrame !== undefined) cancelAnimationFrame(themeFrame)
    controls.forEach(c => c.remove())
    controls.clear()
  }
}
