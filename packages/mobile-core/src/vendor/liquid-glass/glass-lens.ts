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
// Adapted from bilalgursen/liquid-glass glass-lens.tsx (38ed8b9).
// The host owns selection and labels. This binding owns only the two visual layers.
import { faceOf } from './glass-surface'
import { drawAround, drawDom, wrappedTextLines } from './dom-snapshot'
import { SPRINGS, clamp, type GlassEngine, lerp, stepSpring, rgbCss, settled, surfaceColorOf, type GlassView, type Rgb, type Spring } from './engine'

/** One option is designed 80 units tall; the optics are scaled to the slider's 120-unit lens. */
const OPTION_UNITS = 80
const OPTICS = (OPTION_UNITS * 1.35) / 120
/** The lens swells while it travels: width +12 %, height +35 %. */
const TRAVEL_W = 0.12
const TRAVEL_H = 0.35
/** A press on another option is held this long (ms) before glass appears under it; a quicker click sends the lens travelling. */
const HOLD = 100
/** The click that chooses comes right after the press is let go: this long (ms) without one, and the glass that appeared goes out. */
const GRACE = 80

/** An option's centre and size; `r` = its corner radius in px, null for a pill. */
type Box = { x: number; y: number; w: number; h: number; r: number | null }

/** The corner radius of `el` in px (`rounded-lg`, `50%`) on a w × h box. */
function cornerOf(el: Element, w: number, h: number) {
  const v = getComputedStyle(el).borderTopLeftRadius
  return v.endsWith('%') ? (Math.min(w, h) * parseFloat(v)) / 100 : parseFloat(v) || 0
}

const svgCache = new WeakMap<Element, Map<string, HTMLImageElement>>()

function drawSvg(ctx: CanvasRenderingContext2D, el: SVGSVGElement, color: string, x: number, y: number, w: number, h: number, redraw: () => void) {
  let byColor = svgCache.get(el)
  if (!byColor) svgCache.set(el, (byColor = new Map()))
  let img = byColor.get(color)
  if (!img) {
    const clone = el.cloneNode(true) as SVGSVGElement
    clone.removeAttribute('class')
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', String(w))
    clone.setAttribute('height', String(h))
    clone.style.color = color
    img = new Image()
    img.onload = redraw
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`
    byColor.set(color, img)
  }
  if (img.complete && img.naturalWidth) ctx.drawImage(img, x, y, w, h)
}

const visible = (c: string) => !!c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c) && !/\/\s*0\)$/.test(c)

/**
 * Paints the container into `back` (everything beneath the lens) and the labels into `front` in
 * the selected colour. `through` is the colour a label has beneath the clear lens. A layer that is
 * not shown is null. (GlassTabBar paints its tabs with it too.)
 */
export function paintOptions(
  back: CanvasRenderingContext2D | null,
  front: CanvasRenderingContext2D | null,
  root: HTMLElement,
  selectedColor: string,
  through: (own: string) => string,
  redraw: () => void,
) {
  const o = root.getBoundingClientRect()
  const range = document.createRange()
  /** The text as the page shows it (`uppercase` tabs). */
  const cased = (raw: string, how: string) => {
    if (how !== 'uppercase' && how !== 'lowercase') return raw
    let lang: string | undefined
    try {
      lang = Intl.getCanonicalLocales(document.documentElement.lang)[0]
    } catch {
      // Not a language tag: the default locale's rules apply.
    }
    return how === 'uppercase' ? raw.toLocaleUpperCase(lang) : raw.toLocaleLowerCase(lang)
  }
  const walk = (el: Element) => {
    if (el instanceof HTMLCanvasElement || el.hasAttribute('data-glass-highlight')) return
    const st = getComputedStyle(el)
    if (st.display === 'none' || st.visibility === 'hidden') return
    const r = el.getBoundingClientRect()
    const x = r.left - o.left
    const y = r.top - o.top
    if (el instanceof SVGSVGElement) {
      if (r.width < 1 || r.height < 1) return
      if (back) drawSvg(back, el, through(st.color), x, y, r.width, r.height, redraw)
      if (front) drawSvg(front, el, selectedColor, x, y, r.width, r.height, redraw)
      return
    }
    if (back && st.display !== 'contents' && r.width > 1 && r.height > 1) {
      // (Read on every frame of a lens that moves: a style is asked for only what it takes to know that nothing shows.)
      const fill = st.backgroundColor
      const bw = st.borderTopStyle === 'none' ? 0 : parseFloat(st.borderTopWidth) || 0
      const line = bw > 0 ? st.borderTopColor : ''
      const radius = visible(fill) || visible(line) ? Math.min(parseFloat(st.borderTopLeftRadius) || 0, r.width / 2, r.height / 2) : 0
      if (visible(fill)) {
        back.beginPath()
        back.roundRect(x, y, r.width, r.height, radius)
        back.fillStyle = fill
        back.fill()
      }
      if (visible(line)) {
        back.beginPath()
        back.roundRect(x + bw / 2, y + bw / 2, r.width - bw, r.height - bw, Math.max(0, radius - bw / 2))
        back.lineWidth = bw
        back.strokeStyle = line
        back.stroke()
      }
    }
    for (const n of el.childNodes) {
      if (n instanceof Element) walk(n)
      else if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) {
        range.selectNodeContents(n)
        const lines = range.getClientRects().length > 1
          ? wrappedTextLines(n, n.textContent, range)
          : [{ raw: n.textContent, rect: range.getBoundingClientRect() }]
        for (const ctx of [back, front]) {
          if (!ctx) continue
          ctx.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`
          ctx.letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing
          ctx.textAlign = 'left'
          ctx.textBaseline = 'alphabetic'
          ctx.fillStyle = ctx === back ? through(st.color) : selectedColor
          for (const { raw, rect: m } of lines) {
            if (m.width < 1) continue
            const text = cased(raw.trim(), st.textTransform)
            const mt = ctx.measureText(text)
            ctx.fillText(text, m.left - o.left, m.top - o.top + (m.height - mt.fontBoundingBoxAscent - mt.fontBoundingBoxDescent) / 2 + mt.fontBoundingBoxAscent)
          }
        }
      }
    }
  }
  walk(root)
}

