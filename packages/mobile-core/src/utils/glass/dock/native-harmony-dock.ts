import type { DockFace } from './native-dock-face'

type Renderer = {
  decode(png: ArrayBuffer, width: number, height: number): Promise<ArrayBuffer>
  paint(ink: ArrayBuffer, args: number[], sample: number): Promise<ArrayBuffer>
}
let renderer: Renderer | undefined
let primed: Renderer | undefined
// Apps without the optional Harmony services plugin keep live native ink
// and the vector fallback. Never pull an absent UTS module into their build.
export function setHarmonyDockRenderer(value: Renderer) { renderer = value }

type Foreground = {
  takeSnapshot(options: {
    success: (result: { tempFilePath: string }) => void
    fail: (reason: unknown) => void
  }): void
}

// Vapor 5.38 returns null from getHarmonyFrameNode() for ordinary views.
// Only the transparent row owns this ID. The rail, lenses and page are its
// siblings. Release the host's temporary PNG even after navigation/unmount.
async function readInk(id: string) {
  const host = uni as unknown as { getElementById(id: string): Foreground | null }
  const row = host.getElementById(id)
  if (!row) throw Error('Missing dock foreground')
  const path = await new Promise<string>((resolve, reject) => row.takeSnapshot({
    success: result => resolve(result.tempFilePath), fail: reject
  }))
  if (!path) throw Error('Missing dock texture')
  const fs = uni.getFileSystemManager()
  try {
    return await new Promise<ArrayBuffer>((resolve, reject) => fs.readFile({
      filePath: path,
      success: result => typeof result.data === 'string' ? reject(Error('Invalid dock texture')) : resolve(result.data),
      fail: reject
    }))
  } finally {
    fs.unlink({ filePath: path, fail() {} })
  }
}

// A not-yet-decoded icon, a missing glyph run or an opaque host layer
// must never replace the actual slotted controls in the raised lens.
export function validDockInk(pixels: ArrayBuffer, w: number, h: number, labels: boolean[]) {
  if (pixels.byteLength !== w * h * 4 || !labels.length) return false
  const data = new Uint8Array(pixels)
  for (let i = 0; i < labels.length; i++) {
    const from = Math.round(i * w / labels.length), to = Math.round((i + 1) * w / labels.length)
    let mark = false, text = !labels[i], clear = false
    for (let y = 0; y < h && !(mark && text && clear); y++) {
      for (let x = from; x < to; x++) {
        const a = data[(y * w + x) * 4 + 3]
        if (a === 0) clear = true
        else if (a > 40) {
          if (y < h * .55) mark = true
          if (y > h * .69) text = true
        }
      }
    }
    if (!(mark && text && clear)) return false
  }
  return true
}

type Palette = { page: number; track: number }
type Request = { lens: DockFace; colors: Palette; dark: boolean; phase: number }
type Context = CanvasRenderingContext2D

// Match paintDock's text fill on the optical texture only. The original
// alpha is coverage, and the decoded RGBA bytes are premultiplied.
export function tintDockLabels(buffer: ArrayBuffer, width: number, height: number, sy: number, labels: boolean[], color: number) {
  if (color < 0 || !labels.length) return
  const data = new Uint8Array(buffer)
  const start = Math.round(height / 2 + 5 * sy)
  for (let col = 0; col < labels.length; col++) {
    if (!labels[col]) continue
    const from = Math.round(col * width / labels.length), to = Math.round((col + 1) * width / labels.length)
    for (let y = start; y < height; y++) {
      for (let i = (y * width + from) * 4, end = (y * width + to) * 4; i < end; i += 4) {
        const alpha = data[i + 3]
        if (!alpha) continue
        data[i] = Math.round((color >> 16 & 255) * alpha / 255)
        data[i + 1] = Math.round((color >> 8 & 255) * alpha / 255)
        data[i + 2] = Math.round((color & 255) * alpha / 255)
      }
    }
  }
}

// web-glass.paintDock positions the ink relative to the outer rail, then
// draws that texture inside its one-pixel border. Account for that inset
// once when the transparent row changes. Keep the matte and spring in place.
export function insetDockInk(buffer: ArrayBuffer, width: number, height: number, sx: number, sy: number) {
  const x = Math.round(sx), y = Math.round(sy)
  if (x >= width || y >= height || x < 0 || y < 0 || buffer.byteLength !== width * height * 4)
    throw Error('Invalid dock foreground inset')
  const pixels = new Uint8Array(buffer)
  const stride = width * 4
  for (let row = height - 1; row >= y; row--) {
    const start = row * stride
    const source = start - y * stride
    pixels.copyWithin(start + x * 4, source, source + stride - x * 4)
    pixels.fill(0, start, start + x * 4)
  }
  pixels.fill(0, 0, y * stride)
}

