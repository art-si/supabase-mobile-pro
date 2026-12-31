import type { SweepDirection } from '../../../composables/glass/glass-sweep'
export { bezierEase } from '../../../vendor/liquid-glass/glass-wave-model'
import {
  defaultStyle, duration, hexToRgb, lightStyle, makeParticles, newFront, particleAt, rgbToHex, waveFront,
  type Rect, type RGB
} from '../../../vendor/liquid-glass/glass-wave-model'

export interface NativeSweep {
  sequence: number
  host: string
  dark: boolean
  from: SweepDirection
  width: number
  height: number
  trigger?: Rect
  colors?: readonly string[] | null
}

export type WaveLayer = Record<string, string>
const px = (n: number) => Math.round(n * 10) / 10 + 'px'

// Cosine palette and phone-relative units from liquid-glass/glass-sweep.ts.
// The native layer accepts hex overrides and never probes colours via a DOM.
function palette(colors?: readonly string[] | null) {
  if (colors?.length && colors.every(c => /^#[0-9a-f]{6}$/i.test(c))) {
    const [deep, vivid, light, pale] = [0, 1, 2, 3].map(i => hexToRgb(colors[i % colors.length]))
    const mix = (a: RGB, b: RGB) => a.map((v, i) => (v + b[i]) / 2) as RGB
    return [vivid, light, deep, pale, vivid, mix(light, pale), mix(vivid, deep)]
  }
  return Array.from({ length: 7 }, (_, i) =>
    [0.3868, 0.4775, 0.9051].map((a, j) => {
      const phase = i / 14 + [0.4333, 0.0268, 0.7671][j]
      return 255 * Math.max(0, Math.min(1, a + [0.3987, 0.2431, 0.0931][j] * Math.cos(2 * Math.PI * phase)))
    }) as RGB)
}

export function createNativeWave(request: NativeSweep) {
  const { width, height, from, dark, trigger } = request
  const k = Math.max(0.6, Math.min(2.2, Math.sqrt(width * height / (393 * 852))))
  const w = width / k
  const h = height / k
  const type = from === 'center' ? 'center' : from === 'left' || from === 'right' ? 'horizontal' : 'vertical'
  let source: Rect
  if (type === 'center') {
    source = trigger && trigger.w > 0 && trigger.h > 0
      ? { x: trigger.x / k, y: trigger.y / k, w: trigger.w / k, h: trigger.h / k }
      : { x: w / 2 - 29, y: h / 2 - 29, w: 58, h: 58 }
  } else if (type === 'horizontal') {
    source = { x: (from === 'right' ? w : 0) - 20, y: 24, w: 40, h: h - 48 }
  } else {
    source = { x: 24, y: (from === 'bottom' ? h : 0) - 20, w: w - 48, h: 40 }
  }
  const base = defaultStyle(type)
  base.cornerRadius = 0
  base.hairlineWidth /= Math.sqrt(k)
  base.particleSize /= Math.sqrt(k)
  const colors = palette(request.colors).map(rgbToHex)
  const style = dark ? base : lightStyle(base)
  const seconds = duration(style)
  const front = newFront()
  const ink = dark ? '#ffffff' : '#171a2e'
  // Keep the native view count bounded even on large tablets.
  const dots = makeParticles(style).filter((_, i) => i % 7 === 0)
  const spot = { x: 0, y: 0, a: 0 }
  function sample(elapsedMs: number) {
    return waveFront(Math.min(1, elapsedMs / (seconds * 1000)), source, w, h, style, null, front)
  }
  function layers() {
    const rows: WaveLayer[] = []
    const f = front
    const along = (f.spine + f.radius) / f.squash
    const rx = (f.sideways ? f.radius : along) * k
    const ry = (f.sideways ? along : f.radius) * k
    function outline(x: number, y: number, a: number, b: number, thickness: number, color: string, alpha: number, radius: number) {
      if (alpha < 0.004 || a <= 0 || b <= 0) return
      rows.push({
        left: px(x - a), top: px(y - b), width: px(2 * a), height: px(2 * b),
        borderRadius: px(radius), borderWidth: px(Math.min(a, b, thickness)), borderColor: color,
        opacity: String(Math.min(1, alpha))
      })
    }
    if (!f.hasCleared) {
      const band = f.glow * style.strength
      const crest = (thickness: number, offset: number, color: string, alpha: number) => {
        const shift = k * (offset + thickness / 2)
        outline(f.ox * k, f.oy * k, rx + shift, ry + shift, thickness * k, color, alpha * band, Math.min(rx, ry) + shift)
      }
      crest(112, -12, colors[5], 0.13)
      crest(68, -8, colors[3], 0.21)
      crest(34, -5, colors[1], 0.27)
      crest(14, 0, colors[6], 0.32)
      crest(style.hairlineWidth, 0, ink, style.hairlineOpacity)
    }
    const reach = Math.hypot(w, h) / 2
    const rim = (radius: number) => f.rim * Math.max(0, Math.min(1, (reach - radius) / style.rimSoftness))
    outline(width / 2, height / 2, width / 2, height / 2, style.rimWidth * k, colors[3], rim(f.clearRadius) * 0.28, 0)
    outline(width / 2, height / 2, width / 2, height / 2, style.hairlineWidth * k, ink, rim(f.hairClearRadius) * style.hairlineOpacity, 0)
    for (const p of dots) {
      particleAt(p, f, source, style, spot)
      if (spot.a < 0.02 || spot.x < 0 || spot.x > w || spot.y < 0 || spot.y > h) continue
      const size = p.size * k
      rows.push({ top: px(spot.y * k - size), left: px(spot.x * k - size), width: px(size * 2),
        height: px(size * 2), backgroundColor: ink, borderRadius: px(size), opacity: String(spot.a) })
    }
    return rows
  }
  return { sample, layers, style, durationMs: seconds * 1000 }
}
