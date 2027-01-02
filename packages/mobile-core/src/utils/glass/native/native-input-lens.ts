// Canvas fallback for the same one-droplet GlassLayer on native hosts without
// RuntimeShader. Trace the smooth union near the neck, not across the editor.
type Context = CanvasRenderingContext2D
type InputFrame = { pull: number; softness: number; cross: number }

function contour(ctx: Context, width: number, r: number, frame: InputFrame) {
  const x = width - r
  const end = x - frame.pull * 2 * r
  const k = frame.softness * 2 * r
  ctx.beginPath()
  ctx.arc(r, 0, r, Math.PI / 2, Math.PI * 1.5)
  if (x - end >= 2 * r + k / 2) {
    ctx.arc(end, 0, r, -Math.PI / 2, Math.PI / 2)
    ctx.closePath()
    ctx.moveTo(x + r, 0)
    ctx.arc(x, 0, r, 0, Math.PI * 2)
  } else {
    const samples = Math.ceil(x - end)
    const heights: number[] = []
    for (let i = 0; i <= samples; i++) {
      const dx = i * (x - end) / (samples || 1)
      const dx2 = x - end - dx
      let lo = 0, hi = r + k / 4
      for (let j = 0; j < 9; j++) {
        const y = (lo + hi) / 2
        const a = Math.hypot(dx, y), b = Math.hypot(dx2, y)
        const h = Math.max(0, Math.min(1, .5 + .5 * (b - a) / Math.max(k, .001)))
        if (b + (a - b) * h - k * h * (1 - h) < r) lo = y
        else hi = y
      }
      heights.push(lo)
      ctx.lineTo(end + dx, -lo)
    }
    ctx.arc(x, 0, r, -Math.PI / 2, Math.PI / 2)
    for (let i = samples; i >= 0; i--) ctx.lineTo(end + i * (x - end) / (samples || 1), heights[i])
  }
  ctx.closePath()
}

export function paintInputLens(ctx: Context, control: number, frame: InputFrame, raised: boolean, dark: boolean,
  bounds?: { width: number; height: number }) {
  const w = ctx.canvas.width, h = ctx.canvas.height
  // Vapor can reuse a backing store from the narrower view during a page
  // transition. Project each axis into the current layout before drawing
  // the circle and both arms of the cross in the same logical coordinates.
  const height = bounds ? bounds.height - 32 : control
  const sy = h / (height + 32)
  const sx = bounds ? w / bounds.width : sy
  const width = w / sx - 24
  if (!(height > 0 && sx > 0 && sy > 0 && width >= 2.4 * height)) return false
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  try {
    const r = height / 2
    ctx.scale(sx, sy)
    ctx.translate(12, 12 + r)
    contour(ctx, width, r, frame)
    ctx.shadowOffsetY = 4
    ctx.shadowBlur = 8
    ctx.shadowColor = 'rgba(20,25,50,.12)'
    ctx.fillStyle = dark ? 'rgba(44,44,49,.9)' : raised ? 'rgba(255,255,255,.46)' : 'rgba(255,255,255,.28)'
    ctx.fill()
    ctx.shadowColor = 'rgba(0,0,0,0)'
    const edge = ctx.createLinearGradient(0, -r, 0, r)
    edge.addColorStop(0, dark ? 'rgba(255,255,255,.14)' : raised ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.09)')
    edge.addColorStop(1, dark ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.45)')
    ctx.lineWidth = 1
    ctx.strokeStyle = edge
    ctx.stroke()
    if (frame.cross > .001) {
      ctx.translate(width - r, 0)
      const k = .4 + .6 * frame.cross
      ctx.scale(k, k)
      ctx.globalAlpha = .7 * frame.cross
      ctx.lineCap = 'butt'
      ctx.lineWidth = 1.4
      ctx.strokeStyle = dark ? '#ffffff' : '#172033'
      ctx.beginPath()
      ctx.moveTo(-5.2, -5.2)
      ctx.lineTo(5.2, 5.2)
      ctx.moveTo(5.2, -5.2)
      ctx.lineTo(-5.2, 5.2)
      ctx.stroke()
    }
    return true
  } finally { ctx.restore() }
}
