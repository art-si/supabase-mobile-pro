import { glassBevel, glassBrand, glassField, glassSearch, paintCardLight } from '../render/glass-surface'
import type { CardLightConcentration } from '../render/glass-surface'
import { pressGradient } from '../render/glass-press-gradient'
import type { PressLight } from '../motion/glass-button-motion'

type Surface = { action?: boolean; roundIcon?: boolean; rail?: boolean; tinted?: boolean; frost?: boolean; area?: boolean; search?: boolean; card?: boolean; cardLight?: CardLightConcentration; radius?: number }

export type GlassParent = {
  parentElement?: GlassParent | null
  style?: { getPropertyValue(name: string): string | null }
}

// #ifdef APP && VUE3-VAPOR
type CardBounds = { width: number; height: number }
declare const UniResizeObserver: new (notify: (entries: { contentRect: CardBounds }[]) => void) => {
  observe(element: GlassParent): void
  disconnect(): void
}

// A late row (for example, a moderation permission) can resize and clear
// the backing canvas after navigation has settled. Only watch card layers.
export function observeCardCanvas(canvas: GlassParent, initial: CardBounds, repaint: () => void) {
  if (typeof UniResizeObserver !== 'function') return
  let { width, height } = initial
  let active = true
  let observer: InstanceType<typeof UniResizeObserver> | undefined
  function stop() {
    active = false
    try { observer?.disconnect() } catch { /* The native canvas may already be detached. */ }
  }
  try {
    observer = new UniResizeObserver(entries => {
      if (!active) return
      const bounds = entries[0]?.contentRect
      if (!bounds || (Math.abs(width - bounds.width) < .5 && Math.abs(height - bounds.height) < .5)) return
      width = bounds.width
      height = bounds.height
      // Remember a collapsed card so restoring its previous size repaints too.
      if (width > 0 && height > 0) repaint()
    })
    observer.observe(canvas)
    return stop
  } catch {
    // A host without observation still paints on mount and navigation.
    stop()
    return undefined
  }
}
// #endif

function background(parent: GlassParent) {
  const value = parent.style?.getPropertyValue('background-color')?.trim()
  if (!value) return undefined
  const hex = value.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i)
  if (hex && hex[2] !== '00') return '#' + hex[1]
  const rgb = value.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([.\d]+))?\s*\)$/i)
  if (rgb && Number(rgb[4] ?? 1) > 0)
    return 'rgb(' + rgb.slice(1, 4).join(',') + ')'
  return undefined
}

// Only read styles at layout time. Tinted actions reflect their own
// pigment, while clear ones sample the paper behind the button.
export function actionTint(canvas: GlassParent | null | undefined) {
  try {
    const button = canvas?.parentElement?.parentElement
    const color = button ? background(button) : undefined
    const rgb = color?.match(/^rgb\((\d+),(\d+),(\d+)\)$/)
    return rgb ? '#' + rgb.slice(1).map(c => Math.min(255, Number(c)).toString(16).padStart(2, '0')).join('') : color
  } catch { return undefined }
}

export function actionPaper(canvas: GlassParent | null | undefined) {
  try {
    let parent = canvas?.parentElement?.parentElement?.parentElement
    for (let depth = 0; parent && depth < 32; depth++, parent = parent.parentElement) {
      const color = background(parent)
      if (color) return color
    }
  } catch { /* A detached native control no longer has computed styles. */ }
  return undefined
}

