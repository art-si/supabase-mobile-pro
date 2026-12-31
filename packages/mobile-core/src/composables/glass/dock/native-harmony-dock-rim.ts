import { getCurrentInstance, onMounted, ref, watch, type Ref } from 'vue'
import { openTrackCanvas } from '../../../utils/glass/native/native-glass-tracks'

// The same Gaussian edge integral as native-dock-face and the GlassTabBar
// shader (bilalgursen/liquid-glass, MIT, see vendor/liquid-glass/LICENSE).
function edge(value: number) {
  const a = Math.abs(value) * Math.SQRT1_2
  const t = 1 + a * (.278393 + a * (.230389 + a * (.000972 + a * .078108)))
  return .5 * (1 + Math.sign(value) * (1 - 1 / (t * t * t * t)))
}

// glass-controls.scss --lens-rim, clipped to the inside of the 1px border.
// Only the transparent inset is drawn here. The live blur, fill, stroke and
// outside shadow remain native siblings below it, even during a gesture.
export function paintHarmonyDockRim(ctx: CanvasRenderingContext2D, w: number, h: number, dark: boolean) {
  const width = Math.floor(ctx.canvas.width), height = Math.floor(ctx.canvas.height)
  if (!(w > 2 && h > 2 && width > 0 && height > 0) || width * height > 1024 * 1024) return false
  const sx = width / w, sy = height / h
  if (Math.abs(sx - sy) > .06) return false
  ctx.clearRect(0, 0, width, height)
  // Vapor can expose fractional backing sizes. ArkUI transfers whole rows
  // and does not provide createImageData. Read only this empty local layer.
  const image = ctx.getImageData(0, 0, width, height)
  const bytes = image.data
  if (image.width !== width || image.height !== height || bytes.byteLength !== width * height * 4) return false
  const pixels = new Uint32Array(bytes.buffer, bytes.byteOffset, width * height)
  const radius = Math.min(w, h) / 2 - 1
  const cap = Math.max(0, (w - h) / 2), side = Math.max(0, (h - w) / 2)
  const highlight = dark ? 0x24 : 0xb0, shadow = dark ? 0x55 : 0x1a
  function distance(dx: number, y: number) {
    const dy = Math.max(0, Math.abs(y) - side)
    return Math.sqrt(dx * dx + dy * dy) - radius
  }
  function color(dx: number, y: number) {
    const d = distance(dx, y)
    const coverage = Math.min(1, .5 - d * sy)
    if (coverage <= 0 || d < -4) return 0 // 1px offset + 3 standard deviations
    // CSS blur radii 1 and 2 give sigma .5 and 1. The first inset is
    // composited over the second.
    const light = highlight * edge(distance(dx, y - 1) / .5)
    const shade = shadow * edge(distance(dx, y + 1)) * (1 - light / 255)
    const opacity = Math.round((light + shade) * coverage)
    if (!opacity) return 0
    // Vapor passes the bytes straight through to ArkUI. Keep RGB premultiplied
    // by the same coverage as alpha so the faint shade cannot add white.
    const channel = (ink: number) => Math.round((light + (dark ? 0 : ink) * shade / 255) * coverage)
    return channel(0x16) | channel(0x17) << 8 | channel(0x3a) << 16 | opacity << 24
  }
  // The two caps are mirror images. A straight span needs only one sample.
  const end = Math.round((w / 2 - cap) * sx)
  for (let y = 0; y < height; y++) {
    const dy = (y + .5) / sy - h / 2, start = y * width
    pixels.fill(color(0, dy), start + end, start + width - end)
    for (let x = 0; x < end; x++) {
      const pixel = color(w / 2 - cap - (x + .5) / sx, dy)
      pixels[start + x] = pixels[start + width - 1 - x] = pixel
    }
  }
  ctx.putImageData(image, 0, 0)
  return true
}

export function useHarmonyDockRim(id: string, visible: Readonly<Ref<boolean>>, dark: Readonly<Ref<boolean>>,
  width: Readonly<Ref<number>>, height: Readonly<Ref<number>>) {
  const owner = getCurrentInstance()!.proxy
  const mounted = ref(false)
  onMounted(() => { mounted.value = true })
  watch([mounted, visible, dark, width, height], ([ready, show, theme, w, h], _, onCleanup) => {
    if (!ready || !show) return
    let current = true
    // Bind after layout, with a single retry for a canvas still attaching.
    const paint = () => openTrackCanvas(id, owner, ctx => {
      if (current && paintHarmonyDockRim(ctx, w, h, theme)) {
        current = false
        clearTimeout(retry)
      }
    })
    const initial = setTimeout(paint, 70)
    const retry = setTimeout(paint, 640)
    onCleanup(() => {
      current = false
      clearTimeout(initial)
      clearTimeout(retry)
    })
  }, { flush: 'post' })
}
