type Wash = { base?: string; accent: string; dark: boolean; tabbed: boolean; auth: boolean; width: number; height: number }
type Light = { x: number; y: number; rx: number; ry: number; rgb: number[]; alpha: number }

// #ifdef APP-HARMONY
let readWindow: (() => number[]) | undefined
export function setHarmonyWashReader(read: () => number[]) { readWindow = read }

type Painter = (args: number[]) => Promise<ArrayBuffer>
let painter: Painter | undefined
let physical: { key: string; job: Promise<ArrayBuffer> } | undefined
export function setHarmonyWashPainter(next: Painter | undefined) {
  physical = undefined
  painter = next
}

// A full-window background needs a single physical rectangle. DCloud rounds
// both insets but ceils the two window dimensions. Reconcile all four values
// before using any of them. A child page, keyboard resize or stale orientation
// keeps its own layout. This never changes content, hit boxes or system bars.
export function harmonyWashViewport(width: number, height: number, top: number, bottom: number) {
  if (!readWindow) return
  try {
    const bounds = readWindow()
    if (bounds.length !== 5) return
    const [w, h, t, b, density] = bounds
    if (!Number.isFinite(density) || density <= 0 ||
      ![w, h, t, b].every(n => Number.isSafeInteger(n) && n >= 0) ||
      !w || h <= t + b || Math.ceil(w / density) !== width || Math.ceil(h / density) !== height ||
      Math.round(t / density) !== top || Math.round(b / density) !== bottom) return
    return { width: w / density, height: (h - t - b) / density, top: t / density }
  } catch { /* The previous window can be gone while navigation is finishing. */ }
}
// #endif

const hex = /^#[0-9a-f]{6}$/i
const channels = (value: string) => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16))

// workspace.scss paints the foot first, then the side, highlight and key.
function lights({ accent, dark, tabbed, auth }: Wash, w: number, h: number): Light[] {
  const rgb = channels(accent)
  return [
    { x: w, y: h, rx: w * 1.12, ry: Math.min(.48 * h, 400), rgb, alpha: auth ? .08 : tabbed ? .02 : .01 },
    { x: 0, y: Math.min(.51 * h, 440), rx: w * .76, ry: Math.min(.44 * h, 380), rgb, alpha: auth ? .06 : .01 },
    { x: 0, y: 0, rx: w * .85, ry: Math.min(.42 * h, 360), rgb: dark ? [0, 0, 0] : [255, 255, 255], alpha: dark ? .26 : .78 },
    { x: .98 * w, y: 0, rx: w * .92 * .96, ry: Math.min(.48 * h, 410) * .96, rgb, alpha: auth ? (dark ? .16 : .12) : tabbed ? .04 : .03 }
  ]
}

// Both optional native painters consume the same four optical layers.
function lightParameters(options: Wash, width: number, height: number) {
  const layers: number[] = []
  for (const { x, y, rx, ry, alpha, rgb } of lights(options, width, height)) {
    layers.push(x, y, rx, ry, alpha, ...rgb)
  }
  return layers
}

export function workspaceWashPlan(options: Wash) {
  const width = Math.round(options.width), height = Math.round(options.height)
  if (!(width > 0 && height > 0) || !options.base || !hex.test(options.base) || !hex.test(options.accent)) return
  const layers = lightParameters(options, width, height)
  return { width, height, base: parseInt(options.base.slice(1), 16), layers: layers.join(',') }
}

// The H5 gradients use 8x8 ordered dithering on premultiplied RGB. Alpha
// stays uniform. Compositing the translucent layers together before adding
// the page colour loses entire steps in gradients as faint as 1%.
const noise = new Float32Array(64)
for (let y = 0; y < 8; y++) {
  for (let x = 0; x < 8; x++) {
    const index = (y & 1) * 32 + (x & 1) * 16 + (y & 2) * 4 + (x & 2) * 2 + (y & 4) / 2 + (x & 4) / 4
    const offset = (index - 31.5) * 4
    noise[y * 8 + x] = (offset - Math.sign(offset) * .5) / 255
  }
}

