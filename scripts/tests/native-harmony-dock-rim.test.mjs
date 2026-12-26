import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'
import { effectScope, nextTick, ref, watch } from 'vue'

const source = file => readFileSync(new URL('../../packages/mobile-core/src/' + file, import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source('native-harmony-dock-rim.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
})
function load(api = {}, timers = {}) {
  const methods = {}
  Function('exports', 'require', 'setTimeout', 'clearTimeout', outputText)(methods,
    name => name === 'vue' ? { ref, watch, ...api } : api, timers.schedule, timers.cancel)
  return methods
}
const { paintHarmonyDockRim } = load()

function surface(width, height) {
  let result
  return {
    canvas: { width, height }, clearRect() {},
    getImageData(x, y, w, h) {
      assert.deepEqual([x, y, w, h], [0, 0, Math.floor(width), Math.floor(height)])
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }
    },
    putImageData(image, x, y) {
      assert.deepEqual([x, y], [0, 0])
      result = image
    },
    pixel(x, y) {
      const offset = (y * result.width + x) * 4
      return Array.from(result.data.subarray(offset, offset + 4))
    },
    get painted() { return !!result }
  }
}

test('the two inset shadows follow the light and dark CSS colors and leave the plate and stroke clear', () => {
  for (const dark of [false, true]) {
    const ctx = surface(320, 64)
    assert.equal(paintHarmonyDockRim(ctx, 320, 64, dark), true)
    for (const [x, y] of [[0, 32], [4, 4], [160, 0], [160, 63], [160, 32]]) {
      assert.deepEqual(ctx.pixel(x, y), [0, 0, 0, 0])
    }
    // At logical pixel centres the lower shadow samples the Gaussian
    // integral at +0.5, -0.5 and -1.5 sigma below the translated edge.
    assert.deepEqual([62, 61, 60].map(y => ctx.pixel(160, y)[3]), dark ? [59, 26, 6] : [18, 8, 2])
    const ink = dark ? [0, 0, 0] : [22, 23, 58]
    const alpha = ctx.pixel(160, 61)[3]
    assert.deepEqual(ctx.pixel(160, 61).slice(0, 3), ink.map(c => Math.round(c * alpha / 255)))
    assert.equal(ctx.pixel(160, 1)[3], dark ? 35 : 149)
    assert.ok(ctx.pixel(1, 32)[3] > 0)
    assert.deepEqual(ctx.pixel(1, 32), ctx.pixel(318, 32))
  }
})

test('ArkUI receives premultiplied light and shade along both spans and curved caps', () => {
  for (const dark of [false, true]) {
    const ctx = surface(342 * 3.5, 62 * 3.5)
    assert.equal(paintHarmonyDockRim(ctx, 342, 62, dark), true)
    for (let y = 0; y < ctx.canvas.height; y++) {
      for (let x = 0; x <= 110; x++) {
        const [r, g, b, a] = ctx.pixel(x, y)
        assert.ok(Math.max(r, g, b) <= a)
      }
    }
    const [r, g, b, a] = ctx.pixel(600, 211)
    const plate = dark ? 50 : 250
    const composed = [r, g, b].map(c => c + Math.round(plate * (255 - a) / 255))
    assert.ok(composed.every(c => c < plate))
    assert.ok(ctx.pixel(600, 5)[0] > 0)
  }
})

test('fractional backing sizes keep the two caps symmetric and reject unsafe or incomplete transfers', () => {
  const ctx = surface(341 * 3.5, 63 * 3.5)
  assert.equal(paintHarmonyDockRim(ctx, 341, 63, false), true)
  assert.ok(ctx.pixel(596, 214)[3] > 0)
  for (let y = 0; y < 220; y += 7)
    for (let x = 0; x < 115; x += 3) assert.deepEqual(ctx.pixel(x, y), ctx.pixel(1192 - x, y))
  ctx.getImageData = () => ({ width: 1193, height: 220, data: new Uint8Array(3) })
  ctx.putImageData = () => assert.fail('invalid image submitted')
  assert.equal(paintHarmonyDockRim(ctx, 341, 63, false), false)
  ctx.getImageData = () => assert.fail('invalid canvas read')
  for (const [width, height] of [[0, 0], [1193, 100], [341 * 10, 63 * 10]]) {
    ctx.canvas = { width, height }
    assert.equal(paintHarmonyDockRim(ctx, 341, 63, false), false)
  }
})

test('the passive Harmony layer sits below the selection and never samples foreground or gesture frames', () => {
  const nav = source('components/MobileBottomNav.vue')
  const plate = nav.indexOf('class="bottom-nav__plate"')
  const rim = nav.indexOf('class="bottom-nav__rim"')
  assert.ok(plate > 0 && rim > plate && rim < nav.indexOf('class="bottom-nav__indicator"'))
  assert.match(nav, /<!-- #ifdef APP-HARMONY -->\s*<canvas v-if="layered" :id="rimId" [^>]+:style="materialFrame" aria-hidden="true" \/>\s*<!-- #endif -->/)
  assert.match(nav, /\.bottom-nav__rim\s*\{[^}]*pointer-events: none/)
  assert.match(nav, /useHarmonyDockRim\(rimId, computed\(\(\) => layered.value && dockPageVisible.value\), dockDark, railWidth, railHeight\)/)
})

test('only paint the current mount and theme, cancel retries and stale canvas callbacks on hide or unmount', async () => {
  const pending = new Map(), bindings = []
  let mount
  const { useHarmonyDockRim } = load({
    getCurrentInstance: () => ({ proxy: {} }),
    onMounted(fn) { mount = fn },
    openTrackCanvas(id, owner, paint) { bindings.push(paint) }
  }, {
    schedule(fn, delay) { pending.set(delay, fn); return delay },
    cancel(delay) { pending.delete(delay) }
  })
  function bind() {
    const first = Math.min(...pending.keys())
    const fn = pending.get(first)
    pending.delete(first)
    fn()
    return bindings.shift()
  }
  const active = ref(true), dark = ref(false), ctx = surface(320, 64)
  const scope = effectScope()
  scope.run(() => useHarmonyDockRim('test', active, dark, ref(320), ref(64)))
  assert.equal(pending.size, 0)
  mount()
  await nextTick()
  const stale = bind()
  dark.value = true
  await nextTick()
  stale(ctx)
  assert.equal(ctx.painted, false)
  bind()(ctx)
  assert.equal(ctx.pixel(160, 62)[3], 59)
  assert.equal(pending.size, 0)
  dark.value = false
  await nextTick()
  const hidden = bind()
  active.value = false
  await nextTick()
  hidden(ctx)
  assert.equal(pending.size, 0)
  active.value = true
  await nextTick()
  bind()(surface(0, 0))
  const retry = bind()
  scope.stop()
  retry(ctx)
  assert.equal(ctx.pixel(160, 62)[3], 59)
  assert.equal(pending.size, 0)
})
