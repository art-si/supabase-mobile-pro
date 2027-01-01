// GlassTabBar (bilalgursen/liquid-glass 38ed8b9, MIT, see vendor/liquid-glass/LICENSE
// and glass-tab-bar-motion.ts). The vector fallback paints the procedural
// backdrop while the HarmonyDock worker or its foreground are unavailable.
// Labels, custom marks and icons remain live and follow the front ray.
export type DockFace = {
  x: number; w: number; h: number; up: number; size: number; zoom: number
}

const clamp = (t: number) => Math.max(0, Math.min(1, t))
function smooth(a: number, b: number, v: number) {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
function profile(depth: number, band: number) {
  const t = clamp(depth / Math.max(.0001, band))
  return 1 - Math.sqrt(t * (2 - t))
}

// tabField, with a non-negative distance measured inwards. This also
// covers a vertical lens on a narrow bar or with a large accessibility font.
function field(x: number, y: number, hx: number, hy: number) {
  const radius = Math.min(hx, hy)
  const dx = x - Math.min(hx - radius, Math.max(radius - hx, x))
  const dy = y - Math.min(hy - radius, Math.max(radius - hy, y))
  const length = Math.sqrt(dx * dx + dy * dy)
  return { nx: length ? dx / length : 0, ny: length ? dy / length : -1, depth: radius - length }
}

export function dockProjection(face: DockFace, x: number, y: number, extent: number) {
  const { nx, ny, depth } = field(x, y, face.w / 2, face.h / 2)
  const weight = smooth(-extent, extent, depth) * Math.min(1, face.up / .25)
  if (!weight) return { transform: 'scale(1)' }
  const size = Math.min(face.w, face.h)
  const material = .2 * size * face.up * profile(depth, .16 * size)
  const content = 17.5 * face.up * profile(depth + material, 11.2)
  const shift = weight * (material + content)
  const zoom = 1 + (face.zoom - 1) * weight
  const dx = x * (zoom - 1) + nx * shift
  const dy = y * (zoom - 1) + ny * shift
  return { transform: 'translateX(' + dx.toFixed(3) + 'px) translateY(' + dy.toFixed(3) + 'px) scale(' + zoom.toFixed(5) + ')' }
}

function edge(value: number) {
  const a = Math.abs(value) * .70710678
  const t = 1 + a * (.278393 + a * (.230389 + a * (.000972 + a * .078108)))
  return .5 * (1 + Math.sign(value) * (1 - 1 / (t * t * t * t)))
}

function line(d: number, width: number, px: number) {
  const cover = (x: number) => 1 - smooth(-.8 * px, .8 * px, x)
  return Math.max(0, (7 * (cover(d - width * .173) + cover(d - width * .827)) +
    16 * cover(d - width * .5)) / 30 - cover(d))
}

// The native display list paints the two straight spans and the two caps.
// Sample the same tabSeen background ray and tabFace light through the
// cross-section of each, without pixel readback on Harmony's UI thread.
export function paintDockFace(ctx: CanvasRenderingContext2D, railWidth: number, railHeight: number,
  face: DockFace, colors: { page: number; track: number }, dark: boolean) {
  const { width, height } = ctx.canvas
  const density = width / (railWidth + 24)
  if (!(density > 0) || Math.abs(height - (railHeight + 32) * density) > 3) return false
  const { up, size } = face
  const hx = face.w / 2, hy = face.h / 2, r = Math.min(hx, hy)
  if (!(r > 0)) return false
  const cx = face.x + 13, cy = railHeight / 2 + 16
  const px = 1 / density
  const rgb = (n: number) => [n >> 16 & 255, n >> 8 & 255, n & 255]
  const page = rgb(colors.page), track = rgb(colors.track)
  const luma = (.2126 * page[0] + .7152 * page[1] + .0722 * page[2]) / 255
  function color(depth: number, nx: number, ny: number) {
    const inner = Math.min(60, .3 * r) * up * profile(depth, Math.min(.2 * r, 20) * up)
    const below = 9 * size * profile(depth + inner, 36)
    const ray = r - depth + below * up - inner
    const x = cx - width / (2 * density) + Math.sign(nx) * (hx - r) + nx * ray
    const y = Math.sign(ny) * (hy - r) + ny * ray
    const ground = field(x, y, railWidth / 2 - 1, railHeight / 2 - 1)
    const weight = smooth(-px / 2, px / 2, ground.depth)
    const light = up * (1 - smooth(.16, .4, depth / r))
    const bump = depth < 7 ? smooth(0, 7, depth) : 1 - smooth(7, 18, depth)
    const shade = .019 * (Math.max(-ny, 0) * bump + (1 - Math.abs(ny)) * (1 - smooth(5, 17, depth)))
    const shine = Math.abs(ny * ny * ny)
    const sheen = (dark ? .0825 : .099) * shine * Math.max(1 - depth / 6, 0)
    const cover = smooth(-.8 * px, .8 * px, depth)
    const rim = (dark ? .275 : .198) * shine * line(depth, 1.02, px) / cover
    const trim = Math.min(1, line(depth, px * .9, px) / cover) * (dark ? .07 * (1 - Math.abs(ny)) : .16)
    const channels = page.map((v, i) => {
      const base = (v + (track[i] - v) * weight) / 255
      const lit = Math.min(1, base * (1 - shade) * (1 - sheen) + sheen + rim) * (1 - trim)
      return Math.round(255 * (base + light * (lit - base)))
    })
    return 'rgb(' + channels.join(',') + ')'
  }
  ctx.clearRect(0, 0, width, height)
  ctx.save()
  try {
    ctx.scale(density, density)
    ctx.translate(cx, cy)
    // Each contour includes both straight spans and both caps. Stroking
    // the caps separately leaves two gaps above and below a wide tab.
    function outline(radius: number, offsetY: number) {
      ctx.beginPath()
      if (hx >= hy) {
        ctx.arc(r - hx, offsetY, radius, Math.PI / 2, Math.PI * 1.5)
        ctx.arc(hx - r, offsetY, radius, -Math.PI / 2, Math.PI / 2)
      } else {
        ctx.arc(0, r - hy + offsetY, radius, Math.PI, Math.PI * 2)
        ctx.arc(0, hy - r + offsetY, radius, 0, Math.PI)
      }
      ctx.closePath()
    }
    const sigma = 1 + 2 * up
    outline(r - 2, 8)
    ctx.strokeStyle = 'rgba(0,0,0,' + (.1 * up * (edge(2 / sigma) - edge(-2 / sigma))) + ')'
    ctx.lineWidth = 4
    ctx.stroke()
    // Sample tabFace's vertical normal and faceHairline around the whole
    // contour. The dark theme fades the stroke out at the top and bottom.
    const hair = ctx.createLinearGradient(0, -hy, 0, hy)
    for (const t of [0, .125, .25, .375, .5, .625, .75, .875, 1]) {
      const ny = clamp((Math.abs(2 * t - 1) * hy - hy + r) / r)
      const amount = (dark ? .46 : .38) * (1 - (dark ? 1 : .7) * ny) / Math.max(.35, luma)
      const alpha = up * Math.min(.95, (1.45 + .6 * ny) * Math.min(amount, .9))
      hair.addColorStop(t, 'rgba(0,0,0,' + alpha + ')')
    }
    outline(r + .425, 0)
    ctx.lineWidth = .85
    ctx.strokeStyle = hair
    ctx.stroke()
    const stops = [0, px * .5, px, 1.3, 3, 6, 9, 13, 18].filter(v => v < r)
    stops.push(r)
    // Paint the whole capsule before shading its ends. A failed cap fill
    // otherwise exposes the resting selection on either side of a rectangle.
    const wide = hx >= hy
    const body = wide ? ctx.createLinearGradient(0, -r, 0, r) : ctx.createLinearGradient(-r, 0, r, 0)
    for (const depth of stops) {
      body.addColorStop(depth / (2 * r), color(depth, wide ? 0 : -1, wide ? -1 : 0))
    }
    for (let i = stops.length - 2; i >= 0; i--) {
      const depth = stops[i]
      body.addColorStop(1 - depth / (2 * r), color(depth, wide ? 0 : 1, wide ? 1 : 0))
    }
    ctx.fillStyle = body
    outline(r, 0)
    ctx.fill()
    for (const side of [-1, 1]) {
      const x = side * (hx - r), y = side * (hy - r)
      const start = (wide ? side < 0 ? .5 : -.5 : side < 0 ? 1 : 0) * Math.PI
      // Use an increasing radius on ArkUI, keeping the same optical depth.
      const cap = ctx.createRadialGradient(x, y, 0, x, y, r)
      for (let i = stops.length - 1; i >= 0; i--) {
        const depth = stops[i]
        cap.addColorStop(1 - depth / r, color(depth, wide ? side : 0, wide ? 0 : side))
      }
      ctx.fillStyle = cap
      ctx.beginPath()
      ctx.arc(x, y, r, start, start + Math.PI)
      ctx.closePath()
      ctx.fill()
    }
    return true
  } finally { ctx.restore() }
}
