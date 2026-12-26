import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const file = new URL('../../packages/mobile-core/uni_modules/mobile-pro-harmony/utssdk/app-harmony/DockLens.ets', import.meta.url)
const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
})
const { DockLens } = Function('exports', outputText + '\nreturn exports')({})

// GlassTabBar 38ed8b9, vendor/liquid-glass/engine.ts, tabSeen through tabFace.
// Odd heights put both the front texture and the face on texel centres.
const inkWidth = 320, inkHeight = 53
const canvas = () => new Uint8Array(inkWidth * inkHeight * 4)
const index = (x, y) => 4 * ((26 + y) * inkWidth + 148 + x)
const rgba = (...channels) => [...new Uint8ClampedArray(channels)]
function render(ink, { x = 155.5, w = 110, h = 57, up = 1, size = 1, zoom = 1.16,
  page = 0, track = 0, dark = false, scaleX = 1, scaleY = 1,
  left = 168, top = 47, width = 1, height = 1 } = {}) {
  const args = [inkWidth, inkHeight, 336, 63, scaleX, scaleY, left, top, width, height,
    x, w, h, up, size, zoom, page, track, Number(dark)]
  return new Uint8Array(new DockLens(ink.buffer, args).paint(args))
}

test('tabSeen aligns the live ink row to its padding and magnifies around the moving optical centre', () => {
  const ink = canvas()
  ink.set([200, 0, 0, 255], index(0, 0))
  ink.set([0, 160, 0, 255], index(1, 0))
  assert.deepEqual([...render(ink)], [200, 0, 0, 255])
  assert.deepEqual([...render(ink, { x: 156.5, left: 169 })], [0, 160, 0, 255])
  // With the output pixel fixed and the lens one pixel to its right,
  // sample at the new centre minus the inverse magnification.
  const t = 1 / 1.16
  assert.deepEqual([...render(ink, { x: 156.5 })], rgba(200 * t, 160 * (1 - t), 0, 255))
})

test('tabSeen composites premultiplied foreground once and caps dark glass illumination at ink alpha', () => {
  const ink = canvas()
  const rgb = [124, 48, 7], a = 128
  ink.set([...rgb, a], index(0, 0))
  for (const dark of [false, true]) {
    const color = [96, 55, 12].map((ground, i) => {
      const light = dark ? a * .62 * Math.max(ground / 255 - .06, 0) : 0
      return Math.min(a, rgb[i] + light) + ground * (1 - a / 255)
    })
    assert.deepEqual([...render(ink, { dark, track: 0x60370c })], rgba(...color, 255))
  }
})

test('tabLens resolves all seven spectral taps independently on the straight upper rim', () => {
  // At (0,-21), n=(0,-1), 2r=57. Each ray crosses a one-pixel white
  // stripe at its own bilinear weight, independent of vertical refraction.
  const depth = 7.5
  const smooth = t => t * t * (3 - 2 * t)
  const light = 1 - smooth((depth / 28.5 - .16) / (.4 - .16))
  const shade = .019 * (1 - smooth((depth - 7) / (18 - 7)))
  const split = 1 - depth / 14
  for (let stripe = -3; stripe <= 3; stripe++) {
    const ink = canvas()
    for (let y = -26; y <= 26; y++) ink.set([255, 255, 255, 255], index(stripe, y))
    const tap = k => 255 * Math.max(0, 1 - Math.abs(stripe + k * .965926 / 1.16))
    const red = (tap(1) + 2 * tap(2) + 3 * tap(3)) / 6
    const green = (3 * tap(0) + 2 * (tap(1) + tap(-1)) + tap(2) + tap(-2)) / 9
    const blue = (tap(-1) + 2 * tap(-2) + 3 * tap(-3)) / 6
    const rgb = [red, green, blue].map(v => (tap(0) + split * (v - tap(0))) * (1 - shade * light))
    assert.deepEqual([...render(ink, { top: 26 })], rgba(...rgb, 255), 'stripe ' + stripe)
  }
})

test('tabSeen displaces the rear rail outwards and the front ink inwards at the same pixel', () => {
  const ink = canvas()
  const options = { top: 77, h: 72, page: 0x28323c, track: 0x808080 }
  // y=30 is on the track, but all seven rear rays land beyond its lower edge.
  assert.deepEqual([...render(ink, options)], [40, 50, 60, 255])
  // A grey vertical ramp measures the inverse ray rather than just
  // checking that some ink appears. H5's middle ray reads y=23.61528,
  // and the six spectral neighbours range from 23.44049 to 23.70977.
  for (let y = 18; y <= 25; y++) {
    const v = 32 * (y - 18)
    for (let x = -4; x <= 4; x++) ink.set([v, v, v, 255], index(x, y))
  }
  assert.deepEqual([...render(ink, options)], [181, 180, 177, 255])
  assert.deepEqual([...render(ink, { ...options, up: 0, size: 0, zoom: 1 })], [128, 128, 128, 255])
})

test('front texture interpolates its outer columns and rows against transparent padding', () => {
  const ink = canvas()
  ink.set([100, 80, 40, 255], index(-148, 0))
  ink.set([96, 120, 200, 255], index(171, 0))
  ink.set([15, 30, 60, 255], index(0, -26))
  ink.set([40, 80, 160, 255], index(0, 26))
  assert.deepEqual([...render(ink, { x: 7.5, left: 19, zoom: 2 })], [50, 40, 20, 255])
  assert.deepEqual([...render(ink, { x: 326.5, left: 339 })], [96, 120, 200, 255])
  assert.deepEqual([...render(ink, { x: 326.5, left: 340, zoom: 2 })], [48, 60, 100, 255])
  assert.deepEqual([...render(ink, { top: 21, h: 72, up: 0, zoom: 1 })], [15, 30, 60, 255])
  assert.deepEqual([...render(ink, { top: 73, h: 72, up: 0, zoom: 1 })], [40, 80, 160, 255])
})

test('tabFace returns premultiplied RGBA including the hairline, transparent exterior and eight-pixel drop', () => {
  const ink = canvas()
  const sample = (left, top) => [...render(ink, { left, top, track: 0xffffff })]
  assert.deepEqual(sample(40, 10), [0, 0, 0, 0])
  assert.deepEqual(sample(168, 83), [0, 0, 0, 11])
  // At the right tip, d=0, faceCover=.5 and the combined hairline
  // and shadow give alpha=154.52005/255. Only the face contributes RGB.
  assert.deepEqual(sample(223, 47), [111, 111, 111, 155])
  for (let left = 221; left <= 225; left += .0625) {
    const [r, g, b, a] = sample(left, 47)
    assert.ok(Math.max(r, g, b) <= a, 'rim colour fits within its coverage')
  }
})

test('cropped rendering preserves the global pixel origin on fractional, anisotropic and vertical lenses', () => {
  const ink = canvas()
  ink.set([80, 100, 124, 128], index(-3, 2))
  const lens = { x: 154.25, w: 49, h: 74, up: .65, size: .75, zoom: 1.12,
    scaleX: 1.5, scaleY: 1.625, track: 0x303040, page: 0x141922, dark: true }
  const frame = render(ink, { ...lens, left: 0, top: 0, width: 540, height: 154 })
  const crop = render(ink, { ...lens, left: 219, top: 52, width: 92, height: 54 })
  for (let row = 0; row < 54; row++) {
    const start = ((row + 52) * 540 + 219) * 4
    assert.deepEqual(crop.subarray(row * 368, (row + 1) * 368), frame.subarray(start, start + 368))
  }
})
