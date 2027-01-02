import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { coreSource } from '../mobile-core-source.mjs'
import ts from 'typescript'
import { glassScript } from './glass-platform.mjs'

const read = name => coreSource(name + '.ts')
function load(name, platform = 'APP_HARMONY') {
  const script = glassScript(read(name), platform)
  const { outputText } = ts.transpileModule(script, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const api = {}
  Function('exports', 'require', outputText)(api, dependency => load(dependency, platform))
  return api
}

const harmony = load('native-glass-tracks')
const android = load('native-glass-tracks', 'APP_ANDROID')
const { trackTokens } = harmony
const auth = { '--mobile-auth-workspace-material': '1' }
const accent = '#5145bf'
const density = 3.5
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b)

function draw(progress, press, palette = auth, square = false, renderer = harmony, workbench = false) {
  const rings = [], stack = [], shades = []
  const ctx = {
    canvas: { width: 139, height: 200 }, globalAlpha: 1,
    clearRect() {}, beginPath() {}, closePath() {}, clip() {}, moveTo() {}, lineTo() {},
    save() { stack.push(this.globalAlpha) },
    restore() { this.globalAlpha = stack.pop() },
    arc(x, y, radius) { this.radius = radius },
    stroke() {
      if (this.strokeStyle === accent || this.strokeStyle === trackTokens(false).well) {
        rings.push({ color: this.strokeStyle, alpha: this.globalAlpha, outer: this.radius + this.lineWidth / 2 })
      }
    },
    createLinearGradient() { return { addColorStop() {} } },
    createRadialGradient(x, y, r, cx, cy, outer) {
      const stops = new Map()
      return { outer, stops, addColorStop(t, color) { stops.set(t, color) } }
    },
    fill() { if (this.fillStyle.stops) shades.push(this.fillStyle) }
  }
  assert.ok(renderer.paintCheck(ctx, .22, progress, press, square, accent, palette, renderer.trackLight(), workbench))
  assert.equal(stack.length, 0)
  return { rings, shades: shades.map(({ outer, stops }) => ({ outer, stops })) }
}

test('the light Harmony login well and selected pigment reach the same moving rim', () => {
  for (const press of [0, .5, 1]) for (const progress of [0, .5, 1]) {
    const { rings, shades } = draw(progress, press)
    assert.equal(rings.length, progress === .5 ? 2 : 1)
    if (progress < 1) assert.equal(rings[0].color, trackTokens(false).well)
    if (progress > 0) {
      assert.equal(rings.at(-1).color, accent)
      assert.equal(rings.at(-1).alpha, progress)
    }
    assert.equal(shades.length, 1)
    for (const { outer } of [...rings, ...shades]) near(2 * outer / density, 26.4 + 4.752 * press)
    const { stops } = shades[0]
    if (progress === 0) assert.equal(stops.get(0), 'rgba(0,0,0,0.065)')
    if (progress === 1) assert.equal(stops.get(0), 'rgba(0,0,0,0.000)')
    assert.notEqual(stops.get(.8), stops.get(0))
  }
})

test('a custom login and the workspace share the same glass well even without page-level auth tokens', () => {
  for (const renderer of [android, harmony]) for (const progress of [0, .5, 1]) for (const press of [0, .5, 1]) {
    const reference = draw(progress, press, auth, false, renderer)
    const actual = draw(progress, press, {}, false, renderer, true)
    assert.deepEqual(actual, reference)
    assert.equal(actual.shades.length, 1)
    near(2 * actual.shades[0].outer / (renderer === android ? 1 : density), 26.4 + 4.752 * press)
    assert.equal(draw(progress, press, { '--mobile-glass-track':'#34353b' }, false, renderer, true).shades.length, 0)
  }
})

test('no login shading leaks to dark mode, squares, other pages or non-native renderers', () => {
  for (const progress of [0, 1]) {
    for (const { rings, shades } of [draw(progress, 0, {}), draw(progress, 0, { ...auth, '--mobile-glass-track': '#34353b' }), draw(progress, 0, auth, true)]) {
      assert.equal(shades.length, 0)
      assert.ok(rings.every(ring => ring.color === accent))
    }
  }
  const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
  const source = read('native-glass-tracks')
  assert.doesNotMatch(glassScript(source, 'H5'), /--mobile-auth-workspace-material/)
  assert.doesNotMatch(preprocess(source, { MP_WEIXIN:true, APP_HARMONY:false, APP_ANDROID:false },
    { type:'js' }), /--mobile-auth-workspace-material/)
})

test('Android uses the web checkbox well over the glass surface for both appearance modes', () => {
  assert.equal(android.checkWells.light, 0xd2d3d6)
  assert.equal(android.checkWells.dark, 0x25262a)
  const source = coreSource('components/MobileCheckbox.vue')
  assert.match(source, /brand,ink,dark \? checkWells\.dark : checkWells\.light/)
  const hover = Function('indicatorOnly', 'disabled', 'painted',
    'return ' + source.match(/:hover-class="([^"]+)"/)[1])
  for (const painted of [true, false]) {
    assert.equal(hover(false, false, painted), painted ? 'none' : 'mobile-action--pressed')
    assert.equal(hover(false, true, painted), 'none')
    assert.equal(hover(true, false, painted), 'none')
  }
})

