import { paintNativeSurface } from './native-glass-surface'

// Android can draw the same small gradients and arcs on an ordinary View.
// Keep the optics in the shared painter. Never create a GL surface per row.
type Fill = string | ReturnType<typeof gradient>
type Surface = Parameters<typeof paintNativeSurface>[3]

function argb(value: string) {
  if (/^#[\da-f]{6}$/i.test(value)) return parseInt(value.slice(1), 16) | 0xff000000
  const components = /^rgba?\(([^)]+)\)$/.exec(value)?.[1].split(',').map(Number)
  if (!components || components.length < 3 || !components.every(Number.isFinite))
    throw new Error('Unsupported glass colour')
  const [r, g, b, a = 1] = components
  return (Math.round(Math.min(1, Math.max(0, a)) * 255) << 24) | (r << 16) | (g << 8) | b
}

function gradient(axis: number[]) {
  const stops: number[] = [], colors: number[] = []
  return {
    axis, stops, colors,
    addColorStop(offset: number, color: string) {
      stops.push(offset)
      colors.push(argb(color))
    }
  }
}

function pigment(fill: Fill) {
  return typeof fill === 'string' ? argb(fill) : fill
}

export function rimPlan(width: number, height: number, density: number, surface: Surface, dark: boolean,
  accent: string, press: Parameters<typeof paintNativeSurface>[6], paper?: string, hybrid?: boolean, smoothCaps?: boolean) {
  if (surface.card || (surface.roundIcon && !hybrid) || !(density > 0)) return
  const layers: object[] = []
  let path: number[][] = []
  // The shared painter works in logical coordinates, snapping joins to
  // canvas.height. GlassRimSurface scales to the real view exactly once.
  const ctx = {
    canvas: { width: Math.round(width * density), height: Math.round(height * density) },
    clearRect() { layers.length = 0 }, save() {}, restore() {}, scale() {},
    fillStyle: '' as Fill, strokeStyle: '' as Fill, lineWidth: 1, globalAlpha: 1,
    createLinearGradient(x: number, y: number, x2: number, y2: number) {
      return gradient([x, y, x2, y2])
    },
    createRadialGradient(x: number, y: number, start: number, cx: number, cy: number, radius: number) {
      if (start || x !== cx || y !== cy) throw new Error('Expected concentric glass light')
      return gradient([x, y, radius])
    },
    fillRect(x: number, y: number, w: number, h: number) {
      layers.push({ fill: pigment(this.fillStyle), rect: [x, y, x + w, y + h] })
    },
    beginPath() { path = [] },
    arc(x: number, y: number, r: number, from: number, to: number) {
      path.push([x, y, r, from * 180 / Math.PI, (to - from) * 180 / Math.PI])
    },
    lineTo(x: number, y: number) { path.push([x, y]) },
    closePath() { path.push([]) },
    stroke() {
      layers.push({ fill: pigment(this.strokeStyle), path, weight: this.lineWidth, alpha: this.globalAlpha })
    }
  }
  if (paintNativeSurface(ctx as unknown as CanvasRenderingContext2D, width, height, surface, dark, accent,
    press, paper, hybrid, smoothCaps)) return JSON.stringify(layers)
}
