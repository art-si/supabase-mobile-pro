import { glassBevel } from '../render/glass-surface'
import { paintTrackLens } from '../render/glass-track-raster'
import type { PressLight } from '../motion/glass-button-motion'
import { paintPressLight } from './native-glass-surface'
import { glassTokens } from '../../../vendor/liquid-glass/controls/glass/tokens'

type Coat = { color: string; spans: number[] }
// Header actions normally share a size and a paper colour. Keep just the last
// material, without retaining a canvas, component, or the icon drawn above it.
let resting: { side: number; paper: string; coats: Coat[] } | undefined

function restingCoats(side: number, paper: string) {
  if (resting?.side === side && resting.paper === paper) return resting.coats
  // Use the same CPU GlassLens as the other native controls. The light header
  // has a uniform backdrop, so the only input is the current canvas token.
  const data = new Uint8ClampedArray(side * side * 4)
  const target = {
    canvas: { width: side, height: side },
    getImageData() { return { data } },
    clearRect() {},
    putImageData() {}
  } as unknown as CanvasRenderingContext2D
  const unit = side / 120
  paintTrackLens(target, {
    x: 60, y: 60, hx: 60, hy: 60, radius: (side / 2 - .5) / unit,
    bevel: glassBevel, stretchX: 1, stretchY: 1, shiftX: 0,
    refract: 44, mag: 0, disp: .12, blurCenter: .35, blurEdge: 2.2, frost: 0,
    rim: .55, caustic: .08, inner: .1, topRefl: .3,
    // MobileAction already casts the shadow and lifts it with the press.
    shadowOpacity: 0, shadowSoftness: 0, shadowOffset: 0
  }, unit, glassTokens.light, paper, { x: 0, y: 0, span: 1, strength: 0, aim: 0, mix: 0 }, true)

  // Android may drop a native putImageData. Batch disjoint horizontal runs by
  // exact colour so even the wrapped rim only changes fillStyle once per shade.
  const groups = new Map<number, Coat>()
  const pixels = new Uint32Array(data.buffer)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side;) {
      const left = x, i = y * side + x, key = pixels[i], p = i * 4
      while (x < side && pixels[y * side + x] === key) x++
      if (!data[p + 3]) continue
      let coat = groups.get(key)
      if (!coat) {
        const rgba = [data[p], data[p + 1], data[p + 2], (data[p + 3] / 255).toFixed(4)]
        coat = { color: 'rgba(' + rgba.join(',') + ')', spans: [] }
        groups.set(key, coat)
      }
      coat.spans.push(left, x, y)
    }
  }
  resting = { side, paper, coats: Array.from(groups.values()) }
  return resting.coats
}

// A circular clear GlassButton has one continuous bevel. Paint it directly
// on the local canvas so a touch never needs a pixel readback or upload.
export function paintRoundIcon(ctx: CanvasRenderingContext2D, width: number, height: number, press?: PressLight, paper?: string) {
  const { width: w, height: h } = ctx.canvas
  const x = width / 2, y = height / 2, radius = Math.min(x, y)
  if (!(w > 0 && h > 0 && radius > 4)) return false
  const unit = radius / 60
  const bevel = Math.min(radius, (glassBevel + (62 - glassBevel) * (press?.lift ?? 0)) * unit)
  // Keep the bright line in control coordinates across backing densities.
  const rim = Math.min(radius / 4, Math.max(unit, 1.1))
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  try {
    // The logical grid keeps the shader's one-pixel rim at every density.
    // Bound the replay cost to small, circular buttons. Every in-flight
    // spring sample, including release, keeps the continuous vector path.
    const side = Math.round(width)
    if (!press && side === Math.round(height) && side <= 64 && paper && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(paper)) {
      const edgeX = (i: number) => Math.round(i * w / side)
      const edgeY = (i: number) => Math.round(i * h / side)
      for (const { color, spans } of restingCoats(side, paper)) {
        ctx.fillStyle = color
        for (let i = 0; i < spans.length; i += 3) {
          const left = edgeX(spans[i]), row = spans[i + 2], top = edgeY(row)
          ctx.fillRect(left, top, edgeX(spans[i + 1]) - left, edgeY(row + 1) - top)
        }
      }
      return true
    }
    ctx.scale(w / width, h / height)
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.clip()

    const coat = (light: CanvasGradient) => {
      ctx.fillStyle = light
      ctx.fillRect(0, 0, width, height)
    }
    const face = ctx.createLinearGradient(0, 0, 0, height)
    face.addColorStop(0, 'rgba(60,61,126,.13)')
    face.addColorStop(.47, 'rgba(60,61,126,.13)')
    face.addColorStop(.66, 'rgba(60,61,126,.066)')
    face.addColorStop(.88, 'rgba(60,61,126,.012)')
    coat(face)

    // GlassLayer's inner band and deeper ring are measured from the outer
    // edge. Their radius follows the spring while the icon stays native.
    const recess = ctx.createRadialGradient(x, y, 0, x, y, radius)
    const band = (depth: number, alpha: number) =>
      recess.addColorStop(1 - depth * bevel / radius, 'rgba(42,41,68,' + alpha + ')')
    band(.95, 0)
    band(.72, .012)
    band(.45, .05)
    band(.22, .018)
    band(.15, .012)
    band(.024, .085)
    band(0, .085)
    coat(recess)

    // The left flank is broad. A second, shorter curve shades the inner
    // side of the bright right edge without drawing a vertical join.
    const flank = -1.5 * radius
    const left = ctx.createRadialGradient(flank, y, 0, flank, y, bevel - flank)
    left.addColorStop(.64, 'rgba(42,41,68,.09)')
    left.addColorStop(.71, 'rgba(42,41,68,.125)')
    left.addColorStop(.82, 'rgba(42,41,68,.062)')
    left.addColorStop(.94, 'rgba(42,41,68,0)')
    coat(left)
    const right = ctx.createRadialGradient(width * .8, y, 0, width * .8, y, bevel * .8)
    right.addColorStop(.27, 'rgba(42,41,68,.026)')
    right.addColorStop(1, 'rgba(42,41,68,0)')
    coat(right)

    const line = ctx.createLinearGradient(x * .85, 0, x * 1.15, height)
    line.addColorStop(0, 'rgba(255,255,255,0)')
    line.addColorStop(.07, 'rgba(255,255,255,.12)')
    line.addColorStop(.4, 'rgba(255,255,255,.58)')
    line.addColorStop(.57, 'rgba(255,255,255,1)')
    ctx.beginPath()
    ctx.arc(x, y, radius - 1.8 * rim, 0, Math.PI * 2)
    ctx.strokeStyle = line
    ctx.lineWidth = 1.9 * rim
    ctx.stroke()
    if (press) paintPressLight(ctx, width, height, press, false, false, '')
    return true
  } finally {
    ctx.restore()
  }
}
