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
// Only the control's own labels, icons and colors enter the two textures.
import { drawAround, drawDom } from './vendor/liquid-glass/dom-snapshot'
import { bindTrack } from './web-glass-track'
import { bindPopupTrigger } from './web-glass-popup'
import { createMorph, popupCSS } from './vendor/liquid-glass/glass-popup'
import { getGlassEngine, lerp, SPRINGS, stepSpring, surfaceColorOf, type GlassEngine, type GlassView, type Rgb } from './vendor/liquid-glass/engine'

const segments = '.mobile-native-directory-tabs:not(.tabs--inline),.mobile-segmented--single-row.mobile-segmented--enabled,.mobile-appearance-mode__choices'
const dock = '.bottom-nav__bar--spring'
const clearAction = '.mobile-action[data-material="clear"],.mobile-calendar__action--cancel,.mobile-time__button--first,.mobile-evidence__add:not(.mobile-evidence__add--solid),.mobile-action[class*="-secondary-action"]'
const button = '.mobile-action[data-material="tinted"],.mobile-calendar__action--confirm,.mobile-action--primary,.login-form__workbench-submit,.mobile-action[class*="-primary-action"]'
const choices = ':scope > [aria-pressed]'
const disabled = '[aria-disabled="true"],[aria-busy="true"],:disabled,.mobile-action--disabled'
const tracks = '.glass-range,.mobile-checkbox__indicator:has(.mobile-checkbox__circle,.mobile-checkbox__square)'
const badge = '.glass-badge--flow'
const action = '.glass-action--on'
const field = '.mobile-field--grouped .mobile-field__textarea-wrap--framed:not(.mobile-field__input-wrap--surface),.login-wb-field.login-wb-lens,.mobile-field--grouped .mobile-field__input-wrap--single:not(.mobile-field__input-wrap--surface,.mobile-field__input-wrap--secret),.mobile-field__input-wrap--single.mobile-field__input-wrap--clearable,.mobile-search.mobile-search--liquid'
const popup = '[data-mobile-popup],.mobile-field--grouped .mobile-picker-trigger:not(.mobile-picker-trigger--compact,.mobile-picker-trigger--icon-only)'
const clear = '.mobile-field__clear,.mobile-search__clear,.login-wb-affordance[aria-label="清除账号"]'
const group = '.glass-buttons--lit,.glass-carousel--lit .glass-carousel__dots,.glass-carousel--lit .glass-carousel__play'
const card = '.glass-card--lit[data-backdrop]'
const slide = '.slide-confirm__track--glass:has(.slide-confirm__thumb)'
// Only explicit, aria-hidden decoration can be read into the lens. Never
// sample a form, its labels, business data or other page siblings.
function decoration(host:HTMLElement) {
  return host.closest('[data-glass-scene]')?.querySelector<HTMLElement>(':scope > [data-glass-decor][aria-hidden="true"]')
}
const candidates = [segments, button, clearAction, dock, tracks, badge, action, group, card, field, slide, popup].join(',')
const spring = () => ({ x: 0, v: 0 })
const limit = (x: number, max = 1) => Math.min(max, Math.max(0, x))
const rgb = (engine: GlassEngine, css: string): Rgb => {
  const [r, g, b] = engine.resolveColor(css)
  return [r, g, b]
}