// Reuse one logical bitmap across layout retries and pages of the same theme.
let last: { key: string; pixels: Uint32Array } | undefined
function raster(options: Wash, w: number, h: number, base: string) {
  const key = [w, h, base, options.accent, options.dark, options.tabbed, options.auth].join('/')
  if (last?.key === key) return last.pixels
  const [red, green, blue] = channels(base)
  const pixels = new Uint32Array(w * h)
  const data = new Uint8ClampedArray(pixels.buffer)
  data.set([red, green, blue, 255])
  pixels.fill(pixels[0])
  // Use the same half-step bias for colour and coverage so a highlight
  // cannot produce a premultiplied RGB value above its opacity.
  const round = .5 - 1 / 1024
  for (const { x: cx, y: cy, rx, ry, rgb, alpha } of lights(options, w, h)) {
    const left = Math.max(0, Math.floor(cx - rx)), right = Math.min(w, Math.ceil(cx + rx))
    const end = Math.min(h, Math.ceil(cy + ry))
    for (let y = Math.max(0, Math.floor(cy - ry)); y < end; y++) {
      const dy = (y + .5 - cy) / ry
      // H5 raster tiles have a one-pixel gutter on each side.
      const row = ((1 + (y - 1) % (256 - 2)) & 7) * 8
      for (let x = left; x < right; x++) {
        const dx = (x + .5 - cx) / rx
        const strength = alpha * (1 - Math.sqrt(dx * dx + dy * dy))
        const coverage = Math.floor(255 * strength + round)
        if (coverage <= 0) continue
        const dither = noise[row + (x & 7)] + round
        const i = (y * w + x) * 4
        for (let k = 0; k < 3; k++) {
          const source = Math.min(coverage, Math.floor(rgb[k] * strength + dither))
          data[i + k] = source + Math.round(data[i + k] * (255 - coverage) / 255)
        }
      }
    }
  }
  last = { key, pixels }
  return pixels
}

// Vapor owns the backing resolution. Copy physical rows directly, expanding
// logical texels only on fallback hosts. Reuse one strip in both cases.
function upload(ctx: CanvasRenderingContext2D, pixels: Uint32Array, w: number, h: number, area: Wash, density?: number) {
  let { width, height } = ctx.canvas
  let columnsUsed = width, rowsUsed = height
  // #ifdef APP-HARMONY
  // Vapor reports vp2px(layout), which can include half a physical row.
  // ArkUI returns whole pixels. Partition that same grid before allocating
  // any strip so the final read cannot invalidate the preceding uploads.
  width = Math.floor(width + 1e-10)
  height = Math.floor(height + 1e-10)
  if (!(width > 0 && height > 0)) return false
  columnsUsed = width
  rowsUsed = height
  if (density && density > 0 && (!Number.isInteger(area.width) || !Number.isInteger(area.height))) {
    const cols = Math.round(area.width * density), rows = Math.round(area.height * density)
    if (cols > 0 && rows > 0 && cols <= width && rows <= height &&
      width - cols < density && height - rows < density) {
      columnsUsed = cols
      rowsUsed = rows
    }
  }
  // #endif
  // Harmony converts upload positions to whole logical pixels. Select the
  // smallest physical step representing a whole number of logical rows.
  // As in beginTrack, tolerate integer-sized layout and eighth-step DPRs.
  const eighths = Math.max(8, Math.round(8 * (density || width / w)))
  let step = eighths
  for (let factor = 8; factor > 1; factor /= 2) {
    if (eighths % factor === 0) { step = eighths / factor; break }
  }
  let stripBytes = 1024 * 1024
  // #ifndef APP-HARMONY
  // Leave room for the native transfer header and any encoded copy of RGBA.
  stripBytes = 128 * 1024
  // #endif
  const rows = Math.min(height, step * Math.max(1, Math.floor(stripBytes / (4 * width * step))))
  // Native createImageData is unavailable. Only read the empty wash canvas.
  let strip = ctx.getImageData(0, 0, width, rows)
  const columns = new Uint32Array(width)
  for (let x = 0; x < columnsUsed; x++) columns[x] = Math.floor((x + .5) * w / columnsUsed)
  for (let start = 0; start < height; start += rows) {
    // Use a short final buffer so its origin stays aligned without clipping.
    const count = Math.min(rows, height - start)
    if (count < rows) strip = ctx.getImageData(0, 0, width, count)
    const bytes = strip.data
    // #ifdef APP-HARMONY
    if (strip.width !== width || strip.height !== count || bytes.byteLength !== width * count * 4) return false
    // #endif
    const output = new Uint32Array(bytes.buffer, bytes.byteOffset, width * count)
    if (width === w && height === h && columnsUsed === width && rowsUsed === height) {
      output.set(pixels.subarray(start * w, (start + count) * w))
    } else if (columnsUsed === w && rowsUsed === h) {
      for (let y = 0; y < count; y++) {
        const i = y * width, source = (start + y) * w
        if (start + y >= rowsUsed) { output.fill(0, i); break }
        output.set(pixels.subarray(source, source + w), i)
        output.fill(0, i + w, i + width)
      }
    } else {
      let previous = -1
      for (let y = 0; y < count; y++) {
        const i = y * width
        if (start + y >= rowsUsed) { output.fill(0, i); break }
        const source = Math.floor((start + y + .5) * h / rowsUsed) * w
        if (source === previous) output.copyWithin(i, i - width, i)
        else {
          for (let x = 0; x < columnsUsed; x++) output[i + x] = pixels[source + columns[x]]
          if (columnsUsed < width) output.fill(0, i + columnsUsed, i + width)
        }
        previous = source
      }
    }
    ctx.putImageData(strip, 0, start)
    // #ifndef APP-HARMONY
    // Harmony rounds a one-physical-pixel read down to an empty logical area.
    if (start === 0 && ctx.getImageData(0, 0, 1, 1).data[3] !== 255) return false
    // #endif
  }
  return true
}

