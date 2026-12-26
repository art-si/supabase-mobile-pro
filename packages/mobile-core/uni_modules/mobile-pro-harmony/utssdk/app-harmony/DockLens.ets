// GlassTabBar, bilalgursen/liquid-glass 38ed8b9 (MIT).
// Copyright (c) 2026 Bilal Abdullah Gürşen. See vendor/liquid-glass/LICENSE.
// ArkTS worker translation of tabProfile through tabFace in engine.ts.
// All optical lengths are logical pixels. The source is premultiplied RGBA
// from the dock's transparent foreground. Vapor on Harmony uploads premultiplied
// RGBA too. A black drop shadow adds opacity without adding colour.
// Direct HAR consumers without the native extension use the shared Canvas2D path.
export async function paintWash(args: number[]): Promise<ArrayBuffer> {
  return new ArrayBuffer(0)
}

function smooth(a: number, b: number, value: number): number {
  if (value <= a) return 0
  if (value >= b) return 1
  const t = (value - a) / (b - a)
  return t * t * (3 - 2 * t)
}

function profile(depth: number, band: number): number {
  const t = depth / Math.max(.0001, band)
  return t >= 1 ? 0 : 1 - Math.sqrt(t * (2 - t))
}

function edge(value: number): number {
  const a = Math.abs(value) * .70710678
  const t = 1 + a * (.278393 + a * (.230389 + a * (.000972 + a * .078108)))
  return .5 * (1 + Math.sign(value) * (1 - 1 / (t * t * t * t)))
}

function line(d: number, width: number, aa: number): number {
  const first = smooth(-aa, aa, width * .173 - d)
  const last = smooth(-aa, aa, width * .827 - d)
  return Math.max(0, (7 * (first + last) + 16 * smooth(-aa, aa, width * .5 - d)) / 30 - smooth(-aa, aa, -d))
}

function lit(color: number, shade: number, sheen: number, rim: number, trim: number, weight: number): number {
  const finish = Math.min(255, color * (1 - shade) * (1 - sheen) + 255 * (sheen + rim)) * (1 - trim)
  return color + (finish - color) * weight
}

export class DockLens {
  private ink: Uint8Array
  private stride: number
  private rows: number
  private fx: number
  private fy: number
  private offset: number
  private rail: number
  private halfSpan: number
  private up: number
  private size: number
  private zoom: number
  private r: number
  private dx: number
  private dy: number
  private dark: boolean
  private px: number
  private red: number
  private green: number
  private blue: number
  private dr: number
  private dg: number
  private db: number
  private sr: number = 0
  private sg: number = 0
  private sb: number = 0

  constructor(buffer: ArrayBuffer, args: number[]) {
    this.ink = new Uint8Array(buffer)
    this.stride = args[0]
    this.rows = args[1]
    const width = args[2], height = args[3]
    this.fx = this.stride / (width - 16)
    this.fy = this.rows / (height - 10)
    this.px = 1 / args[4]
    this.offset = args[10] + 1 - width / 2
    this.rail = height / 2 - 1
    this.halfSpan = (width - height) / 2
    this.r = Math.min(args[11], args[12]) / 2
    this.dx = args[11] / 2 - this.r
    this.dy = args[12] / 2 - this.r
    this.up = args[13]
    this.size = args[14]
    this.zoom = Math.max(.001, args[15])
    const page = args[16], track = args[17]
    this.dark = args[18] !== 0
    this.red = page >> 16 & 255
    this.green = page >> 8 & 255
    this.blue = page & 255
    this.dr = (track >> 16 & 255) - this.red
    this.dg = (track >> 8 & 255) - this.green
    this.db = (track & 255) - this.blue
  }

  private backdrop(x: number, y: number): void {
    const dx = Math.max(Math.abs(this.offset + x) - this.halfSpan, 0)
    const within = this.rail - Math.sqrt(dx * dx + y * y)
    const t = smooth(-.5 * this.px, .5 * this.px, within)
    this.sr = this.red + this.dr * t
    this.sg = this.green + this.dg * t
    this.sb = this.blue + this.db * t
  }

