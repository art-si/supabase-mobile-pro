// Local Canvas2D counterpart to engine.ts roundRect, blobSoft and melt.
// The native controls own the two large surfaces. Trace only the narrow
// band where their facing edges join, without ever sampling screen pixels.
import { clearPigment } from '../../../glass/render/glass-surface'
import { stretchTune, type MenuShape } from '../../../glass/motion/glass-select-motion'

const inset = 10
export const bridgeHeight = 34
export function bridgeTop(top: number, size: number, above: boolean, gap: number) {
  return above ? top + size + gap - bridgeHeight + inset : top - gap - inset
}

function roundRect(x: number, y: number, hx: number, hy: number, r: number) {
  const dx = x - hx + r
  const dy = Math.abs(y) - hy + r
  const a = Math.max(dx, 0), b = Math.max(dy, 0)
  return Math.min(0, Math.max(dx, dy)) + Math.sqrt(a * a + b * b) - r
}
export function surfaceDistance(frame: MenuShape, x: number, y: number) {
  const { bodyHalfWidth: hx, bodyHalfHeight: hy, edge, near, far, width, scaleX, radius, small } = frame
  const body = roundRect(Math.abs(x), y - edge + hy, hx, hy, Math.min(hx, hy))
  const panel = roundRect(Math.abs(x), y - (near + far) / 2, width * scaleX / 2, (far - near) / 2, radius)
  const n = x / frame.neck
  const back = Math.max(0, Math.min(1, (y - edge + 2 * hy) / (2 * hy * stretchTune.smallEdgeReach)))
  const fade = 1 - stretchTune.smallEdgeFade * small * (1 - back * back * (3 - 2 * back))
  const k = Math.max(.001, frame.k * Math.exp(.2 - Math.sqrt(n * n + .04)) * fade)
  const mix = Math.max(0, Math.min(1, .5 + .5 * (panel - body) / k))
  return panel + (body - panel) * mix - k * mix * (1 - mix)
}

// At fixed y the distance increases monotonically with |x|. Ten bisections
// give subpixel precision even on a tablet. Both halves share the same path.
export function bridgeProfile(frame: MenuShape) {
  const points: { x:number; y:number }[] = []
  if (!frame.joined || frame.far < 1) return points
  const end = Math.min(frame.far, bridgeHeight - inset)
  for (let y = -inset; y <= end; y++) {
    if (surfaceDistance(frame, 0, y) >= 0) break
    let left = 0, right = frame.width / 2 + 4
    for (let i = 0; i < 10; i++) {
      const mid = (left + right) / 2
      if (surfaceDistance(frame, mid, y) < 0) left = mid
      else right = mid
    }
    points.push({x:left, y:y + inset})
  }
  return points
}

export function paintSelectBridge(ctx: CanvasRenderingContext2D, frame: MenuShape, fill: string) {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  if (!frame.joined || !width || !height) return
  const points = bridgeProfile(frame)
  if (points.length < 2) return
  ctx.save()
  try {
    ctx.translate(width / 2, frame.above ? height : 0)
    ctx.scale(width / (frame.width + 8), (frame.above ? -1 : 1) * height / bridgeHeight)
    const paint = ctx.createLinearGradient(0, 0, 0, bridgeHeight)
    const clear = clearPigment(fill)
    paint.addColorStop(0, clear)
    paint.addColorStop(.26, fill)
    paint.addColorStop(.56, fill)
    paint.addColorStop(1, clear)
    ctx.fillStyle = paint
    ctx.globalAlpha = Math.min(1, frame.far / 8)
    ctx.beginPath()
    ctx.moveTo(-points[0].x, points[0].y)
    for (const p of points) ctx.lineTo(p.x, p.y)
    for (let i = points.length - 1; i >= 0; i--) ctx.lineTo(-points[i].x, points[i].y)
    ctx.closePath()
    ctx.fill()
  } finally { ctx.restore() }
}