function bind(host: HTMLElement, engine: GlassEngine) {
  const confirm = host.matches(slide)
  const flow = host.matches(badge)
  const merge = host.matches(action)
  const input = host.matches(field)
  const multiline = input && host.classList.contains('mobile-field__textarea-wrap')
  let insetField = false
  let separated = input && Boolean(host.querySelector(clear))
  const frosted = host.matches(card)
  const decor = frosted || input || flow || (confirm && host.dataset.mirror) || host.dataset.material === 'clear' ? decoration(host) : null
  const shared = host.matches(group)
  const carousel = shared ? host.closest('.glass-carousel--lit') : null
  const clearButton = !!carousel || host.matches(clearAction)
  const interactive = !carousel && (host.matches(button) || merge || shared || clearButton)
  const joined = spring()
  // GlassLayer scales the host (including its text) and compensates the
  // lens inside the canvas. Limit growth to six CSS pixels per side.
  const scale = { x:1, v:0 }
  const growth = (amount:number) => 1 + Math.min(amount, 12 / Math.max(width,1))
  let phase = 0, rate = 1, speed = .4, tint = .82, dot = '', corner = 999
  const rail = host.matches(dock)
  const tabs = rail || host.matches(segments)
  const vertical = tabs && host.classList.contains('mobile-segmented--vertical')
  const stacked = shared && (host.classList.contains('glass-buttons--vertical') || (host.classList.contains('glass-carousel__dots') && !!host.closest('.glass-carousel--vertical')))
  const axis = (e:PointerEvent) => vertical ? e.clientY : e.clientX
  const origin = () => vertical ? host.getBoundingClientRect().top : host.getBoundingClientRect().left
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:absolute;pointer-events:none;max-width:none;width:0;height:0;z-index:' + (confirm ? 2 : tabs || flow ? 5 : -1)
  const events = new AbortController()
  const listen = { signal: events.signal }
  const x = spring(), lift = spring(), hoverX = spring(), hoverY = spring()
  let width = 0, height = 0, cell = 0, goal = 0, selected = -1
  let pointer = -1, start = 0, dragging = false, hovering = false, active = false
  let hold = 0, blockClick = false
  let color: Rgb = [1, 1, 1], surface: Rgb = [1, 1, 1]
  let options: HTMLElement[] = []
  let track = '', ink = ''
  let darkCard = false
  const reset = () => {
    active = false
    delete host.dataset.glassMoving
    delete host.dataset.glassPaint
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  }
  // GlassLens measures item centres. Equal-width app rails keep the
  // inexpensive arithmetic path; fitted tabs interpolate their real widths.
  let fitted: {center:number; width:number}[] = []
  const center = (i: number) => fitted[i]?.center ?? 4 + cell * (i + .5)
  const clampToTrack = (local:number) => Math.max(center(0), Math.min(center(options.length-1), local))
  function tabWidth(local:number) {
    if (!fitted.length) return cell
    const right = fitted.findIndex(item => item.center >= local)
    if (right <= 0) return fitted[right === 0 ? 0 : fitted.length-1].width
    const a = fitted[right-1], b = fitted[right]
    return lerp(a.width,b.width,(local-a.center)/Math.max(1,b.center-a.center))
  }
  function measure(animate: boolean) {
    width = host.clientWidth
    height = host.clientHeight
    if (!width || !height) return
    const css = getComputedStyle(host)
    surface = rgb(engine, surfaceColorOf(host.parentElement))
    if (interactive) {
      view.pull = host.dataset.pull !== 'off'
      corner = parseFloat(css.borderTopLeftRadius) || 999
    }
    if (confirm) {
      goal = Number(host.dataset.slideOffset || 0)
      color = rgb(engine, '#ffffff')
    } else if (merge || shared || frosted || input || clearButton) {
      if (input) {
        insetField = css.getPropertyValue('--glass-inset-field').trim() === '1' || multiline
        separated = !multiline && Boolean(host.querySelector(clear))
        if (!animate && !host.hasAttribute('data-glass-paint')) joined.x = Number(separated)
      }
      color = rgb(engine, css.getPropertyValue(merge ? '--mobile-workspace-accent' : '--mobile-workspace-surface').trim() || '#fff')
      if (input || clearButton) color = .2126 * surface[0] + .7152 * surface[1] + .0722 * surface[2] > .5 ? [1,1,1] : [0,0,0]
      if (frosted) {
        darkCard = Boolean(host.closest('.mobile-appearance-dark'))
        color = darkCard ? rgb(engine, '#282828') : [1, 1, 1]
      }
    } else if (flow) {
      const painted = host.hasAttribute('data-glass-moving')
      if (painted) delete host.dataset.glassMoving
      track = css.backgroundColor
      ink = css.color
      dot = host.dataset.dot || ink
      speed = Number(host.dataset.speed ?? .4)
      tint = limit(Number(host.dataset.tint ?? .82))
      if (painted) host.dataset.glassMoving = ''
    } else if (tabs) {
      options = Array.from(host.querySelectorAll<HTMLElement>(rail ? ':scope > .bottom-nav__item' : choices))
      const next = options.findIndex(el => rail ? el.hasAttribute('aria-current') : el.getAttribute('aria-pressed') === 'true')
      if (next < 0 || options.length < 2 || options.length > 5 || (!rail && css.display !== 'grid')) {
        selected = -1
        reset()
        return
      }
      cell = ((vertical ? height : width) - 8) / options.length
      fitted = []
      if (host.classList.contains('mobile-segmented--fit')) {
        const from = origin()
        fitted = options.map(el => {
          const rect = el.getBoundingClientRect()
          const size = vertical ? rect.height : rect.width
          return {center:(vertical ? rect.top : rect.left)-from+size/2, width:size}
        })
      }
      if (!rail) host.style.setProperty('--segment-count', String(options.length))
      ink = (!rail && css.getPropertyValue('--lens-selected-ink').trim()) || css.getPropertyValue('--mobile-workspace-accent').trim() || getComputedStyle(options[next]).color
      track = css.backgroundColor
      color = rgb(engine, css.getPropertyValue('--mobile-workspace-surface').trim() || '#fff')
      if (!rail && animate && selected >= 0 && selected !== next) active = true
      goal = center(next)
      if (!active) { x.x = goal; x.v = 0 }
      selected = next
    } else {
      color = rgb(engine, css.backgroundColor)
    }
    view.dirty = true
    engine.wake()
  }
  // Same back/front split as GlassLens. Range measures the actual font run,
  // including the wrapper tags Uni adds around text in H5.
  function paint(back: CanvasRenderingContext2D, front: CanvasRenderingContext2D) {
    const box = host.getBoundingClientRect()
    back.fillStyle = 'rgb(' + surface.map(v => Math.round(v * 255)).join(',') + ')'
    back.fillRect(0, 0, width + 40, height + 64)
    back.fillStyle = track
    back.beginPath()
    back.roundRect(20, 16, width, height, vertical ? 24 : height / 2)
    back.fill()
    for (const option of options) {
      if (rail) {
        const mark = option.querySelector<HTMLElement>('.ai-mark')
        if (mark) {
          const image = mark.querySelector('img')
          const rect = mark.getBoundingClientRect()
          const left = 20 + rect.left - box.left, top = 16 + rect.top - box.top
          for (const layer of [back, front]) {
            layer.fillStyle = getComputedStyle(mark).backgroundColor
            layer.beginPath()
            layer.arc(left + rect.width / 2, top + rect.height / 2, rect.width / 2, 0, 2 * Math.PI)
            layer.fill()
            if (image?.naturalWidth && new URL(image.src, location.href).origin === location.origin) {
              layer.drawImage(image, left + rect.width * .12, top + rect.height * .12, rect.width * .76, rect.height * .76)
            }
          }
        }
        option.querySelectorAll('.mobile-icon__glyph,.bottom-nav__label').forEach(drawLabel)
      } else {
        option.querySelectorAll('.mobile-icon__glyph').forEach(drawLabel)
        const path = option.querySelector<SVGPathElement>('.glass-glyph path')
        if (path?.ownerSVGElement) {
          const bounds = path.ownerSVGElement.getBoundingClientRect()
          for (const layer of [back,front]) {
            layer.save()
            layer.translate(20+bounds.left-box.left,16+bounds.top-box.top)
            layer.scale(bounds.width/24,bounds.height/24)
            layer.strokeStyle = ink
            layer.lineWidth = 1.5
            layer.lineJoin = layer.lineCap = 'round'
            layer.stroke(new Path2D(path.getAttribute('d') || ''))
            layer.restore()
          }
        }
        drawLabel(option.querySelector('.mobile-segmented__label') || option.querySelector('uni-text') || option)
      }
    }
    function drawLabel(label: Element) {
      const range = document.createRange()
      range.selectNodeContents(label)
      const bounds = range.getBoundingClientRect()
      const text = label.textContent?.trim()
      if (!text || !bounds.width) return
      const style = getComputedStyle(label)
      for (const layer of [back, front]) {
        layer.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
        layer.fillStyle = ink
        layer.textAlign = 'center'
        const metrics = layer.measureText(text)
        const baseline = (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2 || parseFloat(style.fontSize) * .34
        layer.fillText(text, 20 + bounds.left - box.left + bounds.width / 2, 16 + bounds.top - box.top + bounds.height / 2 + baseline)
      }
    }
  }
  const view: GlassView = {
    canvas, ctx, dirty: true, visible: false, button:interactive, pull:interactive,
    step(dt, still) {
      if (interactive && (still || !view.visible)) {
        scale.x = view.grow = 1
        scale.v = lift.x = lift.v = hoverX.x = hoverX.v = hoverY.x = hoverY.v = 0
      }
      if (!view.visible || still || !width || (tabs && !active)) return false
      if (frosted && decor && host.dataset.backdrop === 'live') {
        view.repaint = true
        return true
      }
      if (flow) {
        rate += ((hovering ? 3.5 : 1) - rate) * Math.min(1, dt * 1.6)
        phase = (phase + dt * speed * rate) % 1
        view.repaint = true
        return true
      }
      const merging = (merge || input) && stepSpring(joined, input ? Number(separated) : Number(host.classList.contains('glass-action--merged')), SPRINGS.slide, dt)
      const moving = (confirm || (tabs && !rail)) && stepSpring(x, goal, dragging || (confirm && pointer >= 0) ? SPRINGS.drag : SPRINGS.slide, dt)
      const open = rail ? active : !input && !frosted && (pointer >= 0 || (interactive && view.held === true) || (moving && Math.abs(goal - x.x) > 1))
      const rising = stepSpring(lift, open ? 1 : 0, SPRINGS.press, dt)
      const a = stepSpring(hoverX, hovering ? 1 : 0, SPRINGS.hoverX, dt)
      const b = stepSpring(hoverY, hovering ? 1 : 0, SPRINGS.hoverY, dt)
      const scaling = interactive && stepSpring(scale, open ? growth(.08) : hovering ? growth(.04) : 1, SPRINGS.press, dt)
      if (interactive) view.grow = scale.x
      if (tabs && !moving && !rising && !open) reset()
      return moving || rising || merging || a || b || scaling
    },
    lens() {
      if (!width || !height || (tabs ? !active || selected < 0 : !merge && host.matches(disabled))) return null
      const bounds = host.getBoundingClientRect()
      const p = limit(lift.x), swell = limit(lift.x, 1.15)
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
              if (decor) drawDom(back,decor,{origin:bounds})
              back.globalAlpha = tint
              back.fillStyle = track
              back.fillRect(-6,-8,width+12,height+8+bottom)
              back.globalAlpha = 1
              back.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
              back.textAlign = 'left'
              back.textBaseline = 'middle'
              const title = label.textContent || ''
              const period = back.measureText(title).width + 12
              for (let dx = -phase*period-period; dx < width+period; dx += period) {
                back.fillStyle = ink
                back.fillText(title,dx+6,height/2+.5)
                back.fillStyle = dot
                back.fillRect(dx-2,height/2-1.5,4,4)
              }
            },
            refract:19.8, magnify:.1, dispersion:.12, blurCenter:0, blurEdge:2.2, frost:0
          }
        }
      }
      if (confirm) {
        const thumb = host.querySelector<HTMLElement>('.slide-confirm__thumb')
        if (!thumb) return null
        const d = thumb.offsetWidth
        const speed = limit(Math.abs(x.v) / 1350)
        const center = thumb.getBoundingClientRect().left - bounds.left + d / 2
        const r = d / 2 * (1 + .12 * swell)
        return {
          left:-20, top:-16, width:width+40, height:height+64, unit:d/80,
          cx:20+center, cy:16+height/2, hx:r*(1+.2*speed), hy:r*(1-.12*speed), radius:999,
          bodyX:0, bevel:lerp(33.6,55.8,p), shadow:.12*lerp(.55,1,p),
          shadowSoftness:30.6*lerp(.6,1,p), shadowOffset:19.8*lerp(.5,1,p),
          strength:1, color, surface, edgeClear:0, cursorLight:true, pointerLight:true,
          screenX:bounds.left+center, screenY:bounds.top+height/2,
          reflection:decor ? { height:d, paint(around,reach) {
            drawAround(around,decor,{left:bounds.left-20,top:bounds.top-16,width:width+40,height:height+64},reach,{})
          }} : undefined,
          refraction:{
            paint(back) {
              back.translate(20,16)
              drawDom(back,host,{origin:bounds,skip:node => node===thumb || node===canvas})
            },
            refract:lerp(6,37,p)*.9*lerp(.06,1,p), magnify:.12*p, dispersion:.12*p,
            blurCenter:lerp(4,.35,p), blurEdge:lerp(4,2.2,p), frost:1-p
          }
        }
      }
      const split = input ? limit(joined.x) : merge ? 1 - limit(joined.x) : 0
      const gap = height * 1.25 * split
      const h = vertical ? tabWidth(x.x) : tabs ? height - 8 : height
      const cx = tabs && !vertical ? x.x : width / 2
      const cy = vertical ? x.x : height / 2
      const size = Math.max(.5,scale.x)
      const zoom = lerp(1,growth(.08),Math.max(-.12,Math.min(1.15,lift.x))) / size
      const hover = h * .08 / size
      const hx = interactive ? width / 2 * zoom + hover * hoverX.x : input || frosted ? width / 2 : tabs ? (vertical ? width - 8 : tabWidth(x.x)) / 2 * (1 + .12 * swell) : width / 2 + 2 * hoverX.x + 3 * swell
      const hy = interactive ? h / 2 * zoom + hover * hoverY.x : input || frosted ? h / 2 : h / 2 * (1 + (tabs ? (rail ? .22 : .35) * swell : .1 * swell + .07 * hoverY.x))
      // GlassInput and GlassSearch use the same clear, non-swelling GlassLayer.
      // Keep its cast shadow outside the field and away from the caret layer.
      if (input) {
        // Keep the 48px rim on an extended multiline field. GlassInput
        // borrows Card's full shadow only when it stands on its own.
        const unit = (multiline ? 48 : h) / 120
        const softness = 34 * .6 * (insetField ? 1 : 4.17)
        const offset = 22 * .5 * (insetField ? 1 : 1.82)
        const spread = Math.ceil(unit * softness * 1.5) + 8
        // An oversized absolute canvas contributes to scrollWidth in WebViews.
        const side = Math.max(0, Math.floor(Math.min(spread, bounds.left, document.documentElement.clientWidth - bounds.right)))
        const top = Math.ceil(spread / 3)
        const bottom = Math.round(unit * (offset * 1.6 + softness * 1.5) + h * .08) + 12
        const scene = host.parentElement
        return {
          left: -side, top: -top, width: width + 2 * side, height: h + top + bottom,
          cx: cx + side, cy: h / 2 + top, hx: hx - gap / 2, hy, radius: multiline ? 24 : 999, bodyX: -gap / 2,
          droplet: split > .001 ? { x: width / 2 - h / 2, r: hy, k: h * split * (.18 + .32 * (1 - split)) } : undefined,
          unit, bevel: 120 * .42, shadow: .12 * .55 * (insetField ? 1 : 1.74), shadowSoftness: softness,
          shadowOffset: offset, shadowFlush: !insetField, strength: 1,
          // Fields in a mixed form use the resting GlassPopup lens, including Date and Select.
          tune: insetField ? { frostEdge: 1.15, bendCurve: 1.6 } : { inner: .25, reflection: .25, caustic: .25, rim: .75, mirror: .25, saturation: 2 },
          outline: insetField ? undefined : { color: [0, 0, 0], alpha: .13, width: .85 },
          color, surface, edgeClear: .2,
          pointerLight: true, cursorLight: true, screenX: bounds.left + cx, screenY: bounds.top + h / 2,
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
            refract: 44, magnify: 0, dispersion: .12, blurCenter: .35, blurEdge: 2.2, frost: insetField ? .6 : .74, blur: insetField ? 0 : 3.5,
          },
        }
      }
      // Keep the cast shadow below full-width controls without creating a
      // horizontal scroll range. Textured controls use a fixed paint origin.
      const side = tabs || frosted ? 20
        : Math.max(0, Math.floor(Math.min(20, bounds.left, document.documentElement.clientWidth - bounds.right)))
      return {
        left: -side, top: -16, width: width + 2 * side, height: height + 64,
        cx: cx + side, cy: cy + 16, hx: hx - gap/2, hy, radius: frosted ? 28 : stacked ? 24 : corner, bodyX: -gap/2,
        droplet: split > .01 ? { x: width/2 - h/2, r: h/2, k: h * split * (.18 + .32*(1-split)) } : undefined,
        unit: (stacked ? width : h) / (tabs ? 80 : 120),
        bevel: frosted ? Math.min(50.4, 28 * 120 / h * 1.2) : tabs ? lerp(33.6, 55.8, p) : lerp(50.4, 62, p),
        band: frosted ? 50.4 * .35 * .7 : undefined,
        shadow: frosted ? 0 : .12 * lerp(.55, 1, p), shadowSoftness: (tabs ? 30.6 : stacked ? 11.9 : 34) * lerp(.6, 1, p),
        shadowOffset: (tabs ? 19.8 : stacked ? 7.7 : 22) * lerp(.5, 1, p), strength: tabs ? p : frosted ? .0001 : 1,
        color, surface, edgeClear: tabs ? 0 : .2, pointerLight: true, cursorLight: !frosted,
        tune: frosted ? { frostEdge:1, saturation:1.5, bendDepth:.7, bendCurve:12 } : undefined,
        border: frosted && darkCard ? [1,1,1] : undefined, borderAlpha:.45, borderWidth:.95,
        outline: frosted && darkCard ? { color:[0,0,0], width:.1, alpha:.17 } : undefined,
        screenX: bounds.left + cx, screenY: bounds.top + cy,
        // Bend is explicitly opted into for non-sensitive slides only.
        reflection: carousel && carousel.hasAttribute('data-glass-carousel-bent') ? {
          height:stacked ? width : height, live:true,
          paint(around,reach) {
            const face=carousel.querySelector('.glass-carousel__face--current')
            if (face && !face.querySelector('input,textarea,video,[contenteditable]')) {
              drawAround(around,face,{left:bounds.left-side,top:bounds.top-16,width:width+side*2,height:height+64},reach,{})
            }
          }
        } : clearButton && decor ? {
          height:h,
          paint(around,reach) {
            // Keep the same mirror geometry as GlassLayer, restricted to
            // the explicit decoration. Never walk a form or its siblings.
            drawAround(around,decor,{left:bounds.left-side,top:bounds.top-16,width:width+side*2,height:height+64},reach,{})
          }
        } : undefined,
        refraction: frosted ? {
          paint(back) {
            const scene = host.parentElement
            if (!scene) return
            if (decor) {
              back.fillStyle = 'rgb(' + surface.map(v => Math.round(v * 255)).join(',') + ')'
              back.fillRect(0,0,width+40,height+64)
              drawDom(back, decor, {origin:{left:bounds.left-20,top:bounds.top-16}})
              return
            }
            // The decorated background belongs to the direct parent only. Skip
            // every child, including the card and all of its business content.
            drawDom(back, scene, { origin:{left:bounds.left-20,top:bounds.top-16}, skip: node => node !== scene })
          },
          radial:.065, blur:3, blurMix:1, refract:0, magnify:0, dispersion:0, blurCenter:0, blurEdge:0, frost:darkCard ? .62 : .85,
        } : clearButton ? {
          paint(back) {
            back.fillStyle = 'rgb(' + surface.map(v => Math.round(v * 255)).join(',') + ')'
            back.fillRect(0, 0, width + 2 * side, height + 64)
            if (decor) drawDom(back,decor,{origin:{left:bounds.left-side,top:bounds.top-16}})
          },
          refract:lerp(44,37,p), magnify:0, dispersion:.12, blurCenter:.35, blurEdge:2.2,
          frost:limit(Number(host.dataset.tint ?? .6)),
        } : tabs ? {
          paint, refract: lerp(6, rail ? 22 : 37, p) * .9 * lerp(.06, 1, p),
          magnify: .12 * p, dispersion: .12 * p, blurCenter: lerp(4, .15, p),
          blurEdge: lerp(4, 2.2, p), frost: 1 - p,
        } : undefined,
      }
    },
    drawn() {
      if (flow || (tabs && active)) host.dataset.glassMoving = ''
      else if (!tabs) host.dataset.glassPaint = ''
    },
    lost() { events.abort(); clearTimeout(hold); reset(); delete host.dataset.glassHost },
  }
  function release(e?: PointerEvent) {
    if (pointer < 0 || (e && pointer !== e.pointerId)) return
    clearTimeout(hold)
    pointer = -1
    if (tabs && dragging && e?.type === 'pointerup') {
      const idx = options.reduce((near,_,i) =>
        Math.abs(goal-center(i)) < Math.abs(goal-center(near)) ? i : near, 0)
      const dest = options[idx]
      if (dest && idx !== selected && !dest.matches(disabled)) dest.click()
      blockClick = true
    }
    dragging = false
    if (tabs) goal = center(selected)
    engine.wake()
  }
  host.addEventListener('click', e => {
    if (blockClick && e.detail > 0) { e.preventDefault(); e.stopImmediatePropagation() }
    blockClick = false
  }, { capture: true, signal: events.signal })
  host.addEventListener('pointerdown', e => {
    if (rail || !e.isPrimary || e.button !== 0 || host.matches(disabled) || (tabs && selected < 0)) return
    blockClick = false
    pointer = e.pointerId
    start = axis(e)
    const local = start - origin()
    if (tabs && Math.abs(local - goal) > tabWidth(goal) / 2) {
      hold = window.setTimeout(() => {
        active = true
        goal = clampToTrack(local)
        engine.wake()
      }, 100)
    } else active = true
    engine.wake()
  }, listen)
  const hoverTarget = flow ? host.offsetParent as HTMLElement || host : host
  hoverTarget.addEventListener('pointerenter', e => { hovering = !tabs && e.pointerType === 'mouse'; engine.wake() }, listen)
  hoverTarget.addEventListener('pointerleave', () => { hovering = false; engine.wake() }, listen)
  window.addEventListener('pointermove', e => {
    if (!tabs || pointer !== e.pointerId || (!dragging && Math.abs(axis(e) - start) < 4)) return
    clearTimeout(hold)
    dragging = active = true
    goal = clampToTrack(axis(e) - origin())
    engine.wake()
  }, listen)
  window.addEventListener('pointerup', release, listen)
  window.addEventListener('pointercancel', release, listen)
  window.addEventListener('blur', () => release(), listen)
  const resize = new ResizeObserver(() => measure(false))
  const changes = new MutationObserver(() => {
    if (!merge && host.matches(disabled)) reset()
    measure(true)
  })
  const visibility = new IntersectionObserver(([entry]) => {
    view.visible = entry.isIntersecting
    if (view.visible) measure(false)
    else { release(); reset() }
  })
  host.dataset.glassHost = confirm ? 'slide' : input ? 'input' : frosted ? 'card' : shared ? 'group' : merge ? 'action' : flow ? 'badge' : rail ? 'dock' : tabs ? 'tabs' : 'button'
  canvas.dataset.glassLens = ''
  host.append(canvas)
  engine.add(view)
  resize.observe(host)
  visibility.observe(host)
  changes.observe(host, { childList: true, attributes: true, subtree: true, attributeFilter: ['aria-pressed', 'aria-current', 'aria-disabled', 'aria-busy','data-slide-offset','data-speed','data-tint','data-dot','data-pull'] })
  // The dock already owns selection, drag, action-only entries and velocity.
  // Track its real indicator instead of installing a second gesture handler.
  const follow = new MutationObserver(records => {
    if (frosted || merge) { measure(false); return }
    if (!records.some(r => r.target instanceof Element && r.target.classList.contains('bottom-nav__indicator'))) return
    const indicator = host.querySelector<HTMLElement>('.bottom-nav__indicator--travel')
    if (!indicator) { reset(); return }
    const rect = indicator.getBoundingClientRect()
    x.x = rect.left + rect.width / 2 - host.getBoundingClientRect().left
    if (!active) lift.x = .5
    active = true
    view.dirty = true
    engine.wake()
  })
  if (merge || (frosted && host.parentElement)) follow.observe(merge ? host : host.parentElement!, {attributes:true, attributeFilter:['class']})
  if (rail) follow.observe(host, { attributes: true, subtree: true, attributeFilter: ['style', 'class'] })
  return {
    refresh: () => measure(false),
    remove() {
      events.abort()
      clearTimeout(hold)
      resize.disconnect()
      changes.disconnect()
      follow.disconnect()
      visibility.disconnect()
      engine.remove(view)
      reset()
      canvas.remove()
      host.style.removeProperty('--segment-count')
      delete host.dataset.glassHost
    }
  }
}