export function bindGlassLens(root: HTMLElement, engine: GlassEngine) {
  const glass = root.dataset.surface ?? 'hybrid'
  const overGlass = glass !== 'liquid'
  const frosted = glass === 'frosted'
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.dataset.glassLens = ''
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:absolute;z-index:30;pointer-events:none;max-width:none;width:0;height:0'
  const hl = document.createElement('span')
  hl.dataset.glassHighlight = ''
  hl.setAttribute('aria-hidden', 'true')
  hl.style.cssText = 'position:absolute;pointer-events:none'
  root.append(hl, canvas)
  const selected = () => root.querySelector<HTMLElement>(':scope > [aria-pressed="true"]')
  const ink = (el: Element) => getComputedStyle(el.querySelector('.mobile-segmented__label,.tab-label,.mobile-appearance-mode__label') ?? el).color
  const disabled = ':disabled,[aria-disabled="true"],[data-disabled]'
  let blockClick = false
  let colorTimer = 0
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  let target: Box | null = null
  let active = false
  let vertical = false
  let pressed = false
  /** The one pointer a press follows: a second finger on the options changes nothing. */
  let finger = -1
  /** Whether the selection last changed by a key (an arrow): the lens is there at once then, as a key is pressed often. */
  let byKey = false
  /** Drag coordinates along the container; after `appear()`, the cross-axis coordinate stays where the press landed. */
  let dragX: number | null = null
  let dragY: number | null = null
  /** Glass that appeared under a press on another option, apart from the selection: nothing is chosen yet. */
  let apart = false
  /** That glass going out again: the press ended and chose nothing. */
  let leaving = false
  let holdTimer = 0
  let graceTimer = 0
  /** The selected highlight, faded out while the glass is apart from it. */
  let fade: Animation | null = null
  let color: Rgb = [0, 0, 0]
  let surface: Rgb = [1, 1, 1]
  let selectedColor = 'white'
  /** The track the options sit on, as the clear lens shows it. */
  let track: Rgb = [1, 1, 1]
  const luminance = (c: readonly number[]) => {
    const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  /** How well a colour reads on the track: its contrast with it, 1 to 21. */
  const reads = (css: string) => {
    const c = engine.resolveColor(css)
    const a = luminance([0, 1, 2].map((i) => lerp(track[i], c[i], c[3])))
    const b = luminance(track)
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  }
  // Beneath the clear lens a label takes the selected colour too, so the colour changes at the
  // lens's edge. Not where the label would be lost on the track: there it keeps its own.
  const through = (own: string) => (reads(selectedColor) >= reads(own) ? selectedColor : own)
  const mx: Spring = { x: 0, v: 0 }
  const my: Spring = { x: 0, v: 0 }
  const mw: Spring = { x: 0, v: 0 }
  const mh: Spring = { x: 0, v: 0 }
  /** Corner radius (px) of a rounded-rectangle lens; it travels with the size. */
  const mr: Spring = { x: 0, v: 0 }
  const press: Spring = { x: 0, v: 0 }
  /** The size of glass that appears apart from the selection: it grows out of the press, 0 to 1. */
  const bud: Spring = { x: 1, v: 0 }
  const place = (b: Box) => {
    mx.x = b.x
    my.x = b.y
    mw.x = b.w
    mh.x = b.h
    mr.x = b.r ?? Math.min(b.w, b.h) / 2
    mx.v = my.v = mw.v = mh.v = mr.v = 0
  }
  const options = () =>
    [...root.querySelectorAll<HTMLElement>(':scope > [aria-pressed]')].map((el) => {
      const a = root.getBoundingClientRect()
      const b = el.getBoundingClientRect()
      return { el, x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, w: b.width, h: b.height }
    })
  const isColumn = (list: ReturnType<typeof options>) =>
    list.length >= 2 &&
    Math.min(...list.map((o) => o.x + o.w / 2)) > Math.max(...list.map((o) => o.x - o.w / 2)) &&
    Math.max(...list.map((o) => o.y)) - Math.min(...list.map((o) => o.y)) > 0.5
  const syncOrientation = () => {
    const attr = root.getAttribute('aria-orientation') ?? root.getAttribute('data-orientation')
    vertical = attr === 'vertical' || attr === 'horizontal' ? attr === 'vertical' : isColumn(options())
    root.style.touchAction = vertical ? 'pan-x' : 'pan-y'
  }
  const clampGoal = (x: number, y: number, all: ReturnType<typeof options>, near: ReturnType<typeof options>[number], r: number | null): Box => {
    if (vertical) {
      const ys = all.map((o) => o.y)
      return { x: near.x, y: clamp(y, Math.min(...ys), Math.max(...ys)), w: near.w, h: near.h, r }
    }
    const xs = all.map((o) => o.x)
    return { x: clamp(x, Math.min(...xs), Math.max(...xs)), y: near.y, w: near.w, h: near.h, r }
  }
  const nearest = (x: number, y: number, list = options()) => {
    const col = vertical && isColumn(list)
    let best: ReturnType<typeof options>[number] | null = null
    let d = Infinity
    for (const o of list) {
      const dd = vertical
        ? Math.abs(o.y - y) + (col ? 0 : Math.max(0, Math.abs(o.x - x) - o.w / 2) * 4)
        : Math.abs(o.x - x) + Math.abs(o.y - y) * 4
      if (dd < d) {
        d = dd
        best = o
      }
    }
    return best
  }
  const stop = () => {
    active = false
    press.x = press.v = 0
    apart = leaving = false
    bud.x = 1
    bud.v = 0
    fade?.cancel()
    fade = null
    if (target) place(target)
    page.canvas.width = page.canvas.height = 0
    page.stale = true
    delete root.dataset.glassMoving
    delete root.dataset.glassTraveling
    view.dirty = true
    clearTimeout(colorTimer)
    colorTimer = window.setTimeout(() => {
      const el = selected()
      if (!active && el) selectedColor = ink(el)
    }, 400)
  }
  let wasTraveling = false
  const start = () => {
    if (active || !target) return
    place(target)
    active = true
    page.stale = true
  }

  // A lens over a track of glass: the page behind the track, pictured once for each place the track is seen at.
  const page = { canvas: document.createElement('canvas'), key: '', stale: true }
  const again = () => {
    view.dirty = true
    engine.wake()
  }
  /** What lies under it: the page, the track's own glass over it, and the pill as far as the lens has not cleared. */
  const paintTrack = (back: CanvasRenderingContext2D, room: { x: number; top: number; bottom: number }, pill: Path2D, clearing: number) => {
    const r = root.getBoundingClientRect()
    const w = root.offsetWidth + 2 * room.x
    const h = root.offsetHeight + room.top + room.bottom
    const dpr = back.getTransform().a
    const at = { left: r.left - room.x, top: r.top - room.top }
    const key = `${Math.round(at.left)}:${Math.round(at.top)}:${w}:${h}:${dpr}`
    if (page.stale || page.key !== key) {
      page.stale = false
      page.key = key
      page.canvas.width = Math.round(w * dpr)
      page.canvas.height = Math.round(h * dpr)
      const pc = page.canvas.getContext('2d')!
      pc.setTransform(dpr, 0, 0, dpr, 0, 0)
      const under = engine.resolveColor(surfaceColorOf(root.parentElement))
      pc.fillStyle = rgbCss([under[0], under[1], under[2]])
      pc.fillRect(0, 0, w, h)
      drawDom(pc, root, {
        origin: at,
        region: { ...at, right: at.left + w, bottom: at.top + h },
        skip: (el) => el === root || el.hasAttribute('data-glass-skip'),
        onStale: () => {
          page.stale = true
          again()
        },
      })
    }
    back.drawImage(page.canvas, -room.x, -room.top, w, h)
    const glass = root.querySelector<HTMLCanvasElement>(':scope > canvas')
    if (glass && glass !== canvas && glass.width > 1) back.drawImage(settled(glass), parseFloat(glass.style.left), parseFloat(glass.style.top), parseFloat(glass.style.width), parseFloat(glass.style.height))
    const highlight = clearing < 1 && root.querySelector('[data-glass-highlight]')
    if (highlight) {
      back.globalAlpha = 1 - clearing
      back.fillStyle = getComputedStyle(highlight).backgroundColor
      back.fill(pill)
      back.globalAlpha = 1
    }
  }

  const view: GlassView = {
    canvas,
    ctx,
    dirty: false,
    visible: false,
    step: (dt, still) => {
      if (!active || !target) return false
      if (still) {
        stop()
        return false
      }
      let goal: Box = target
      const dragging = dragX !== null || dragY !== null
      if (dragging) {
        const all = options()
        const px = dragX ?? mx.x
        const py = dragY ?? my.x
        const near = nearest(px, py, all)
        if (near && all.length) goal = clampGoal(px, py, all, near, target.r)
      } else if (apart) goal = { x: mx.x, y: my.x, w: mw.x, h: mh.x, r: target.r } // Let go, it stays where it appeared.
      const spring = dragging ? SPRINGS.drag : SPRINGS.slide
      const a = stepSpring(mx, goal.x, spring, dt)
      const b = stepSpring(my, goal.y, spring, dt)
      const c = stepSpring(mw, goal.w, spring, dt)
      const d = stepSpring(mh, goal.h, spring, dt)
      const f = goal.r !== null && stepSpring(mr, goal.r, spring, dt)
      // The lens stays clear until it is within 6 % of an option's size along its axis from its target.
      const traveling = !dragging && Math.hypot(mx.x - goal.x, my.x - goal.y) > (vertical ? target.h : target.w) * 0.06
      // A lens that arrives by itself is lit softly as it lands (the engine's rule, above GLOW).
      if (wasTraveling && !traveling && !pressed && !apart && !leaving) engine.light(view, { brief: true })
      wasTraveling = traveling
      // Glass apart from the selection stays clear, on its way out too.
      const open = pressed || traveling || apart
      if (!open || leaving) delete root.dataset.glassTraveling
      else if ('glassMoving' in root.dataset) root.dataset.glassTraveling = ''
      const e = stepSpring(press, open ? 1 : 0, SPRINGS.press, dt)
      const g = stepSpring(bud, leaving ? 0 : 1, SPRINGS.press, dt)
      if (leaving && bud.x < 0.02) {
        stop()
        return false
      }
      const moving = a || b || c || d || e || f || g
      // The lens has landed, and stays for as long as its light does: handed back to the flat
      // highlight sooner, the rest of the light would go out in one frame.
      if (!moving && !pressed && !apart && !engine.lit(view)) stop()
      return moving
    },
    lens: () => {
      if (!active || !target) return null
      // Glass that appears apart from the selection grows out of the press, whole and already
      // clear: the open lens, scaled about its centre.
      const s = clamp(bud.x, 0, 1.15)
      if (s < 0.02) return null
      const p = clamp(press.x, -0.12, 1.15)
      const pc = clamp(press.x)
      const frost = 1 - pc
      const padX = 16
      // Room for the larger of the lens and its target: it may travel between sizes.
      const tall = Math.max(target.h, mh.x)
      const padTop = Math.round(tall * 0.3 + 6)
      const padBottom = Math.round(tall * 1.1 + 8)
      const box = root.getBoundingClientRect()
      // The optics follow the lens's own height, so they scale as it changes size.
      const unit = (mh.x / OPTION_UNITS) * s
      const swell = 1 + TRAVEL_H * p
      const hx = (mw.x / 2) * (1 + TRAVEL_W * p) * s
      const hy = (mh.x / 2) * swell * s
      const bevel = lerp(OPTION_UNITS * 0.42, 62 * OPTICS, pc)
      const pill = target.r === null
      // The highlight's corners, growing with the glass; a pill stays a pill.
      const radius = pill ? 999 : Math.min(mr.x * swell * s, hx, hy)
      const paint = (back: CanvasRenderingContext2D, front: CanvasRenderingContext2D | null) => {
        back.translate(padX, padTop)
        front?.translate(padX, padTop)
        if (overGlass) {
          const pillShape = new Path2D()
          pillShape.roundRect(mx.x - hx, my.x - hy, 2 * hx, 2 * hy, radius)
          paintTrack(back, { x: padX, top: padTop, bottom: padBottom }, pillShape, pc)
        }
        paintOptions(frosted ? null : back, front, root, selectedColor, through, again)
      }
      return {
        left: -padX,
        top: -padTop,
        width: root.offsetWidth + 2 * padX,
        height: root.offsetHeight + padTop + padBottom,
        unit,
        cx: padX + mx.x,
        cy: padTop + my.x,
        hx,
        hy,
        radius,
        bodyX: 0,
        // Shading deeper than a square corner would meet in diagonal seams: the bevel stays
        // within the corner, and the bend keeps the depth it has on a pill.
        bevel: pill ? bevel : Math.min(bevel, (radius / unit) * 1.2),
        band: pill ? undefined : bevel * 0.35,
        shadow: 0.12 * lerp(0.55, 1, pc),
        shadowSoftness: 34 * OPTICS * lerp(0.6, 1, pc),
        shadowOffset: 22 * OPTICS * lerp(0.5, 1, pc),
        strength: pc,
        color,
        surface,
        edgeClear: 0,
        face: frosted ? faceOf(glass, 2 * hx, 2 * hy, root.dataset.glassTone === 'dark') : undefined,
        refraction: {
          // (The bend is measured for a tab bar's lens, 78px tall.)
          tab: frosted ? { lift: Math.max(pc, 1e-4), size: Math.max(0, p), zoom: 1 + 0.16 * Math.max(0, p), dark: root.dataset.glassTone === 'dark', px: (2 * hy) / 78 } : undefined,
          // The clear lens bends the labels with the track, as it does over a plain one, and over glass it is clear from the start: no label rides on top of it.
          // The frosted lens bends them by themselves: it magnifies them, and not the track. It reads them about its own middle.
          paint: overGlass && !frosted ? (back) => paint(back, null) : (back, front) => paint(back, front),
          refract: lerp(6, 37, pc) * OPTICS * lerp(0.06, 1, pc),
          magnify: 0.12 * pc,
          dispersion: 0.12 * pc,
          // (Over a track of glass the pill is painted under the lens as it clears, so the lens itself has no flat colour to clear from.)
          blurCenter: overGlass ? 0.35 * pc : lerp(0.35, 4, frost),
          blurEdge: overGlass ? 2.2 * pc : lerp(2.2, 4, frost),
          frost: overGlass ? 0 : frost,
        },
        cursorLight: true,
        pointerLight: true,
        // Mirror the track and its own labels only. Neighbouring fields and business content stay out.
        reflection: {
          height: tall,
          paint: (around, reach) => {
            drawAround(around, root, { left: box.left - padX, top: box.top - padTop, width: root.offsetWidth + 2 * padX, height: root.offsetHeight + padTop + padBottom }, reach, {
              skip: (el) => el === canvas || el.hasAttribute('data-glass-skip') || el.matches('uni-input,uni-textarea,input,textarea'),
              onStale: () => {
                view.dirty = true
                engine.wake()
              },
            })
          },
        },
        screenX: box.left + mx.x,
        screenY: box.top + my.x,
      }
    },
    // The flat highlight hides only once the lens has drawn its first frame.
    drawn: () => {
      if (!active || 'glassMoving' in root.dataset) return
      root.dataset.glassMoving = ''
      root.dataset.glassTraveling = ''
    },
    lost: () => {
      clearTimeout(holdTimer)
      clearTimeout(graceTimer)
      pressed = false
      finger = -1
      dragX = dragY = null
      stop()
    },
  }

  const measure = (): Box | null => {
    const el = selected()
    const count = root.querySelectorAll(':scope > [aria-pressed]').length
    const limit = root.matches('.mobile-native-directory-tabs--inset.tabs--compact') ? 6 : 5
    if (!el || count < 2 || count > limit || getComputedStyle(root).display !== 'grid') {
      hl.hidden = true
      delete root.dataset.glassHost
      return null
    }
    root.dataset.glassHost = 'tabs'
    const a = root.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    hl.hidden = b.width < 2 || b.height < 2
    if (hl.hidden) return null
    hl.style.left = (b.left - a.left) + 'px'
    hl.style.top = (b.top - a.top) + 'px'
    hl.style.width = b.width + 'px'
    hl.style.height = b.height + 'px'
    const c = engine.resolveColor(getComputedStyle(hl).backgroundColor)
    color = [c[0], c[1], c[2]]
    const s = engine.resolveColor(surfaceColorOf(root.parentElement))
    surface = [s[0], s[1], s[2]]
    const t = engine.resolveColor(getComputedStyle(root).backgroundColor)
    track = [lerp(s[0], t[0], t[3]), lerp(s[1], t[1], t[3]), lerp(s[2], t[2], t[3])]
    const st = getComputedStyle(el)
    if (!active) selectedColor = ink(el)
    // The corners the highlight shows: its own, or its option's when the option clips it.
    let r = cornerOf(hl, b.width, b.height)
    if (st.overflowX !== 'visible' || st.overflowY !== 'visible') r = Math.max(r, cornerOf(el, b.width, b.height))
    const w = b.width
    const h = b.height
    return { x: b.left - a.left + w / 2, y: b.top - a.top + h / 2, w, h, r: r >= Math.min(w, h) / 2 - 0.5 ? null : r }
  }
  const sync = (slide: boolean) => {
    const keepColor = selectedColor
    const old = target
    const next = measure()
    const same =
      !!next &&
      !!old &&
      Math.abs(next.x - old.x) < 0.5 &&
      Math.abs(next.y - old.y) < 0.5 &&
      Math.abs(next.w - old.w) < 0.5 &&
      Math.abs(next.h - old.h) < 0.5 &&
      next.r === old.r
    if (same) return
    // Glass that appeared under the press is the selection's lens from here on: it settles.
    if (apart) {
      apart = leaving = false
      clearTimeout(graceTimer)
      fade?.cancel()
      fade = null
    }
    if (!slide || byKey || !next || !old || !view.visible || reduced.matches) {
      target = next
      if (active && !pressed) stop()
      return
    }
    selectedColor = keepColor
    start()
    target = next
    engine.wake()
  }

  sync(false)

  // Press, drag, release. The pointer is not captured: a tap still clicks the option.
  let downX = 0
  let downY = 0
  let moved = false
  const localX = (e: PointerEvent) => e.clientX - root.getBoundingClientRect().left
  const localY = (e: PointerEvent) => e.clientY - root.getBoundingClientRect().top
  // Glass appears under a press held on another option: it grows out of the press, already
  // clear, while the selected highlight fades. Nothing is chosen until the press is let go.
  const appear = () => {
    holdTimer = 0
    if (!pressed || active || !target || !view.visible) return
    const all = options()
    if (!all.length) return
    const x = dragX ?? downX
    const y = dragY ?? downY
    const near = nearest(x, y, all)
    if (!near) return
    place(clampGoal(x, y, all, near, target.r))
    bud.x = bud.v = 0
    press.x = 1
    press.v = 0
    apart = active = true
    dragX = x
    dragY = y
    // 140 ms: the highlight is gone, and on the way out back, before the glass has grown or gone.
    fade = hl.animate?.([{ opacity: getComputedStyle(hl).opacity }, { opacity: 0 }], { duration: 140, easing: 'ease-out', fill: 'both' }) ?? null
    engine.wake()
  }
  // The press chose nothing: the glass goes back into the point it grew from, and the highlight returns.
  const leave = () => {
    graceTimer = 0
    if (!apart || pressed) return
    leaving = true
    fade?.reverse()
    engine.wake()
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== finger) return
    const x = localX(e)
    const y = localY(e)
    if (!moved && Math.abs(vertical ? y - downY : x - downX) < 4) return
    moved = true
    if (vertical) dragY = y
    else dragX = x
    // Dragged before it was held long enough: the glass appears now.
    if (holdTimer) {
      clearTimeout(holdTimer)
      appear()
    }
    engine.wake()
  }
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== finger) return
    finger = -1
    removeEventListener('pointermove', onMove)
    removeEventListener('pointerup', onUp)
    removeEventListener('pointercancel', onUp)
    clearTimeout(holdTimer)
    holdTimer = 0
    pressed = false
    if (moved && (dragX !== null || dragY !== null) && e.type === 'pointerup') {
      const near = nearest(dragX ?? mx.x, dragY ?? my.x)
      blockClick = true
      if (near && near.el !== selected() && !near.el.matches(disabled)) {
        near.el.click()
      } else apart = false // Dragged back over the selected option, the glass settles on it like any dragged lens.
    }
    // Let go where it appeared: the click that follows chooses the option. A press that is
    // cancelled, or one no click follows, chooses nothing.
    if (apart) {
      if (e.type === 'pointercancel') leave()
      else graceTimer = window.setTimeout(leave, GRACE)
    }
    dragX = dragY = null
    engine.wake()
  }
  const onDown = (e: PointerEvent) => {
    byKey = false
    if (e.button !== 0 || finger !== -1 || reduced.matches || !target || !view.visible) return
    blockClick = false
    const option = e.target instanceof Element ? e.target.closest('[aria-pressed]') : null
    if (!option || option.parentElement !== root || option.matches(disabled)) return
    clearTimeout(holdTimer)
    clearTimeout(graceTimer)
    // A new press ends glass that was on its way out.
    if (leaving) stop()
    syncOrientation()
    pressed = true
    finger = e.pointerId
    moved = false
    downX = localX(e)
    downY = localY(e)
    // The glass opens where the press lands. On the selected option the lens opens in place,
    // at once. On another, a quick click sends the lens travelling as ever; held (HOLD) or
    // dragged, the press has glass appear under it.
    const other = !active && option !== selected()
    if (other) holdTimer = window.setTimeout(appear, HOLD)
    else start()
    addEventListener('pointermove', onMove)
    addEventListener('pointerup', onUp)
    addEventListener('pointercancel', onUp)
    engine.wake()
  }
  const onKey = () => {
    byKey = true
  }
  const onDragStart = (e: DragEvent) => {
    if (finger !== -1) e.preventDefault()
  }
  // Uni buttons activate on click. A drag commits once at the release point.
  const onClick = (event: MouseEvent) => {
    if (blockClick && event.detail > 0) {
      event.preventDefault()
      event.stopImmediatePropagation()
      blockClick = false
    }
  }
  const interrupt = () => {
    removeEventListener('pointermove', onMove)
    removeEventListener('pointerup', onUp)
    removeEventListener('pointercancel', onUp)
    if (finger !== -1 || active) {
      view.lost()
      engine.wake()
    }
  }
  addEventListener('blur', interrupt)
  root.addEventListener('click', onClick, true)
  root.addEventListener('pointerdown', onDown)
  root.addEventListener('keydown', onKey, { capture: true })
  root.addEventListener('dragstart', onDragStart)
  const touchAction = root.style.touchAction
  syncOrientation()
  // Vue publishes the selected value through aria-pressed, after the click.
  const mo = new MutationObserver(records => {
    syncOrientation()
    sync(records.some(record => record.attributeName === 'aria-pressed'))
  })
  mo.observe(root, { attributes: true, subtree: true, childList: true,
    attributeFilter: ['aria-pressed', 'aria-orientation', 'data-orientation'] })
  const io = new IntersectionObserver(entries => {
    view.visible = entries[entries.length - 1].isIntersecting
    if (view.visible) sync(false)
    else interrupt()
  })
  io.observe(root)
  let trackWidth = root.clientWidth
  let trackHeight = root.clientHeight
  const ro = new ResizeObserver(() => {
    // A resize can turn the single-row track into an ordinary wrapped
    // directory mid-flight. Its previous lens coordinates are then invalid.
    const resized = root.clientWidth !== trackWidth || root.clientHeight !== trackHeight
    trackWidth = root.clientWidth
    trackHeight = root.clientHeight
    if (resized && (active || pressed)) {
      interrupt()
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
    syncOrientation()
    if (!active) sync(false)
  })
  ro.observe(root)
  engine.add(view)
  engine.prepare(frosted ? ['tab', 'lit'] : [])

  const remove = () => {
    removeEventListener('blur', interrupt)
    root.removeEventListener('click', onClick, true)
    clearTimeout(colorTimer)
    engine.remove(view)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    io.disconnect()
    ro.disconnect()
    mo.disconnect()
    root.removeEventListener('pointerdown', onDown)
    root.removeEventListener('keydown', onKey, { capture: true })
    root.removeEventListener('dragstart', onDragStart)
    removeEventListener('pointermove', onMove)
    removeEventListener('pointerup', onUp)
    removeEventListener('pointercancel', onUp)
    clearTimeout(holdTimer)
    clearTimeout(graceTimer)
    fade?.cancel()
    root.style.touchAction = touchAction
    canvas.remove()
    hl.remove()
    delete root.dataset.glassHost
    delete root.dataset.glassMoving
    delete root.dataset.glassTraveling
  }
  function refresh() {
    // Mode switches can change the ink while the travelling label is dimmed.
    // Read the selection token before the upstream lens preserves its colour.
    const ink = getComputedStyle(root).getPropertyValue('--lens-selected-ink').trim()
    if (ink && ink !== selectedColor) {
      selectedColor = ink
      view.dirty = true
      if (active) engine.wake()
    }
    sync(false)
  }
  return { refresh, remove }
}
