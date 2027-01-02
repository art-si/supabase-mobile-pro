import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'
import * as Vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import { glassScript } from './glass-platform.mjs'

const src = name => coreSource(name)
function evaluate(name, load = () => assert.fail('Unexpected import')) {
  const code = ts.transpileModule(src(name), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  }}).outputText
  const result = {}
  new Function('exports', 'require', code)(result, load)
  return result
}
const material = evaluate('glass-surface.ts')
test('a card repaints after a late row, width change or restore and detaches on unmount', () => {
  for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
    const source = glassScript(src('native-glass-surface.ts'), target)
    const script = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
    }}).outputText
    const load = Observer => {
      const api = {}
      Function('exports', 'require', 'UniResizeObserver', script)(api, () => ({}), Observer)
      return api.observeCardCanvas
    }
    const element = {}, initial = { width: 329, height: 183 }
    let notify, repaints = 0, disconnected = 0
    class Observer {
      constructor(cb) { notify = cb }
      observe(target) { assert.equal(target, element) }
      disconnect() { disconnected++ }
    }
    const repaint = () => repaints++
    assert.equal(load(undefined)(element, initial, repaint), undefined)
    assert.equal(load(class { constructor() { throw Error('unsupported') } })(element, initial, repaint), undefined)
    const unavailable = load(class extends Observer {
      observe() { throw Error('detached') }
      disconnect() { throw Error('already detached') }
    })
    assert.equal(unavailable(element, initial, repaint), undefined)
    notify([{ contentRect: { width: 329, height: 243 } }])
    assert.equal(repaints, 0)
    const stop = load(Observer)(element, initial, repaint)
    const resize = (width, height) => notify([{ contentRect: { width, height } }])
    notify([])
    resize(329, 183)
    resize(329.1, 183.1)
    assert.equal(repaints, 0)
    resize(329, 243)
    resize(329, 243)
    assert.equal(repaints, 1)
    resize(362, 243)
    resize(0, 0)
    assert.equal(repaints, 2)
    resize(362, 243)
    stop()
    resize(362, 183)
    assert.equal(repaints, 3)
    assert.equal(disconnected, 1)
  }
})

test('the actual rim observes a collapsed card before the 2D context is available', async () => {
  for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
    const code = file => ts.transpileModule(glassScript(file, target), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
    }}).outputText
    const surface = {}, scope = Vue.effectScope(), moving = Vue.ref(false)
    const props = Vue.reactive({ card: true }), paints = [], pending = [], timers = new Set()
    let notify, mount, unmount, height = 0, observers = 0, disconnects = 0
    const bounds = () => ({ width: 329, height })
    const canvas = { getBoundingClientRect: bounds }
    class Observer {
      constructor(cb) { notify = cb }
      observe(el) { assert.equal(el, canvas); observers++ }
      disconnect() { disconnects++ }
    }
    Function('exports', 'require', 'UniResizeObserver', code(src('native-glass-surface.ts')))(surface, () => ({}), Observer)
    const deps = {
      vue: { ...Vue, getCurrentInstance: () => ({uid:1}), onMounted(fn) { mount = fn },
        onBeforeUnmount(fn) { unmount = fn }, inject: key => key === 'moving' ? moving : null },
      '../native-glass-return': evaluate('native-glass-return.ts', () => ({
        getCurrentInstance: () => null, onPageShow() {}, onPageHide() {}
      })),
      '../native-motion': { tabPanelMoving: 'moving' },
      '../native-glass-surface': { ...surface, paintNativeSurface(_ctx,w,h) { paints.push([w,h]); return true } },
      '../native-glass-tracks': { openTrackCanvas(_id,_owner,ready) { if (height > 0) pending.push(ready) } }
    }
    const script = src('components/MobileGlassRim.vue').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
    const setup = Function('exports', 'require', 'defineProps', 'uni', 'setTimeout', 'clearTimeout', code(script + '\nexport { painted }'))
    const api = {}
    scope.run(() => setup(api, key => deps[key] || {}, () => props, { getElementById: () => canvas },
      fn => { timers.add(fn); return fn }, fn => timers.delete(fn)))
    const resize = h => { height = h; notify([{ contentRect: bounds() }]) }
    mount()
    for (const fn of timers) { timers.delete(fn); fn() }
    assert.equal(observers, 1)
    assert.equal(pending.length, 0)
    resize(183)
    pending.shift()({})
    assert.deepEqual(paints, [[329,183]])
    moving.value = true
    resize(243)
    assert.equal(pending.length, 0)
    assert.equal(api.painted.value, true)
    moving.value = false
    await Vue.nextTick()
    pending.shift()({})
    assert.deepEqual(paints, [[329,183],[329,243]])
    resize(303)
    unmount()
    scope.stop()
    pending.shift()({})
    resize(363)
    assert.equal(disconnects, 1)
    assert.equal(observers, 1)
    assert.equal(timers.size, 0)
    assert.equal(pending.length, 0)
    assert.equal(paints.length, 2)
  }
})
const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')

