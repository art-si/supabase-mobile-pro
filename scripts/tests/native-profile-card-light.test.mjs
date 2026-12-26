import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'
import * as Vue from 'vue'
import { renderToString } from 'vue/server-renderer'

const src = name => readFileSync(new URL('../../packages/mobile-core/src/' + name, import.meta.url), 'utf8')
function evaluate(name, load = () => assert.fail('Unexpected import')) {
  const code = ts.transpileModule(src(name), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  }}).outputText
  const result = {}
  new Function('exports', 'require', code)(result, load)
  return result
}
const material = evaluate('glass-surface.ts')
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
const { paintNativeSurface } = evaluate('native-glass-surface.ts', name => {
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
  const Card = { props: ['glass', 'concentration'], components: { MobileGlassRim: Rim }, render }
  const markup = (glass, concentration) => renderToString(Vue.createSSRApp(Card, { glass, concentration }))
  assert.doesNotMatch(await markup(false, 'focused-corner'), /data-card-light/)
  assert.match(await markup(true, 'focused-corner'), /data-card-light="focused-corner"/)
  assert.match(await markup(true), /data-card-light="default"/)
  const app = name => readFileSync(new URL('../../modules/supabase-mobile-fishing/src/' + name, import.meta.url), 'utf8')
  assert.match(app('pages/mine/profile.vue'), /<MobileGlassCardLight concentration="focused-corner" \/>/)
  assert.match(app('pages/mine/profile.vue'), /#ifdef APP-HARMONY \*\/[\s\S]*\.profile-fields\s*\{[^}]*background-image:\s*none;/)
  for (const name of ['SpotCard.vue', 'PostCard.vue']) {
    assert.match(app('components/' + name), /<MobileGlassCardLight \/>/)
    assert.doesNotMatch(app('components/' + name), /focused-corner/)
  }
})