// A plain Search is an inset GlassInput in glass-controls.scss. Only a
// Search with scopes or suggestions uses the floating glassSearch material.
// The input's 1px border and the cast shadow sit outside the lens on H5.
export function insetSearchLens(width: number, height: number, control: number, paper: string, reserve = 0) {
  const unit = (control - 2) / 120
  const density = height / (control + searchShadowRoom(control))
  const scale = unit * density
  const x = (width - reserve * density) / (2 * scale)
  return {
    scale,
    lens: {
      x, y: control / (2 * unit), hx: x - 1 / unit, hy: 60, radius: 999,
      stretchX: 1, stretchY: 1, shiftX: 0, bevel: glassBevel,
      refract: 44, mag: 0, disp: .12, blurCenter: .35, blurEdge: 2.2,
      frost: .6, frostCenter: paper, frostEdge: paper,
      rim: .55 * glassField.rim, inner: .1 * glassField.inner,
      caustic: .08 * glassField.caustic, topRefl: .3 * glassField.reflection,
      shadowOpacity: .12 * .55, shadowOffset: 22 * .5, shadowSoftness: 34 * .6
    }
  }
}

export function searchShadowRoom(control: number) {
  return Math.ceil((22 * .5 * 1.6 + 34 * .6 * 1.5) * (control - 2) / 120)
}

// Android can drop ImageData writes, and Harmony can round the row stride.
// Keep the inset lens calculation local and send equal-colour spans through
// Canvas2D. The centre of the field typically costs one fill per row.
export function searchPaintTarget(ctx: CanvasRenderingContext2D, control: number) {
  const w = ctx.canvas.width, h = ctx.canvas.height
  if (!ctx.fillRect || !(w > 4 && h > 4 && control > 2)) return
  // A one-pixel rim must not turn into a three-pixel stripe on a phone.
  // Keep the physical grid for handsets. Bound the raster on wide layouts
  // and scale both axes together so the end caps stay round.
  const factor = Math.min(1, Math.sqrt(320 * 1024 / (w * h)))
  const height = Math.floor(h * factor)
  const width = Math.round(w * height / h)
  if (!(width > 4 && height > 4)) return
  const edgeX = (value: number) => Math.round(value * w / width)
  const edgeY = (value: number) => Math.round(value * h / height)
  const colors = new Map<number, string>()
  // paintTrackLens only uses these four operations on its isolated lens.
  return {
    canvas: { width, height },
    clearRect() { ctx.clearRect(0, 0, w, h) },
    getImageData(_x: number, _y: number, width: number, height: number) {
      return { width, height, data: new Uint8ClampedArray(width * height * 4) }
    },
    putImageData(frame: ImageData, left: number, top: number) {
      const { data, width, height } = frame
      const pixels = new Uint32Array(data.buffer)
      for (let y = 0; y < height; y++) {
        const dy = edgeY(top + y), dh = edgeY(top + y + 1) - dy
        for (let x = 0; x < width;) {
          const start = x, i = y * width + x, key = pixels[i]
          while (x < width && pixels[y * width + x] === key) x++
          const alpha = data[4 * i + 3]
          if (!alpha) continue
          let fill = colors.get(key)
          if (!fill) {
            fill = 'rgba(' + [data[4*i], data[4*i+1], data[4*i+2], (alpha / 255).toFixed(4)].join(',') + ')'
            colors.set(key, fill)
          }
          ctx.fillStyle = fill
          const dx = edgeX(left + start)
          ctx.fillRect(dx, dy, edgeX(left + x) - dx, dh)
        }
      }
    }
  } as unknown as CanvasRenderingContext2D
}

// The shader uses a Gaussian flash and a shorter, linear pointer light.
// Resolve them against the control's own pigment. Native Canvas does not
// sample the screen behind the view, and the label stays above both lights.
export function paintPressLight(ctx: CanvasRenderingContext2D, width: number, height: number,
  press: PressLight, dark: boolean, tinted: boolean, accent: string) {
  if (!press.amount && !press.shine) return
  const { radius, stops } = pressGradient(width, height, press, dark, tinted, accent)
  const gradient = ctx.createRadialGradient(press.x, press.y, 0, press.x, press.y, radius)
  stops.forEach((color, index) => gradient.addColorStop(index / (stops.length - 1), color))
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
}