test('plain reading panels spread a single light over the trailing half and keep the text backing opaque', () => {
  const workspace = src('components/MobileWorkspace.vue')
  const source = workspace.slice(workspace.indexOf('const accent = styles[\'--mobile-workspace-accent\']'),
    workspace.indexOf('// Vapor can retain the light class'))
  function corner(platform, { enabled=true, dark=false, monochrome=false, accent='#0f6b5b' } = {}) {
    const script = preprocess(source, { APP:true, VUE3_VAPOR:true, ...platform }, { type:'js' })
    const run = Function('styles', 'controlGlass', 'display', 'dark', script + '\nreturn styles["--mobile-glass-corner"]')
    return run({ '--mobile-workspace-accent':accent }, { value:enabled }, { settings:{ style:monochrome?'单色':'彩色' } }, dark)
  }
  const android = { APP_ANDROID:true }, harmony = { APP_HARMONY:true }
  const stops = Array.from(corner(android).matchAll(/rgba\(([^)]+)\)/g), m=>m[1].split(',').map(Number))
  assert.equal(stops.length, 3)
  assert.deepEqual(stops[0], stops[1])
  const [red, green, blue, opacity] = stops[0]
  assert.deepEqual([red,green,blue], [255,255,255])
  assert.ok(opacity >= .95)
  // Source-over on a light page. The H5 reading card has a solid base,
  // then transmits a tenth of its two upper reflections.
  const redOver = ([r,,,a]) => r*a + 238*(1-a)
  const far = redOver(stops[2])
  assert.ok(far > 232 && far < 238)
  assert.equal(corner(harmony), 'linear-gradient(to top right,#0f6b5b00,#0f6b5b00,#0f6b5b14)')
  assert.equal(corner(harmony, {dark:true}), 'linear-gradient(to top right,#0f6b5b00,#0f6b5b00,#0f6b5b00,#0f6b5b12)')
  assert.equal(corner(harmony, {monochrome:true}), 'linear-gradient(to top right,#0f6b5b00,#0f6b5b00,#0f6b5b00,#0f6b5b06)')
  assert.equal(corner(android, {enabled:false}), 'none')
  assert.equal(corner(harmony, {accent:'invalid'}), 'none')
})