  // tabSeen. Sample the matte and the ink on different rays. Read all
  // channels at once and reuse the registers for each wavelength.
  private seen(x: number, y: number): void {
    const dx = x - Math.min(this.dx, Math.max(-this.dx, x))
    const dy = y - Math.min(this.dy, Math.max(-this.dy, y))
    const len = Math.sqrt(dx * dx + dy * dy)
    const depth = this.r - len
    if (depth <= 0) {
      this.backdrop(x, y)
      return
    }
    const nx = len > .0001 ? dx / len : 0, ny = len > .0001 ? dy / len : -1
    const inner = Math.min(60, .3 * this.r) * this.up * profile(depth, Math.min(.2 * this.r, 20) * this.up)
    const below = 9 * this.size * profile(depth + inner, 36)
    const ground = below * this.up - inner
    this.backdrop(x + nx * ground, y + ny * ground)
    const material = .4 * this.r * this.up * profile(depth, .32 * this.r)
    const shift = material + 17.5 * this.up * profile(depth + material, 11.2)
    const u = (this.offset + (x - nx * shift) / this.zoom) * this.fx + this.stride / 2 - .5
    const v = (y - ny * shift) / this.zoom * this.fy + this.rows / 2 - .5
    if (u <= -1 || v <= -1 || u >= this.stride || v >= this.rows) return
    const i = Math.floor(u), j = Math.floor(v)
    // The original foreground has transparent padding. Keep the edge
    // texels, weighting off-row taps by zero instead of wrapping the row.
    const right = Math.min(this.stride - 1, i + 1), bottom = Math.min(this.rows - 1, j + 1)
    const a = (Math.max(i, 0) + Math.max(j, 0) * this.stride) * 4
    const b = (right + Math.max(j, 0) * this.stride) * 4
    const c = (Math.max(i, 0) + bottom * this.stride) * 4
    const d = (right + bottom * this.stride) * 4
    const data = this.ink
    if (!(data[a + 3] | data[b + 3] | data[c + 3] | data[d + 3])) return
    const du = u - i, dv = v - j
    const west = i < 0 ? 0 : 1 - du, east = i === this.stride - 1 ? 0 : du
    const north = j < 0 ? 0 : 1 - dv, south = j === this.rows - 1 ? 0 : dv
    const wa = west * north, wb = east * north, wc = west * south, wd = east * south
    const alpha = wa * data[a + 3] + wb * data[b + 3] + wc * data[c + 3] + wd * data[d + 3]
    let red = wa * data[a] + wb * data[b] + wc * data[c] + wd * data[d]
    let green = wa * data[a + 1] + wb * data[b + 1] + wc * data[c + 1] + wd * data[d + 1]
    let blue = wa * data[a + 2] + wb * data[b + 2] + wc * data[c + 2] + wd * data[d + 2]
    if (this.dark) {
      const glow = alpha * .62 / 255
      red = Math.min(alpha, red + glow * Math.max(0, this.sr - 15.3))
      green = Math.min(alpha, green + glow * Math.max(0, this.sg - 15.3))
      blue = Math.min(alpha, blue + glow * Math.max(0, this.sb - 15.3))
    }
    const rest = 1 - alpha / 255
    this.sr = red + this.sr * rest
    this.sg = green + this.sg * rest
    this.sb = blue + this.sb * rest
  }