export function attachWebGlass(root: HTMLElement) {
  if (!CanvasRenderingContext2D.prototype.roundRect || !CSS.supports('selector(:has(*))')) return
  const engine = getGlassEngine()
  if (!engine) return
  const controls = new Map<HTMLElement, NonNullable<ReturnType<typeof bind>>>()
  function update() {
    for (const [el, binding] of controls) if (!root.contains(el) || !el.matches(candidates)) {
      binding.remove()
      controls.delete(el)
    }
    root.querySelectorAll<HTMLElement>(candidates).forEach(el => {
      if (controls.has(el)) return
      if (el.matches(popup)) {
        const mode = el.dataset.mobilePopup
        const opening = mode === 'grow' || mode === 'morph' ? mode : 'stretch'
        const decor = decoration(el)
        const morph = createMorph(mode === 'select', opening, opening === 'morph' && !el.hasAttribute('data-dropdown') ? 'bottom' : 'top',
          decor ? (back,left,top) => drawDom(back, decor, {origin:{left,top}}) : undefined)
        controls.set(el, bindPopupTrigger(el, morph, popupCSS))
        return
      }
      const binding = el.matches(tracks) ? bindTrack(el) : bind(el, engine!)
      if (binding) controls.set(el, binding)
    })
  }
  update()
  const tree = new MutationObserver(records => {
    if (records.some(({ type, target, addedNodes, removedNodes }) =>
      type === 'attributes'
        ? target instanceof HTMLElement && controls.has(target) !== target.matches(candidates)
        : [...addedNodes, ...removedNodes].some(n => n instanceof HTMLElement && n.tagName !== 'CANVAS')
    )) update()
  })
  tree.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class','data-mobile-popup'] })
  const theme = new MutationObserver(() => controls.forEach(c => c.refresh()))
  theme.observe(root, { attributes: true, attributeFilter: ['class', 'style'] })
  return () => {
    tree.disconnect()
    theme.disconnect()
    controls.forEach(c => c.remove())
    controls.clear()
  }
}