test('a held workbench lens fades inside its drawing surface without clipping its moving rim to the row', () => {
  const source = coreSource('components/MobileCheckbox.vue')
  const opacity = Function('props', 'painted', 'held', 'return ' +
    source.match(/const pressOpacity = computed\(\(\) => ([^\n]+)\)/)[1])
  const down = { value:true }, up = { value:false }
  assert.equal(opacity({ workbench:true }, down, down), .78)
  assert.equal(opacity({ workbench:true }, down, up), 1)
  assert.equal(opacity({ workbench:true }, up, down), 1)
  assert.equal(opacity({ workbench:true, disabled:true }, down, down), 1)
  assert.equal(opacity({ workbench:false }, down, down), 1)
  assert.match(source, /opacity:painted\.value \? pressOpacity\.value : 0/)
  assert.match(source, /mobile-checkbox__label" :style="\{ opacity:pressOpacity \}"/)
})

test('Android gives the checkbox lens its own native view before the first layout', () => {
  const source = coreSource('components/MobileCheckbox.vue')
  const script = glassScript(source.split('</script>')[0], 'APP_ANDROID')
  assert.match(script.split('function mountCanvas')[0], /nativeLens\.value = true/)
  assert.match(source, /<view v-if="active && nativeLens" :id="lensId" :flatten="false"/)
  assert.match(source, /<canvas v-if="active && !nativeLens" :id="canvasId"/)
  assert.match(script, /updateGlassCheck\(lensId,/)
  assert.match(script, /light\.touch\(nativeLens\.value \? lensId : canvasId,/)
})

test('a measured Vapor view accepts a glass foreground even before Android reports isLaidOut', () => {
  const folder = new URL('../../packages/mobile-core/uni_modules/mobile-pro-glass/utssdk/app-android/', import.meta.url)
  const java = name => readFileSync(new URL(name + '.java', folder), 'utf8')
  for (const component of ['GlassCheckSurface', 'GlassInputSurface']) {
    const source = java(component)
    assert.match(source, /GlassEffect\.foregroundStatus\(host\);\s*if \(status != 1\) return status;\s*return Lens\.update/)
    assert.doesNotMatch(source, /host\.isLaidOut\(/)
  }
  const method = java('GlassEffect').match(/static int foregroundStatus\(View host\) \{([^}]+)\}/)[1]
  const status = Function('host', 'Build', 'TextureView', method)
  class TextureView {}
  const api = { VERSION: { SDK_INT: 36 } }
  const host = {
    isAttachedToWindow: () => true, isLaidOut: () => false, isHardwareAccelerated: () => true,
    getWidth: () => 87, getHeight: () => 125
  }
  assert.equal(status(host, api, TextureView), 1)
  for (const key of ['getWidth', 'getHeight', 'isAttachedToWindow']) {
    assert.equal(status({ ...host, [key]: () => 0 }, api, TextureView), 0)
  }
  assert.equal(status(new TextureView(), api, TextureView), -1)
  assert.equal(status({ ...host, isHardwareAccelerated: () => false }, api, TextureView), -1)
  assert.equal(status(host, { VERSION: { SDK_INT: 32 } }, TextureView), -1)
})

test('a dynamically mounted Android checkbox keeps its indicator until the glass view is ready', () => {
  const source = coreSource('components/MobileCheckbox.vue')
  const script = glassScript(source.slice(source.indexOf('function draw()'), source.indexOf('function resetCanvas()')), 'APP_ANDROID')
  const { outputText } = ts.transpileModule(script, { compilerOptions: { target:ts.ScriptTarget.ES2022 } })
  function mount(paused = false) {
    const painted = { value:false }
    const nativeLens = { value:true }
    let status = 0, scheduled = 0, fallback = 0
    const scope = {
      nativeLens, painted, paused, active:{ value:true }, canvas:undefined, props:{ modelValue:false },
      fill:{}, pressure:{}, held:{ value:false }, reduced:false,
      stepCheck:() => false, light:{ step:() => false },
      paintAndroidCheck:() => status,
      frames:{ schedule:() => scheduled++ },
      openCanvas:() => { nativeLens.value = false; fallback++ }
    }
    const drawFrame = Function(...Object.keys(scope), 'let last = 0, attempts = 0;\n' + outputText + '\nreturn draw')(...Object.values(scope))
    return code => {
      status = code
      scheduled = 0
      drawFrame()
      return [painted.value, scheduled, fallback]
    }
  }
  assert.deepEqual(mount(true)(0), [false, 0, 0])
  const drawFrame = mount()
  for (let frame = 0; frame < 5; frame++) assert.deepEqual(drawFrame(0), [false, 1, 0])
  assert.deepEqual(drawFrame(1), [true, 0, 0])
  assert.deepEqual(drawFrame(0), [false, 1, 0])
  assert.deepEqual(drawFrame(1), [true, 0, 0])
  for (const pending of [0, -1]) {
    const unavailable = mount()
    let result
    for (let frame = 0; frame < 24; frame++) result = unavailable(pending)
    assert.deepEqual(result, [false, 0, 1])
  }
})