function smooth(from: number, to: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

function actionPigment(value: string | undefined, tinted: boolean) {
  if (value && /^#[0-9a-f]{6}$/i.test(value))
    return [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16) / 255)
  const rgb = value?.match(/^rgb\((\d+),(\d+),(\d+)\)$/i)
  if (rgb) return rgb.slice(1).map(channel => Math.min(255, Number(channel)) / 255)
  return tinted ? [0, 0, 0] : [1, 1, 1]
}

// FROSTED.shadow.control uses a fixed 2.2px sigma even as the button
// moves. CSS box-shadow takes twice that value as its blur radius.
export const hybridActionShadow = '0 7px 4.4px rgba(0,0,0,.012)'

// Mirror FROSTED.light from vendor/liquid-glass/glass-surface.ts without WebGL.
function lightFace(rgb: number[]) {
  const luma = .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2]
  const saturation = 1.2 * (1 - .38 * smooth(.12, .72, Math.max(...rgb) - Math.min(...rgb)))
  const tone = 128 / 255 + luma * (.55 - .06 * luma)
  return rgb.map(c => Math.max(0, Math.min(1, tone + (c - luma) * saturation)))
}

function faceColor(rgb: number[]) {
  return 'rgb(' + lightFace(rgb).map(c => Math.round(255 * c)).join(',') + ')'
}

export function lightFrostedPaper(paper?: string) {
  return faceColor(actionPigment(paper, false))
}

// Android composites a two-stop radial gradient over the toned paper.
// Apply the same face curve to its pigment before handing RGB to the drawable.
export function lightFrostedTint(accent: string) {
  const [r, g, b] = lightFace(actionPigment(accent, true)).map(c => Math.round(255 * c))
  return (r << 16) | (g << 8) | b
}

// H5 lights a frosted card before applying its tone curve. Keep
// the same radial falloff and soften the upper arc over the 10px frost.
// The rest of a long list uses the same paper without a full-height canvas.
function paintFrostedGroup(ctx: CanvasRenderingContext2D, w: number, h: number, accent: string, paper?: string) {
  const base = actionPigment(paper, false)
  const ink = actionPigment(accent, true)
  const color = (alpha: number) => faceColor(base.map((c, i) => c + (ink[i] - c) * alpha))
  const x = w * .93, y = Math.min(h * .22, 40), radius = Math.min(180, w * .52)
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
  for (let i = 0; i <= 8; i++) light.addColorStop(i / 8, color(.52 * (1 - i / 8)))
  ctx.fillStyle = light
  ctx.fillRect(0, 0, w, h)
  const cx = w * .88, cy = -radius * .41, edge = radius * .63
  const arc = ctx.createRadialGradient(cx, cy, 0, cx, cy, edge + 20)
  const pigment = lightFace(ink).map(c => Math.round(255 * c)).join(',')
  arc.addColorStop(0, 'rgba(' + pigment + ',0.32)')
  arc.addColorStop(Math.max(0, edge - 20) / (edge + 20), 'rgba(' + pigment + ',0.32)')
  arc.addColorStop(1, 'rgba(' + pigment + ',0)')
  ctx.fillStyle = arc
  ctx.fillRect(0, 0, w, h)
}