export function dockSurface(w: number, h: number, density: number) {
  const width = w + 24, height = h + 32
  // Vapor sizes a native canvas in physical pixels. Use the same 2x cap
  // as the browser foreground and rescale the output about its centre.
  const ratio = Math.min(1, 2 / Math.max(1, density))
  const sw = Math.round(width * ratio), sh = Math.round(height * ratio)
  return {
    width: sw + 'px', height: sh + 'px', left: (w - sw) / 2 - 1 + 'px', top: (h - sh) / 2 - 1 + 'px',
    transform: 'scaleX(' + width / sw + ') scaleY(' + height / sh + ')'
  }
}

// One worker per active dock at most. A slow result may advance the current
// gesture, never a previous gesture, changed theme, covered or detached page.
export function harmonyDock(id: string, present: (visible: boolean) => void, readPhase = () => 0) {
  const api = renderer
  if (!api) return
  let revision = 0, gesture = 0, working = false, traces = 0
  let texture: ArrayBuffer | undefined, latest: Request | undefined
  let surface: Context | undefined, output: ImageData | undefined
  const frameBudget = 1000 / 30
  let shown: DockFace | undefined, shownPhase = 0, visibleUntil = 0
  let width = 0, height = 0, iw = 0, ih = 0, scaleX = 1, scaleY = 1

  function rest() {
    ++gesture
    latest = undefined
    shown = undefined
    present(false)
  }
  function clear() {
    ++revision
    texture = surface = output = undefined
    rest()
  }
  async function prepare(ctx: Context, w: number, h: number, labels: boolean[], label = -1) {
    const ticket = ++revision
    // Vapor reports vp*density. ArkUI ImageData exposes only complete
    // physical rows, including on displays with a fractional scale.
    const sw = Math.floor(ctx.canvas.width + 1e-10), sh = Math.floor(ctx.canvas.height + 1e-10)
    const sx = sw / (w + 24), sy = sh / (h + 32)
    if (!(sx > 0 && sy > 0) || Math.abs(sx - sy) > .06 || sx > 2.06) {
      throw Error('Invalid dock surface ' + sw + 'x' + sh + ' for ' + w + 'x' + h)
    }
    const tw = Math.round((w - 16) * sx), th = Math.round((h - 10) * sy)
    const png = await readInk(id)
    if (ticket !== revision) return false
    const pixels = await api!.decode(png, tw, th)
    if (ticket !== revision) return false
    if (!validDockInk(pixels, tw, th, labels)) throw Error('Incomplete or opaque dock ink')
    tintDockLabels(pixels, tw, th, sy, labels, label)
    insetDockInk(pixels, tw, th, sx, sy)
    // Obtain a reusable ImageData from the empty local optical canvas,
    // never the displayed page. There is no pixel readback while dragging.
    const span = Math.min(sw, Math.ceil(((w - 16) / labels.length + 56) * sx))
    const tile = ctx.getImageData(0, 0, span, sh)
    if (tile.width !== span || tile.height !== sh || tile.data.byteLength !== span * sh * 4)
      throw Error('Invalid dock tile')
    texture = pixels
    width = w
    height = h
    iw = tw
    ih = th
    scaleX = sx
    scaleY = sy
    surface = ctx
    output = tile
    return true
  }
  // Start the real worker and exercise both optical rays on a small tile
  // crossing the upper rim. IDLE priority, no canvas write and no display
  // state. Subsequent theme changes or navigations don't queue another job.
  async function prime(index: number, count: number, colors: Palette, dark: boolean) {
    if (primed === api || working || !texture || index < 0 || index >= count) return
    primed = api
    const cell = (width - 16) / count
    const x = 8 + (index + .5) * cell
    const left = Math.floor((x + 13 - 9) * scaleX), top = Math.floor(19 * scaleY)
    const args = [iw, ih, width, height, scaleX, scaleY, left, top,
      Math.ceil(18 * scaleX), Math.ceil(18 * scaleY), x, cell + 8, height - 8, 1, 1, 1,
      colors.page, colors.track, Number(dark)]
    try {
      await api!.paint(texture, args, -1)
    } catch (error) {
      console.warn('[mobile-core] Dock worker warm-up unavailable', error)
    }
  }
  // If the worker falls over two frames behind the live spring, a moved
  // lens must not stamp its previous position over today's native controls.
  // Allow the vector projection to keep following input until it catches up.
  function displaced(lens: DockFace, next: DockFace | undefined) {
    return next && (Math.abs(next.x - lens.x) * scaleX >= 1 ||
      Math.abs(next.w - lens.w) * scaleX >= 1 || Math.abs(next.h - lens.h) * scaleY >= 1 ||
      Math.abs(next.up - lens.up) * lens.h * scaleY >= 1)
  }
  // During a slow drag the worker can finish just one or two backing
  // pixels behind the finger. Keep the optical result with the current
  // centre if the shape is unchanged. Never borrow a held frame after UP.
  function alignable(lens: DockFace, next?: DockFace) {
    return !!next && Math.abs(lens.x - next.x) <= 1.5 &&
      Math.abs(lens.w - next.w) * scaleX < 1 && Math.abs(lens.h - next.h) * scaleY < 1 &&
      Math.abs(lens.up - next.up) * lens.h * scaleY < 1
  }
  function pendingFace() { return latest?.lens }
  async function run() {
    if (working) return
    working = true
    try {
      while (latest && texture && output && surface) {
        const ticket = gesture
        const request: Request = latest
        latest = undefined
        // Never present held ink after UP, even if the worker finished within one frame.
        // MOVE events share a phase so continuous drags still make progress.
        if (request.phase !== readPhase()) continue
        const { lens, dark, colors } = request
        const sw = Math.round((width + 24) * scaleX)
        const { width: span, height: sh } = output
        const left = Math.max(0, Math.min(sw - span, Math.round((lens.x + 13) * scaleX - span / 2)))
        // Worker ABI: texture, rail, backing scale, destination tile,
        // spring geometry, tab uniforms and resolved palette.
        const args = [iw, ih, width, height, scaleX, scaleY, left, 0, span, sh,
          lens.x, lens.w, lens.h, lens.up, lens.size, lens.zoom, colors.page, colors.track, Number(dark)]
        try {
          const sample = traces < 3 ? ++traces : 0
          const started = Date.now()
          const pixels = await api!.paint(texture, args, sample)
          const received = Date.now()
          if (ticket !== gesture || request.phase !== readPhase()) continue
          const target = pendingFace()
          const align = alignable(lens, target)
          if (received - started > frameBudget && !align && displaced(lens, target)) {
            if (sample) console.info('[mobile-core] Dock stale', sample, 'workerMs', received - started)
            continue
          }
          if (pixels.byteLength !== output.data.byteLength) throw Error('Invalid dock frame')
          output.data.set(new Uint8Array(pixels))
          surface.clearRect(0, 0, sw, sh)
          const shift = align && target ? Math.round((target.x - lens.x) * scaleX) : 0
          surface.putImageData(output, left + shift, 0)
          shown = shift ? { ...lens, x: lens.x + shift / scaleX } : lens
          shownPhase = request.phase
          // A normal worker + putImageData can take nearly two vsyncs.
          // Give the submitted texture time to be seen during release,
          // but cap total age even if the worker or canvas stalls.
          visibleUntil = Math.min(Date.now() + frameBudget, started + 2 * frameBudget)
          present(true)
          if (sample) console.info('[mobile-core] Dock refraction ready', span, sh, 'sample', sample,
            'workerMs', received - started, 'submitMs', Date.now() - received)
        } catch (error) {
          if (ticket !== gesture || request.phase !== readPhase()) continue
          clear()
          console.warn('[mobile-core] Dock refraction unavailable', error)
        }
      }
    } finally { working = false }
  }
  function paint(lens: DockFace, colors: Palette, dark: boolean) {
    if (!texture || !surface || !output) return
    const phase = readPhase()
    if (shown && displaced(shown, lens) &&
        (shownPhase !== phase || (Date.now() > visibleUntil && !alignable(shown, lens)))) {
      shown = undefined
      present(false)
    }
    latest = { lens, colors, dark, phase }
    void run()
  }
  return { clear, rest, prepare, prime, paint }
}