test('load errors share the reading surface only in standalone glass panels', () => {
  const source = src('components/MobileLoadError.vue')
  const setup = source.slice(source.indexOf('const panelStyle ='), source.indexOf('const copyStyle ='))
  const js = ts.transpileModule(setup, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const makeStyle = Function('props', 'glass', 'systemInsets', 'computed', js + '\nreturn panelStyle')
  const props = Vue.reactive({ inline: false })
  const glass = Vue.ref(true)
  const palette = Vue.ref({ '--mobile-workspace-surface': '#fefefe', '--mobile-workspace-accent': '#156052' })
  const style = makeStyle(props, glass, palette, Vue.computed)
  assert.equal(style.value.backgroundColor, '#fefefe')
  assert.equal(style.value.backgroundImage, 'none')
  palette.value['--mobile-workspace-surface'] = '#ffffff'
  palette.value['--mobile-glass-card-paper'] = '#fefefe'
  assert.equal(style.value.backgroundColor, '#fefefe')
  delete palette.value['--mobile-glass-card-paper']
  assert.equal(style.value.backgroundColor, '#ffffff')
  const edge = style.value.borderBottomColor
  assert.equal(edge, 'transparent')
  palette.value['--mobile-workspace-surface'] = '#212124'
  palette.value['--mobile-glass-track'] = '#34353b'
  assert.equal(style.value.backgroundColor, '#212124')
  assert.notEqual(style.value.borderBottomColor, edge)
  props.inline = true
  assert.equal(style.value, undefined)
  props.inline = false
  glass.value = false
  assert.equal(style.value, undefined)
  glass.value = true
  palette.value = {}
  assert.equal(style.value, undefined)
  assert.match(source, /<view v-if="panelStyle" class="mobile-load-error__material"[^>]*>\s*<MobileGlassRim panel card \/>/)
  assert.match(source, /<view v-if="systemInsets\['--mobile-glass-track'\] !== '#34353b'" class="mobile-load-error__shade"/)
  const css = source.slice(source.indexOf('<style'))
  assert.doesNotMatch(preprocess(css, { H5:true }, { type:'css' }), /mobile-load-error__shade/)
  const native = preprocess(css, { APP:true, VUE3_VAPOR:true }, { type:'css' })
  assert.match(native, /\.mobile-load-error__material\s*\{[^}]*pointer-events:\s*none[^}]*overflow:\s*hidden/)
  assert.match(native, /\.mobile-load-error__shade\s*\{[^}]*position:\s*absolute[^}]*bottom:\s*0;[^}]*height:\s*3px/)
  const edgeRule = native.match(/\.mobile-load-error__shade\s*\{[^}]*\}/)[0]
  const stops = [...edgeRule.matchAll(/rgba\(22,23,58,([.\d]+)\)/g)].map(m => Number(m[1]))
  assert.equal(stops.length, 4)
  assert.equal(stops[0], 0)
  assert.ok(stops[1] > 0 && stops[1] < stops[2] && stops[2] < stops[3])
  assert.ok(stops[3] <= 0x1a / 255, 'The inner shade stays within the H5 #16173a1a tint')
})
const { paintNativeSurface, lightFrostedPaper, lightFrostedTint } = evaluate('native-glass-surface.ts', name => {
  if (name === './glass-surface') return material
  if (name === './glass-press-gradient') return { pressGradient: () => assert.fail('A static card must not start press lighting') }
  assert.fail('Unexpected import: ' + name)
})

function draw(width, dark, cardLight) {
  const layers = [], stack = []
  let frame = { sx: 1, sy: 1, x: 0, y: 0, alpha: 1, style: null }
  const context = {
    canvas: { width, height: 220 },
    clearRect() {},
    save() { stack.push({ ...frame }) },
    restore() { frame = stack.pop() },
    translate(x, y) { frame.x += x * frame.sx; frame.y += y * frame.sy },
    scale(x, y) { frame.sx *= x; frame.sy *= y },
    createRadialGradient(x, y, _r1, _x2, _y2, r) {
      const stops = []
      return { x: frame.x + x * frame.sx, y: frame.y + y * frame.sy,
        rx: r * frame.sx, ry: r * frame.sy, stops,
        addColorStop(offset, color) { stops.push([offset, color]) } }
    },
    set fillStyle(style) { frame.style = style },
    set globalAlpha(alpha) { frame.alpha = alpha },
    fillRect() { layers.push({ ...frame.style, alpha: frame.alpha }) }
  }
  const success = paintNativeSurface(context, width, 220, { card: true, cardLight }, dark, dark ? '#79CEB8' : '#0F6B5B')
  assert.equal(success, true)
  assert.equal(stack.length, 0)
  return layers
}