function paintHybridAction(ctx: CanvasRenderingContext2D, w: number, h: number, radius: number, paper?: string, solidOutline = false) {
  const face = lightFace(actionPigment(paper, false))
  const color = (shade: number) => 'rgb(' + face.map(c => Math.round(255 * c * (1 - shade))).join(',') + ')'

  // faceFinish shades the upper 18 logical pixels, peaking at a depth of
  // 7px. Bake it into the colour to avoid quantising a 1.9% alpha twice.
  const body = ctx.createLinearGradient(0, 0, 0, 18)
  body.addColorStop(0, color(0))
  body.addColorStop(7 / 18, color(.019))
  body.addColorStop(1, color(0))
  ctx.fillStyle = body
  ctx.fillRect(0, 0, w, h)
  const span = Math.min(17, w / 2)
  for (const left of [true, false]) {
    const side = ctx.createLinearGradient(left ? 0 : w, 0, left ? span : w - span, 0)
    side.addColorStop(0, 'rgba(0,0,0,.019)')
    side.addColorStop(5 / 17, 'rgba(0,0,0,.019)')
    side.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = side
    ctx.fillRect(left ? 0 : w - span, 0, span, h)
  }

  // Keep the narrow grey outline and white reflection on the contour.
  // Native canvas is clipped at the button, so place both just inside.
  function contour(inset: number, thickness: number, cap: string, side: string) {
    if (radius <= inset) return
    const light = ctx.createLinearGradient(0, 0, 0, h)
    light.addColorStop(0, cap)
    light.addColorStop(.5, side)
    light.addColorStop(1, cap)
    ctx.strokeStyle = light
    ctx.lineWidth = thickness
    ctx.beginPath()
    const quarter = Math.PI / 2, r = radius - inset
    ctx.arc(w - radius, radius, r, -quarter, 0)
    ctx.arc(w - radius, h - radius, r, 0, quarter)
    ctx.arc(radius, h - radius, r, quarter, Math.PI)
    ctx.arc(radius, radius, r, Math.PI, 3 * quarter)
    ctx.closePath()
    ctx.stroke()
  }
  // The H5 hairline falls outside the face. At the 3.5x reference scale
  // its peak coverage is half the material's .38, with .3 at the poles.
  // Harmony can drop a translucent black stroke on a light lens.
  // Composite it against the same paper as the face before stroking.
  if (solidOutline) contour(.425, .85, color(.057), color(.19))
  else contour(.425, .85, 'rgba(0,0,0,.057)', 'rgba(0,0,0,.19)')
  contour(1.36, 1.02, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)')
}