// #ifdef APP-HARMONY
function requestWash(ctx: CanvasRenderingContext2D, options: Wash, base: string, density: number) {
  if (!painter || !(density > 1 && density <= 8)) return
  const w = Math.round(options.width * density), h = Math.round(options.height * density)
  const dx = Math.floor(ctx.canvas.width + 1e-10) - w, dy = Math.floor(ctx.canvas.height + 1e-10) - h
  if (!(w > 0 && h > 0 && w * h <= 4 * 1024 * 1024 && dx >= 0 && dy >= 0 && dx < density && dy < density)) return
  const layers = lightParameters(options, Math.ceil(w / density), Math.ceil(h / density))
  const args = [w, h, density, parseInt(base.slice(1), 16), ...layers]
  const key = args.join(',')
  if (physical?.key !== key) {
    const job = painter(args)
    physical = { key, job }
  }
  return { w, h, job: physical.job }
}
// #endif

export function paintWorkspaceWash(ctx: CanvasRenderingContext2D, options: Wash, allowPixels = true,
  density?: number, current?: () => boolean): void | Promise<void> {
  const { width, height } = ctx.canvas
  const w = Math.round(options.width), h = Math.round(options.height)
  if (!width || !height || !(w > 0 && h > 0)) return
  ctx.clearRect(0, 0, width, height)
  if (!hex.test(options.accent)) return
  const base = options.base
  if (allowPixels && w * h <= 2 * 1024 * 1024 && base && hex.test(base) && typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function') {
    // #ifdef APP-HARMONY
    if (density && current) {
      let request: ReturnType<typeof requestWash>
      try { request = requestWash(ctx, options, base, density) }
      catch { /* A host without the optional worker uses the logical raster. */ }
      if (request) {
        const { job, w: cols, h: rows } = request
        // Use inexpensive vector lights while the worker prepares the full grid.
        try { paintWorkspaceWash(ctx, options, false) } catch { /* Canvas may be pixel-only. */ }
        return job.then(buffer => {
          if (buffer.byteLength !== cols * rows * 4) throw Error('Incomplete background')
          if (current() && !upload(ctx, new Uint32Array(buffer), cols, rows, options, density))
            throw Error('Background upload rejected')
        }).catch(() => {
          if (physical?.job === job) physical = undefined
          if (current()) paintWorkspaceWash(ctx, options, true, density)
        })
      }
    }
    // #endif
    try {
      if (upload(ctx, raster(options, w, h, base), w, h, options, density)) return
    } catch { /* Some hosts expose the pixel APIs without writable typed arrays. */ }
    ctx.clearRect(0, 0, width, height)
  }
  for (const { x, y, rx, ry, rgb, alpha } of lights(options, w, h)) {
    ctx.save()
    try {
      ctx.scale(width / w, height / h)
      ctx.translate(x, y)
      ctx.scale(1, ry / rx)
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
      gradient.addColorStop(0, 'rgba(' + rgb.join(',') + ',' + alpha + ')')
      gradient.addColorStop(1, 'rgba(' + rgb.join(',') + ',0)')
      ctx.fillStyle = gradient
      ctx.fillRect(-rx, -rx, 2 * rx, 2 * rx)
    } finally { ctx.restore() }
  }
}