test('the Android card hands the exact painted gradients to one view and never opens a canvas', async () => {
  const source = src('components/MobileGlassRim.vue')
  const script = source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const code = ts.transpileModule(glassScript(script + '\nexport { cardLayer, painted }', 'APP_ANDROID'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const setup = Function('exports', 'require', 'defineProps', 'uni', 'setTimeout', 'clearTimeout', code)
  const scope = Vue.effectScope(), calls = [], canvas = [], timers = new Set()
  const props = Vue.reactive({ card: true })
  const palette = Vue.ref({ '--mobile-workspace-accent':'#0F6B5B' })
  let mount, unmount, resize, width = 361, result = 0, detached = 0
  const layer = { getBoundingClientRect: () => ({ width, height: 220 }) }
  const deps = {
    vue: { ...Vue, getCurrentInstance: () => ({ uid: 7 }), onMounted(fn) { mount = fn },
      onBeforeUnmount(fn) { unmount = fn }, inject: key => key === 'palette' ? palette : null },
    '../system-insets': { systemInsetsKey: 'palette' },
    '../native-glass-return': { useNativeGlassReturn() {} },
    '../native-glass-tracks': { openTrackCanvas(id) { canvas.push(id) } },
    '../glass-surface': material,
    '../native-glass-surface': { lightFrostedTint, observeCardCanvas(view, _initial, redraw) {
      assert.equal(view, layer)
      resize = redraw
      return () => detached++
    } },
    '../glass-bridge': { updateGlassCard(...args) { calls.push(args); return result } }
  }
  const api = {}
  scope.run(() => setup(api, key => deps[key] || {}, () => props, { getElementById: () => layer },
    fn => { timers.add(fn); return fn }, fn => timers.delete(fn)))
  const verify = dark => {
    const [face, edge] = draw(width, dark, props.cardLight)
    const [id, rgb, x, y, r, squash, stop, alpha, cx, cy, radius, solid, opacity] = calls.at(-1)
    assert.equal(id, 'glass-rim-7-card')
    assert.equal(rgb, dark ? 0x79CEB8 : 0x0F6B5B)
    for (const [actual, expected] of [[x, face.x], [y, face.y], [r, face.rx], [squash * r, face.ry],
      [stop, face.stops.at(-2)[0]], [alpha, face.alpha], [cx, edge?.x ?? 0], [cy, edge?.y ?? 0],
      [radius, edge?.rx ?? 0], [solid, edge?.stops.at(-2)[0] ?? 0], [opacity, edge?.alpha ?? 0]]) {
      assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' vs ' + expected)
    }
    assert.equal(api.painted.value, true)
    assert.equal(timers.size, 0)
    assert.deepEqual(canvas, [])
  }
  mount()
  assert.equal(api.painted.value, false)
  assert.equal(timers.size, 1)
  result = 1
  for (const fn of [...timers]) { timers.delete(fn); fn() }
  verify(false)
  width = 288
  resize()
  verify(false)
  props.frost = true
  await Vue.nextTick()
  const face = calls.at(-1)
  assert.equal(face[1], lightFrostedTint('#0F6B5B'))
  assert.notEqual(face[1], 0x0F6B5B)
  assert.equal(face[7], .52)
  assert.equal(face[12], .32)
  assert.deepEqual(canvas, [])
  palette.value = { '--mobile-workspace-accent': '#5145bf' }
  await Vue.nextTick()
  const tint = calls.at(-1)[1]
  assert.equal(tint, lightFrostedTint('#5145bf'))
  assert.equal(tint & 255, 255)
  assert.equal(lightFrostedPaper('#5145bf'), 'rgb(' + [tint >> 16, (tint >> 8) & 255, tint & 255].join(',') + ')')
  palette.value = { '--mobile-workspace-accent':'#79CEB8', '--mobile-glass-track':'#34353b' }
  await Vue.nextTick()
  verify(true)
  props.cardLight = 'focused-corner'
  await Vue.nextTick()
  verify(true)
  result = -1
  resize()
  await Vue.nextTick()
  assert.equal(detached, 1)
  assert.equal(api.cardLayer.value, '')
  assert.deepEqual(canvas, ['glass-rim-7'])
  unmount()
  scope.stop()
  assert.equal(detached, 2)
  assert.equal(timers.size, 0)
})

// Analytic alpha at representative blank strips, using the gradients recorded
// from the real painter. This is not a native raster or screenshot comparison.
function coverage(layer, x, y) {
  const distance = Math.hypot((x - layer.x) / layer.rx, (y - layer.y) / layer.ry)
  if (distance >= 1) return 0
  const lastSolid = layer.stops.at(-2)[0]
  return layer.alpha * (distance <= lastSolid ? 1 : (1 - distance) / (1 - lastSolid))
}
test('native card light keeps both layers within the web reading surface opacity', () => {
  for (const dark of [false, true]) {
    const layers = draw(361, dark)
    assert.equal(layers.length, 2)
    assert.equal(layers[0].rx, 180)
    assert.ok(Math.abs(layers[1].rx - 131.4) < 1e-9)
    assert.equal(layers[0].alpha, .10 * (dark ? .26 : .52))
    assert.equal(layers[1].alpha, .10 * (dark ? .13 : .32))
  }
})

test('focused light anchors in the far corner at 288–361px without tinting the text half', () => {
  for (const width of [288, 361]) for (const dark of [false, true]) {
    const layers = draw(width, dark, 'focused-corner')
    assert.equal(layers.length, 1)
    const [light] = layers
    assert.ok(Math.abs(light.x / width - .91) < 1e-9)
    assert.ok(light.ry < light.rx)
    assert.equal(light.alpha, .10 * (dark ? .19 : .82))
    assert.deepEqual(light.stops.at(-1), [1, dark ? 'rgba(121,206,184,0.000)' : 'rgba(15,107,91,0.000)'])
    for (const strip of [.035, .06, .085]) {
      const y = width * strip
      const right = coverage(light, width * .9, y)
      assert.equal(coverage(light, width * .5, y), 0)
      assert.equal(coverage(light, width * .9, 219), 0, 'No hard stop at the native canvas bottom edge')
      assert.ok(right >= light.alpha * .9)
      const onset = Array.from({ length: 96 }, (_, i) => i / 100)
        .find(offset => coverage(light, offset * width, y) >= right / 4)
      assert.ok(onset >= (dark ? .67 : .65) && onset <= (dark ? .79 : .76), String(onset))
    }
  }
})

test('the opt-in forwards only while glass is enabled and other card owners keep defaults', async () => {
  const template = src('components/MobileGlassCardLight.vue').match(/<template>([\s\S]*?)<\/template>/)?.[1]
  assert.ok(template)
  const render = Vue.compile(template)
  const Rim = { props: ['cardLight'], render() { return Vue.h('i', { 'data-card-light': this.cardLight || 'default' }) } }
  const Panel = { props: { reading: Boolean, paper: Boolean, glass: Boolean }, components: { MobileGlassRim: Rim },
    render: Vue.compile(src('components/MobileGlassPanelLight.vue').match(/<template>([\s\S]*?)<\/template>/)[1]) }
  const Card = { props: ['glass', 'concentration'], components: { MobileGlassRim: Rim,
    MobileGlassPanelLight: { props: { reading: Boolean }, render() {
      return Vue.h(Panel, { reading: this.reading, paper: true, glass: true })
    } } }, render }
  const markup = (glass, concentration) => renderToString(Vue.createSSRApp(Card, { glass, concentration }))
  assert.doesNotMatch(await markup(false, 'focused-corner'), /data-card-light/)
  assert.match(await markup(true, 'focused-corner'), /data-card-light="focused-corner"/)
  const reading = await markup(true)
  assert.match(reading, /class="panel-light"/)
  assert.match(reading, /opacity:0.55/)
  assert.equal(reading.match(/data-card-light="default"/g)?.length, 1)
  const menu = await renderToString(Vue.createSSRApp(Panel, { paper:true, glass:true }))
  assert.match(menu, /opacity:0.55/)
  assert.equal(menu.match(/data-card-light="default"/g)?.length, 1)
  const dark = await renderToString(Vue.createSSRApp(Panel, { paper:false, reading:true, glass:true }))
  assert.match(dark, /data-card-light="default"/)
  assert.doesNotMatch(dark, /class="panel-light"/)
  const app = name => readFileSync(new URL('../../modules/supabase-mobile-fishing/src/' + name, import.meta.url), 'utf8')
  assert.match(app('pages/mine/Profile.vue'), /<MobileGlassCardLight concentration="focused-corner" \/>/)
  assert.match(app('pages/mine/Profile.vue'), /#ifdef APP-ANDROID \|\| APP-HARMONY \*\/[\s\S]*\.profile-fields\s*\{[^}]*background-image:\s*none;/)
  for (const name of ['spots/SpotCard', 'posts/PostCard']) {
    const card = app('components/' + name + '/index.vue')
    assert.match(card, /<MobileGlassCardLight \/>/)
    assert.doesNotMatch(card, /focused-corner/)
  }
})