// GlassLayer's topDim, innerBand and ring on the straight part of a capsule.
// Use a translucent coating so a custom native button retains its pigment.
// The clear material uses the engine defaults, not GlassInput's weaker light.
function paintActionFace(ctx: CanvasRenderingContext2D, w: number, h: number, radius: number, bevel: number, tinted: boolean, accent: string, paper?: string, smoothCaps = false) {
  const tune = tinted ? glassBrand : { inner: 1, reflection: 1, rim: 1 }
  const pigment = actionPigment(tinted ? accent : paper, tinted)
  const inner = tune.inner * .1
  const rim = Math.min(h / 8, Math.max(1.1, h / 120))
  const rows = Math.min(72, Math.max(4, Math.round(h / 4) * 4))
  const color = (r: number, g: number, b: number, a: number) =>
    'rgba(' + r + ',' + g + ',' + b + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'
  function attenuation(y: number, d: number, nx: number, ny: number) {
    const up = Math.max(0, -ny), down = Math.max(0, ny)
    const left = Math.max(0, -nx), right = Math.max(0, nx)
    const top = ((1 - smooth(-.05, .75, y * 2 - 1)) * .18 + .02) * tune.reflection
    const band = 1 - smooth(.024, .19, d / bevel)
    const deep = 1 - smooth(.13, .73, d / bevel)
    const ring = Math.exp(-(((d / bevel - .45) / .26) ** 2))
    const shade = (1 - band * (up + .6 * left + .3 * right + .15 * down) * inner * 2.2) *
      (1 - deep * left * inner * 2) *
      (1 - ring * (.9 * right + .5 * up + .4 * left + .3 * down) * inner * 1.5)
    const dim = 1 - Math.pow((1 - top) * shade, 1 / 2.2)
    const edge = tinted ? .2 * (1 - smooth(0, bevel * .35, d)) : 0
    // The blue component of topDim is attenuated by .72 in the shader.
    const blueDim = 1 - Math.pow((1 - top * .72) * shade, 1 / 2.2)
    return { dim, blueDim, edge }
  }
  function coat(y: number) {
    const { dim, blueDim, edge } = attenuation(y, Math.min(y, 1 - y) * h, 0, y < .5 ? -1 : 1)
    const light = edge * (1 - dim)
    const a = Math.min(1, dim + light)
    const grey = Math.round(255 * light / Math.max(.0001, a))
    const blue = Math.round(255 * pigment[2] * (dim - blueDim) / Math.max(.0001, a))
    return color(grey, grey, Math.min(255, grey + blue), a)
  }
  // The shader adds light to the shaded pigment. A white source-over pass
  // with opacity L adds only (1 - pigment) * L, losing the line on light
  // paper. Solve for the smallest opacity that can add L in every channel.
  function reflection(nx: number, ny: number, d: number, line: number) {
    const y = .5 + ny * (.5 - d / h)
    const { dim, blueDim, edge } = attenuation(y, d, nx, ny)
    const base = pigment.map((c, i) => (c + (1 - c) * edge) * (1 - (i === 2 ? blueDim : dim)))
    const left = Math.max(0, -nx), right = Math.max(0, nx), down = Math.max(0, ny)
    const studio = .55 * left * left + .9 * right * right * Math.exp(-((4 * y - 2) ** 2)) + .2 * down * down
    // MIRROR.bounce on the side facing away from the studio light.
    const light = line * .55 * tune.rim * studio * (1 - (1 - .6) * .85 * left)
    const room = Math.max(1 / 255, 1 - Math.max(...base))
    const alpha = Math.min(1, light / room)
    // Preserve the highlight hue even at a transparent gradient stop.
    const channel = (c: number) => Math.round(255 * Math.min(1, c + Math.max(room, light)))
    return color(channel(base[0]), channel(base[1]), channel(base[2]), alpha)
  }
  // On the Android Vapor canvas the fifth stop can be extended all the
  // way to the end. Share each band's last stop with the next one and put
  // the join on a physical row so translucent passes never overlap.
  const scale = ctx.canvas.height / h
  let start = 0, first = coat(0)
  for (let i = 0; i < rows; i += 4) {
    const end = Math.round((i + 4) * ctx.canvas.height / rows) / scale
    const body = ctx.createLinearGradient(0, start, 0, end)
    body.addColorStop(0, first)
    for (let j = 1; j <= 4; j++) {
      first = coat((i + j) / rows)
      body.addColorStop(j / 4, first)
    }
    ctx.fillStyle = body
    ctx.fillRect(0, start, w, end - start)
    start = end
  }
  // Evaluate rimLine at logical pixel centres. Snap the strip boundaries
  // to the backing grid to avoid a second translucent pass along a join.
  const inset = 1.8 * rim, spread = 1.6 * rim
  if (w > 2 * radius) {
    for (let i = 0; i + .5 < inset + spread; i++) {
      const d = i + .5, line = 1 - smooth(0, spread, Math.abs(d - inset))
      const top = Math.round((h - i - 1) * scale) / scale
      const end = Math.round((h - i) * scale) / scale
      ctx.fillStyle = reflection(0, 1, d, line)
      ctx.fillRect(radius, top, w - 2 * radius, end - top)
    }
  }
  for (const left of [true, false]) {
    const x = left ? 0 : w
    const end = ctx.createRadialGradient(x, h / 2, 0, x, h / 2, radius)
    // The recess is broad on the left. On the right only the inner ring
    // shades the pigment. The specular reflection belongs to the contour.
    const amount = inner * (left ? 1 : .45)
    end.addColorStop(0, color(0, 0, 0, amount * (left ? .6 : .15)))
    end.addColorStop((left ? .22 : .45) * bevel / radius, color(0, 0, 0, amount))
    end.addColorStop(.72, color(0, 0, 0, left ? amount * .24 : 0))
    end.addColorStop(1, color(0, 0, 0, 0))
    ctx.fillStyle = end
    ctx.fillRect(left ? 0 : w - radius, 0, radius, h)

    // GlassLayer's studio light follows the side normal. A radial white
    // fill at the rightmost point produced a bright spot inside the button.
    // Continue the lower highlight around the curve with the same normal.
    const light = ctx.createLinearGradient(0, inset, 0, h - inset)
    for (const y of [-1, -.5, 0, .5, 1]) {
      const nx = Math.sqrt(1 - y * y) * (left ? -1 : 1)
      light.addColorStop((1 + y) / 2, reflection(nx, y, inset, 1))
    }
    const start = (left ? .5 : -.5) * Math.PI
    const cx = left ? radius : w - radius
    function band(inset: number, thickness: number, alpha: number) {
      if (radius <= inset) return
      ctx.beginPath()
      if (radius < h / 2) {
        // A custom corner leaves a straight edge between its two quarter arcs.
        const mid = start + Math.PI / 2
        ctx.arc(cx, left ? h - radius : radius, radius - inset, start, mid)
        ctx.lineTo(left ? inset : w - inset, left ? radius : h - radius)
        ctx.arc(cx, left ? radius : h - radius, radius - inset, mid, start + Math.PI)
      } else ctx.arc(cx, radius, radius - inset, start, start + Math.PI)
      ctx.globalAlpha = alpha
      ctx.lineWidth = thickness
      ctx.strokeStyle = light
      ctx.stroke()
    }
    // Sample both halves of the same smoothstep used on the straight run.
    if (tinted) {
      const depth = .35 * bevel
      let steps = smoothCaps && radius === h / 2 && w > h ? 12 : 1
      // #ifdef APP-HARMONY
      // A constant-width highlight leaves a second outline at depth.
      // Nest the arcs against the outside edge to keep the light continuous
      // across antialiased joins and preserve its direction around each cap.
      if (radius === h / 2 && w > h) steps = 12
      // #endif
      let edge = .2
      for (let i = 1; i <= steps; i++) {
        const width = depth * i / steps
        const next = .2 * (1 - smooth(0, steps, i))
        // Source-over leaves only (1 - next) available for this step.
        band(width / 2, width, (edge - next) / (1 - next))
        edge = next
      }
    }
    band(inset, 2 * spread, 1 - smooth(0, 1, .75))
    band(inset, spread, 1 - smooth(0, 1, .25))
    ctx.globalAlpha = 1
  }
}