  private tabLens(x: number, y: number, nx: number, ny: number, depth: number): void {
    this.seen(x, y)
    if (depth <= 0 || depth >= 14) return
    const step = 2 * this.r * this.up / 57
    const sx = (-.258819 * nx + .965926 * ny) * step
    const sy = (.965926 * nx + .258819 * ny) * step
    const r = this.sr, g = this.sg, b = this.sb
    let warm = 0, middle = 3 * g, cool = 0
    for (let k = 1; k <= 3; k++) {
      this.seen(x + k * sx, y + k * sy)
      warm += k * this.sr
      middle += (3 - k) * this.sg
      this.seen(x - k * sx, y - k * sy)
      cool += k * this.sb
      middle += (3 - k) * this.sg
    }
    const split = (1 - depth / 14) * smooth(0, this.px, depth) * this.up
    this.sr = r + (warm / 6 - r) * split
    this.sg = g + (middle / 9 - g) * split
    this.sb = b + (cool / 6 - b) * split
  }

  paint(args: number[]): ArrayBuffer {
    const width = args[8], height = args[9]
    const result = new ArrayBuffer(width * height * 4)
    const out = new Uint8ClampedArray(result)
    const cx = args[10] + 13, cy = args[3] / 2 + 16
    const aa = .8 * this.px, sigma = 1 + 2 * this.up
    for (let j = 0; j < height; j++) {
      const y = (args[7] + j + .5) / args[5] - cy
      const dy = y - Math.min(this.dy, Math.max(-this.dy, y))
      const dropY = Math.max(0, Math.abs(y - 8) - this.dy)
      for (let i = 0; i < width; i++) {
        const x = (args[6] + i + .5) / args[4] - cx
        const dx = x - Math.min(this.dx, Math.max(-this.dx, x))
        const len = Math.sqrt(dx * dx + dy * dy)
        const depth = this.r - len
        const nx = len > .0001 ? dx / len : 0, ny = len > .0001 ? dy / len : -1
        const vertical = Math.abs(ny)
        const cover = smooth(-aa, aa, depth)
        const pos = 4 * (j * width + i)
        let alpha = cover
        if (cover < 1) {
          const drop = Math.sqrt(dx * dx + dropY * dropY) - this.r
          let shadow = .1 * this.up * (edge((drop + 4) / sigma) - edge(drop / sigma))
          if (depth > -.85 - aa) {
            this.backdrop(x, y)
            const luma = (.2126 * this.sr + .7152 * this.sg + .0722 * this.sb) / 255
            const amount = (this.dark ? .46 : .38) * (1 - (this.dark ? 1 : .7) * vertical) / Math.max(.35, luma)
            const hair = line(-depth, .85, aa) * Math.min(amount, .9)
            shadow += Math.min(.95, (1.45 + .6 * vertical) * hair) * this.up * (1 - shadow)
          }
          alpha += shadow * (1 - cover)
        }
        out[pos + 3] = 255 * alpha
        if (cover <= 0) continue
        this.tabLens(x, y, nx, ny, depth)
        const weight = this.up * (1 - smooth(.16, .4, depth / this.r))
        if (weight > 0) {
          const z = Math.max(0, depth)
          const bump = z < 7 ? smooth(0, 7, z) : 1 - smooth(7, 18, z)
          const shade = .019 * (Math.max(-ny, 0) * bump + (1 - vertical) * (1 - smooth(5, 17, z)))
          const shine = vertical * vertical * vertical
          const sheen = (this.dark ? .0825 : .099) * shine * Math.max(0, 1 - z / 6)
          const divisor = Math.max(.0001, cover)
          const rim = (this.dark ? .275 : .198) * shine * line(depth, 1.02, aa) / divisor
          const trim = Math.min(1, line(depth, .9 * this.px, aa) / divisor) * (this.dark ? .07 * (1 - vertical) : .16)
          this.sr = lit(this.sr, shade, sheen, rim, trim, weight)
          this.sg = lit(this.sg, shade, sheen, rim, trim, weight)
          this.sb = lit(this.sb, shade, sheen, rim, trim, weight)
        }
        out[pos] = Math.min(255, this.sr) * cover
        out[pos + 1] = Math.min(255, this.sg) * cover
        out[pos + 2] = Math.min(255, this.sb) * cover
      }
    }
    return result
  }
}
