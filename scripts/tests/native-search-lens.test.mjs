import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, reactive, ref, watch } from 'vue'

function load(name) {
  const source = readFileSync(new URL('../../packages/mobile-core/src/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  } })
  const api = {}
  Function('exports', 'require', outputText)(api, load)
  return api
}
const { insetSearchLens, searchShadowRoom, searchPaintTarget } = load('native-glass-surface')
const { paintTrackLens } = load('glass-track-raster')
const { glassTokens } = load('vendor/liquid-glass/controls/glass/tokens')

test('Harmony centres the editor and its hint lower inside the original search target as text scales', () => {
  const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
  const component = readFileSync(new URL('../../packages/mobile-core/src/components/MobileSearch.vue', import.meta.url), 'utf8')
  const source = component.slice(component.indexOf('const nativeLayout ='), component.indexOf('// Live search has no redundant'))
  const props = reactive({ liquid:true, floatingSuggestions:false, layered:false })
  const systemInsets = ref({ '--mobile-type-input':'16px', '--mobile-window-height':'800px' })
  function layout(platform) {
    const code = preprocess(source, platform, { type:'js' })
    return Function('computed', 'props', 'systemInsets', 'controlGlass', code + '\nreturn nativeLayout')(
      computed, props, systemInsets, ref(true))
  }
  const harmony = layout({ APP:true, VUE3_VAPOR:true, APP_HARMONY:true })
  const android = layout({ APP:true, VUE3_VAPOR:true, APP_ANDROID:true })
  assert.equal(layout({ H5:true }).value, undefined)
  assert.equal(layout({ MP_WEIXIN:true }).value, undefined)
  for (const [font, height] of [[16,48], [24,63], [32,84]]) {
    systemInsets.value['--mobile-type-input'] = font + 'px'
    const { input, control, surface, suggestions } = harmony.value
    assert.deepEqual(control, { minHeight:height + 'px' })
    assert.deepEqual(surface, control)
    assert.equal(input.height, control.minHeight)
    assert.equal(input.minHeight, control.minHeight)
    assert.equal(input.fontSize, font + 'px')
    const top = parseFloat(input.paddingTop), bottom = parseFloat(input.paddingBottom)
    assert.equal((top - bottom) / 2, font / 10)
    assert.ok(height - top - bottom >= Math.max(24, font))
    assert.equal(suggestions.maxHeight, '304px')
    assert.deepEqual(android.value.input, { ...control, height:control.minHeight })
  }
  systemInsets.value['--mobile-type-input'] = '16px'
  props.floatingSuggestions = true
  props.harmonySurfaceColor = '#ffffff'
  assert.equal(harmony.value.input.height, '44px')
  assert.equal(harmony.value.surface.backgroundColor, '#F7F8FC')
})

test('an inset lens applies only to a plain search, leaves the rim on failed writes and ignores stale callbacks', async () => {
  const component = readFileSync(new URL('../../packages/mobile-core/src/components/MobileSearch.vue', import.meta.url), 'utf8')
  const script = component.slice(component.indexOf('const lensOwner ='), component.indexOf('const joinedSearchFrame ='))
  const code = ts.transpileModule(script, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const props = reactive({ live:true, liquid:true, suggestions:[] })
  const callbacks = [], timers = new Set()
  const scope = effectScope()
  const dependencies = {
    props, computed, ref, watch, nextTick, getCurrentInstance: () => ({ uid:1 }),
    nativeLayout: ref({ control:{ minHeight:'48px' } }), controlGlass:ref(true),
    systemInsets:ref({ '--mobile-workspace-canvas':'#f2f3f7', '--mobile-workspace-ink':'#202020' }),
    setTimeout: callback => timers.add(callback) && callback, clearTimeout: key => timers.delete(key),
    insetSearchLens, searchShadowRoom, searchPaintTarget, paintTrackLens,
    trackTokens: dark => glassTokens[dark ? 'dark' : 'light'],
    asciiBase64: value => Buffer.from(value).toString('base64'),
    openTrackCanvas: (id, owner, ready) => callbacks.push(ready)
  }
  const setup = Function(...Object.keys(dependencies), code + '\nreturn { insetSearch, insetPainted, magnifier }')
  const state = scope.run(() => setup(...Object.values(dependencies)))
  async function flush() { await nextTick(); await nextTick() }
  assert.equal(state.insetSearch.value, undefined)
  props.suggestions = undefined
  await flush()
  assert.equal(state.insetSearch.value.control, 48)
  assert.match(state.magnifier.value, /^data:image\/svg\+xml;base64,/)
  props.layered = true
  await flush()
  callbacks.shift()({ get canvas() { assert.fail('closed lens should not request a canvas') } })
  assert.equal(timers.size, 0)
  props.layered = false
  await flush()
  const ctx = {
    canvas:{ width:320, height:67 }, clearRect() {}, putImageData() {},
    getImageData(x, y, w, h) { return { data:new Uint8ClampedArray(w * h * 4) } }
  }
  callbacks.shift()(ctx)
  assert.equal(state.insetPainted.value, false)
  const [retry] = timers
  retry()
  ctx.fillRect = () => {}
  callbacks.shift()(ctx)
  assert.equal(state.insetPainted.value, true)
  props.harmonySurfaceColor = '#ffffff'
  await flush()
  assert.equal(state.insetPainted.value, false)
  assert.equal(state.magnifier.value, '')
  scope.stop()
  assert.equal(timers.size, 0)
})

test('the inset search leaves a logical pixel for the border and keeps its shadow outside the input', () => {
  for (const [width, control, ratio] of [[288, 48, 1], [335, 48, 2.625], [408, 63, 3.5], [728, 84, 2]]) {
    const height = control + searchShadowRoom(control)
    const { lens, scale } = insetSearchLens(width * ratio, height * ratio, control, '#27282a')
    const logical = value => value * scale / ratio
    assert.ok(Math.abs(logical(lens.x - lens.hx) - 1) < 1e-8)
    assert.ok(Math.abs(logical(lens.y - lens.hy) - 1) < 1e-8)
    assert.ok(Math.abs(logical(lens.x + lens.hx) - (width - 1)) < 1e-8)
    assert.ok(Math.abs(logical(lens.y + lens.hy) - (control - 1)) < 1e-8)
    assert.ok(logical(lens.shadowOffset * 1.6 + lens.shadowSoftness * 1.5) <= height - control)
    assert.equal(lens.frostCenter, '#27282a')
    assert.equal(lens.frostEdge, lens.frostCenter)
  }
})

test('plain search uses the H5 inset field material on an empty local canvas', () => {
  const control = 48, width = 378, height = control + searchShadowRoom(control)
  const { lens, scale } = insetSearchLens(width, height, control, '#ffffff')
  let image
  const ctx = {
    canvas: { width, height },
    clearRect() {},
    getImageData(x, y, w, h) {
      assert.deepEqual([x, y, w, h], [0, 0, width, height])
      return { data: new Uint8ClampedArray(w * h * 4) }
    },
    putImageData(frame) { image = frame.data }
  }
  paintTrackLens(ctx, lens, scale, glassTokens.light, '#f2f3f7',
    { x: 0, y: 0, span: 36, strength: 0, aim: -Math.PI / 2, mix: 0 }, true)
  function pixel(y) {
    const start = (width * y + 210) * 4
    return Array.from(image.subarray(start, start + 4))
  }
  assert.deepEqual(pixel(2), [239, 239, 242, 255])
  assert.deepEqual(pixel(8), [243, 243, 246, 255])
  assert.deepEqual(pixel(24), [246, 246, 249, 255])
  assert.deepEqual(pixel(44), [255, 255, 255, 255])
  assert.ok(pixel(51)[3] > pixel(48)[3])
  assert.equal(pixel(height - 1)[3], 0)
})

for (const [platform, w, h, expectedWidth] of [['Android', 992, 176, 378], ['Harmony', 1169, 234, 334]]) {
test(platform + ' paints the same transparent lens without any native ImageData access', () => {
  const control = 48
  const image = new Uint8ClampedArray(4 * w * h)
  let fills = 0
  const canvas = {
    canvas: { width:w, height:h },
    clearRect() { image.fill(0) },
    getImageData() { assert.fail('native pixels must stay private') },
    putImageData() { assert.fail('native writes unavailable') },
    fillRect(x, y, width, height) {
      fills++
      const rgba = this.fillStyle.slice(5, -1).split(',').map(Number)
      rgba[3] = Math.round(rgba[3] * 255)
      for (let j = y; j < y + height; j++) for (let i = x; i < x + width; i++) {
        const offset = 4 * (j * w + i)
        assert.equal(image[offset + 3], 0)
        image.set(rgba, offset)
      }
    }
  }
  const target = searchPaintTarget(canvas, control)
  const { width, height } = target.canvas
  assert.deepEqual([width,height], [expectedWidth,67])
  const { lens, scale } = insetSearchLens(width, height, control, '#ffffff')
  const paint = ctx => paintTrackLens(ctx, lens, scale, glassTokens.light, '#f2f3f7',
    { x:0, y:0, span:36, strength:0, aim:-Math.PI/2, mix:0 }, true)
  let reference
  paint({ ...target, putImageData(frame) { reference = frame.data } })
  paint(target)
  assert.ok(fills < width * height / 8)
  const actual = new Uint32Array(image.buffer), expected = new Uint32Array(reference.buffer)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = Math.floor((x + .5) * w / width), j = Math.floor((y + .5) * h / height)
    assert.equal(actual[j * w + i], expected[y * width + x])
  }
})
}