// Draw the static light in logical pixels, beneath the live native text.
// Do not read the page or allocate a full-frame pixel buffer during a press.
export function paintNativeSurface(ctx: CanvasRenderingContext2D, width: number, height: number,
  surface: Surface, dark: boolean, accent: string, press?: PressLight, paper?: string, hybrid = false, smoothCaps = false) {
  const w = ctx.canvas.width, h = ctx.canvas.height
  if (!(w > 0 && h > 0 && width > 4 && height > 4)) return false
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  try {
    ctx.scale(w / width, h / height)
    if (surface.card) {
      if (!/^#[0-9a-f]{6}$/i.test(accent)) return false
      if (surface.frost && !dark) {
        paintFrostedGroup(ctx, width, height, accent, paper)
        return true
      }
      // H5 paints 16px above its card, then composites it through frost.
      ctx.translate(0, -16)
      paintCardLight(ctx, width, height, 0, accent, dark, .10, surface.cardLight)
      return true
    }
    const tune = surface.tinted ? glassBrand : surface.search ? glassSearch : glassField
    const corner = surface.action && surface.radius != null ? Math.max(1, surface.radius) : Infinity
    const radius = Math.min(width / 2, height / 2, surface.area ? 20 : corner)
    if (hybrid && surface.action && !dark && !surface.tinted) {
      let solidOutline = surface.roundIcon || surface.rail
      // #ifdef APP-HARMONY
      // The clear capsule loses both side hairlines on light paper. Bake
      // the contour as on header lenses, leaving round search clears alone.
      solidOutline ||= !!surface.frost && width > height
      // #endif
      paintHybridAction(ctx, width, height, radius, paper, solidOutline)
      if (press) paintPressLight(ctx, width, height, press, false, false, accent)
      return true
    }
    const bevel = Math.min(corner < height / 2 ? radius * 1.2 : radius,
      (glassBevel + (62 - glassBevel) * (press?.lift ?? 0)) * (surface.area ? 48 : height) / 120)
    if (surface.action && !dark && (surface.frost || surface.tinted) && width >= height) {
      if (surface.frost && paper) {
        ctx.fillStyle = paper
        ctx.fillRect(0, 0, width, height)
      }
      paintActionFace(ctx, width, height, radius, bevel, !!surface.tinted, accent, paper, smoothCaps)
      if (press) paintPressLight(ctx, width, height, press, false, !!surface.tinted, accent)
      return true
    }
    // Direct canvas compositing lacks the web lens blur on pale controls.
    const contrast = (dark ? .42 : surface.tinted ? 1 : surface.action ? .9 : .55) * (surface.area ? .45 : 1)
    // The surface clips the lighting to its own radius. Fill the recess
    // continuously so a native stroke never leaves a second outline.
    const band = bevel / height
    // White reflections stand out much more against a dark, clear
    // control. Keep the recess, but do not add a luminous lower border.
    const tint = surface.tinted ? .32 : dark ? .14 : 1
    const alpha = (amount: number) => (contrast * amount).toFixed(3)
    const light = ctx.createLinearGradient(0, 0, 0, height)
    light.addColorStop(0, 'rgba(42,41,68,' + alpha(tune.inner * .23) + ')')
    light.addColorStop(band * .08, 'rgba(38,36,66,' + alpha(tune.inner * .39) + ')')
    light.addColorStop(band * .27, 'rgba(56,55,85,' + alpha(tune.inner * .19) + ')')
    light.addColorStop(band, 'rgba(65,68,92,' + alpha(tune.inner * .055) + ')')
    light.addColorStop(1 - band, 'rgba(255,255,255,0.000)')
    light.addColorStop(1 - band * .24, 'rgba(255,255,255,' + alpha(tune.reflection * tint * .32) + ')')
    light.addColorStop(1, 'rgba(255,255,255,' + alpha(tune.rim * tint * .88) + ')')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, width, height)
    // Curve the light round the two short ends. Leave the label untouched.
    if (!surface.area) {
      // Fade to zero before the edge of each fill rectangle. Cutting a
      // radial gradient at the cap centre leaves a visible vertical seam.
      const span = Math.min(radius * 1.35, width / 2)
      const y = height / 2
      for (const left of [true, false]) {
        const x = left ? 0 : width
        const end = ctx.createRadialGradient(x, y, 0, x, y, span)
        // Dark picker caps catch a narrow reflection on both sides. There
        // is no stroke across the bottom edge or around the label.
        if (dark && !surface.tinted && !surface.search && !press) {
          end.addColorStop(0, 'rgba(255,255,255,0.22)')
          end.addColorStop(.10, 'rgba(255,255,255,0.09)')
          end.addColorStop(.42, 'rgba(255,255,255,0.000)')
          ctx.fillStyle = end
          ctx.fillRect(left ? 0 : x - span, 0, span, height)
          continue
        }
        const rgb = left ? 'rgba(44,43,75,' : 'rgba(255,255,255,'
        const glow = left ? tune.inner * .44 : tune.reflection * tint * .72
        end.addColorStop(0, rgb + alpha(glow) + ')')
        end.addColorStop(.25, rgb + alpha(glow * .6) + ')')
        end.addColorStop(.62, rgb + alpha(glow * .11) + ')')
        end.addColorStop(1, rgb + '0.000)')
        ctx.fillStyle = end
        ctx.fillRect(left ? 0 : x - span, 0, span, height)
      }
    }
    if (press) paintPressLight(ctx, width, height, press, dark, !!surface.tinted, accent)
    return true
  } finally { ctx.restore() }
}
