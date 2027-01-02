import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'
import { compile, computed, effectScope, nextTick, reactive, ref, watch } from 'vue'
import { parse } from '@vue/compiler-sfc'

function load(name) {
  const source = coreSource(name + '.ts')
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
const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const component = coreSource('components/MobileSearch.vue')
const { descriptor } = parse(component)
const androidFlags = { H5:false, APP:true, VUE3_VAPOR:true, APP_ANDROID:true }

test('a native search trigger renders the prompt without creating an editable field', () => {
  for (const flags of [androidFlags, { APP:true, VUE3_VAPOR:true, APP_HARMONY:true }]) {
    const template = preprocess(descriptor.template.content, flags, { type:'html' })
    const editor = template.match(/<text v-if="nativeTrigger"[\s\S]*?<\/template>/)?.[0]
    assert.ok(editor)
    const render = compile(editor, { isCustomElement: tag => tag === 'view' || tag === 'text' })
    const prompt = render({ nativeTrigger:true, placeholder:'搜索城市或水域',
      nativeLayout:{ completion:{ fontSize:'16px' } } }, [])
    assert.equal(prompt.type, 'text')
    assert.equal(prompt.children, '搜索城市或水域')
    assert.equal(prompt.props.style.fontSize, '16px')
    assert.match(prompt.props.class, /mobile-search__placeholder/)
  }
  for (const flags of [{ H5:true }, { MP_WEIXIN:true }]) {
    assert.doesNotMatch(preprocess(descriptor.template.content, flags, { type:'html' }), /nativeTrigger/)
  }
})

test('Vapor menu search uses the H5 text and placeholder weights without resizing the editor', () => {
  const source = component.slice(component.indexOf('const nativeLayout ='), component.indexOf('// Live search has no redundant'))
  for (const flags of [androidFlags, { APP:true, VUE3_VAPOR:true, APP_HARMONY:true }]) {
    const props = reactive({ menuList:'items', modelValue:'' })
    const palette = ref({})
    const code = preprocess(source, flags, { type:'js' })
    const layout = Function('computed', 'props', 'systemInsets', 'controlGlass', '__MOBILE_TMS_SC__',
      code + '\nreturn nativeLayout')(computed, props, palette, ref(false), [400, 500])
    for (const [query, weight] of [['', '400'], ['北京', '500'], ['12', '500'], ['', '400']]) {
      props.modelValue = query
      assert.equal(layout.value.input.fontFamily, 'TmsSC' + weight)
      assert.equal(layout.value.input.fontWeight, weight)
      assert.equal(layout.value.input.height, '40px')
    }
    props.menuList = ''
    props.modelValue = '普通搜索'
    for (const family of ['serif','monospace']) {
      palette.value={'--mobile-display-family':family}
      assert.equal(layout.value.input.fontFamily,family)
      assert.equal(layout.value.completion.fontFamily,family)
    }
    palette.value={}
    assert.equal(layout.value.input.fontFamily, 'TmsSC400')
    assert.equal(layout.value.input.fontWeight, undefined)
  }
})

test('Harmony centres the editor and its hint lower inside the original search target as text scales', () => {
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
    assert.deepEqual(android.value.input, {
      ...control, height:control.minHeight, fontSize:font + 'px', color:'#172033'
    })
    systemInsets.value['--mobile-workspace-ink'] = '#f2f3f7'
    assert.equal(android.value.input.color, '#f2f3f7')
    delete systemInsets.value['--mobile-workspace-ink']
    props.separateClear = true
    for (const value of ['', '1']) {
      props.modelValue = value
      assert.equal(harmony.value.input.paddingTop, harmony.value.input.paddingBottom)
      assert.equal(harmony.value.input.height, control.minHeight)
      assert.equal(android.value.input.paddingTop, undefined)
    }
    props.separateClear = false
  }
  systemInsets.value['--mobile-type-input'] = '16px'
  props.floatingSuggestions = true
  props.harmonySurfaceColor = '#ffffff'
  assert.equal(harmony.value.input.height, '48px')
  assert.equal(android.value.input.height, harmony.value.input.height)
  assert.equal(harmony.value.surface.backgroundColor, '#F7F8FC')
})

test('Android floating places clip the scrolling rows at the usable viewport and share the reveal spring', () => {
  const flags = { ...androidFlags, APP_HARMONY:false }
  const source = preprocess(descriptor.scriptSetup.content, flags, { type:'js' })
  const body = source.slice(source.indexOf('const nativeLayout ='), source.indexOf('// Live search has no redundant'))
  const props = reactive({ liquid:true, floatingSuggestions:true })
  const systemInsets = ref({ '--mobile-window-height':'800px', '--mobile-safe-top':'48px', '--mobile-safe-bottom':'32px' })
  const layout = Function('computed', 'props', 'systemInsets', 'controlGlass', body + '\nreturn nativeLayout')(
    computed, props, systemInsets, ref(true))
  assert.equal(layout.value.suggestions.maxHeight, '273.6px')
  props.suggestionRoom = 168
  assert.equal(layout.value.suggestions.maxHeight, '168px')
  props.suggestionRoom = undefined
  systemInsets.value['--mobile-window-height'] = '1100px'
  assert.equal(layout.value.suggestions.maxHeight, '320px')
  assert.match(source, /const \{ clip, leaving, canSelect, centeredOffset \} = useNativeSearchReveal/)
  assert.match(source, /chosenOffset = centeredOffset\(props\.suggestions/)
  assert.match(source, /const returnOffset = ref\(0\)/)
  assert.match(source, /Number\.isFinite\(chosenOffset\)/)
  assert.doesNotMatch(source, /returnOffset\.value = (?:undefined|null)/)
  assert.match(source, /!canSelect\(props\.suggestions/)
  const template = preprocess(descriptor.template.content, flags, { type:'html' })
  assert.match(template, /<view v-if="expanded" class="mobile-search__suggestions"[\s\S]*?:style="suggestionSurface">\s*<scroll-view/)
  assert.equal(template.match(/role="listbox"/g)?.length, 1)
  assert.match(template, /<\/scroll-view>\s*<\/view>/)
  assert.match(template, /v-if="leaving && !expanded"/)
})

test('native live search uses a shared input lens and reserves a clear circle only for standalone fields', () => {
  const harmony = { APP:true, VUE3_VAPOR:true, APP_HARMONY:true }
  const source = descriptor.scriptSetup.content
  const script = ['nativeLayout', 'insetSearch', 'searchLayer', 'detachedClear', 'controlSurface', 'lensRoom'].map(name => {
    const start = source.indexOf('const ' + name + ' = computed(')
    assert.notEqual(start, -1, name)
    return name === 'searchLayer' ? source.slice(start, source.indexOf('const detachedClear', start))
      : source.slice(start, source.indexOf('\n})', start) + 3)
  }).join('\n')
  const props = reactive({ live:true, liquid:true, clearable:true, modelValue:'' })
  const systemInsets = ref({ '--mobile-type-input':'16px', '--mobile-workspace-canvas':'#f2f2f7' })
  const controlGlass = ref(true)
  function setup(flags) {
    const code = preprocess(script, flags, { type:'js' })
    return Function('computed', 'props', 'systemInsets', 'controlGlass', 'searchShadowRoom',
      'joinedResults', 'insetPainted', code + '\nreturn { searchLayer, detachedClear, controlSurface, lensRoom }')(
      computed, props, systemInsets, controlGlass, searchShadowRoom, ref(false), ref(true))
  }
  const { detachedClear, controlSurface, lensRoom } = setup(harmony)
  const android = setup(androidFlags)
  assert.equal(android.searchLayer.value.control, 48)
  assert.equal(detachedClear.value, undefined)
  assert.equal(controlSurface.value.marginRight, undefined)
  props.modelValue = '1'
  for (const [font, diameter] of [[16,46], [24,61], [32,82]]) {
    systemInsets.value['--mobile-type-input'] = font + 'px'
    assert.equal(detachedClear.value.size, diameter + 'px')
    const shadow = searchShadowRoom(diameter + 2)
    assert.deepEqual(lensRoom.value, { paddingBottom: shadow + 'px', marginBottom: -shadow + 'px' })
    assert.equal(android.lensRoom.value, undefined)
    assert.equal(parseFloat(controlSurface.value.marginRight) - diameter, diameter / 4)
    assert.deepEqual(android.detachedClear.value, detachedClear.value)
    assert.equal(android.controlSurface.value.marginRight, diameter * 1.25 + 'px')
    assert.equal(android.controlSurface.value.minHeight, diameter + 2 + 'px')
  }
  systemInsets.value['--mobile-scene-feed'] = '1'
  for (const [font, diameter] of [[16,48], [24,63], [32,84]]) {
    systemInsets.value['--mobile-type-input'] = font + 'px'
    for (const state of [android, { controlSurface, detachedClear }]) {
      assert.equal(state.controlSurface.value.minHeight, (diameter + 2) + 'px')
      assert.equal(state.detachedClear.value.size, diameter + 'px')
      assert.equal(parseFloat(state.controlSurface.value.marginRight), diameter * 1.25)
    }
  }
  for (const [key, value] of Object.entries({ modelValue:'', clearable:false, layered:true, suggestions:[],
    compactSuggestions:true, floatingSuggestions:true, menuList:'items', harmonySurfaceColor:'#fff' })) {
    const original = props[key]
    props[key] = value
    assert.equal(detachedClear.value, undefined, key)
    assert.equal(controlSurface.value.marginRight, undefined, key)
    assert.equal(android.detachedClear.value, undefined, key)
    if (key === 'floatingSuggestions') assert.equal(android.controlSurface.value.minHeight, '84px')
    props[key] = original
  }
  controlGlass.value = false
  assert.equal(detachedClear.value, undefined)
  const template = flags => preprocess(descriptor.template.content, flags, { type:'html' })
  assert.match(template(harmony), /v-if="clearable && !!text && !detachedClear"/)
  assert.match(template(harmony), /<MobileAction v-if="detachedClear" :variant="insetSearch\?\.dark \? 'icon' : 'plain'" glass-material="clear"[^>]*aria-label="清除搜索"[^>]*@click="clear"/)
  assert.match(template(androidFlags), /<MobileAction v-if="detachedClear"/)
  for (const flags of [{ H5:true }, { MP_WEIXIN:true }]) {
    assert.doesNotMatch(template(flags), /mobile-search__detached-clear/)
  }
})

test('Harmony feed search renders the H5 magnifier and keeps a font fallback on image failure', () => {
  const flags = { APP:true, VUE3_VAPOR:true, APP_HARMONY:true }
  const template = preprocess(descriptor.template.content, flags, { type:'html' })
  const group = template.match(/<view v-if="loading" class="mobile-search__loading"[\s\S]*?<MobileIcon\s+v-else\s[\s\S]*?\/>/)
  assert.ok(group, 'missing leading icon branches')
  const render = compile(group[0], { isCustomElement: () => true })
  const state = { loading:false, insetSearch:true, iconFailed:false, feedSearch:true, magnifier:'data:image/svg+xml;base64,test' }
  const glyph = () => render(state, [])
  const image = glyph()
  assert.equal(image.type, 'image')
  assert.equal(image.props.src, state.magnifier)
  image.props.onError()
  assert.equal(glyph().type, 'view')
  state.iconFailed = false
  state.feedSearch = false
  assert.equal(glyph().type, 'view')
  assert.doesNotMatch(preprocess(descriptor.template.content, androidFlags, { type:'html' }), /feedSearch/)
})

test('only Android keeps a non-interactive pill below the search canvas and editor', () => {
  const template = flags => preprocess(descriptor.template.content, flags, { type:'html' })
  const css = flags => preprocess(descriptor.styles[0].content, flags, { type:'css' })
  assert.match(template(androidFlags), /class="mobile-search__lens-base"[\s\S]*class="mobile-search__lens"[\s\S]*class="mobile-search__entry"/)
  const rule = css(androidFlags).match(/\.mobile-search__lens-base\s*\{([^}]*)\}/)?.[1]
  assert.ok(rule)
  assert.match(rule, /position: absolute;/)
  for (const edge of ['top','left','right']) assert.ok(rule.includes(edge + ': 1px;'))
  assert.match(rule, /border-radius: spacing\.\$pill;/)
  assert.match(rule, /pointer-events: none;/)
  assert.doesNotMatch(rule, /box-shadow|background|opacity/)
  for (const flags of [{ H5:true }, { MP_WEIXIN:true }, { APP:true, VUE3_VAPOR:true, APP_HARMONY:true }]) {
    assert.doesNotMatch(template(flags), /mobile-search__lens-base/)
    assert.doesNotMatch(css(flags), /mobile-search__lens-base/)
  }
})

test('an inset lens applies only to a plain search, leaves the rim on failed writes and ignores stale callbacks', async () => {
  const template = preprocess(descriptor.template.content, androidFlags, { type:'html' })
  const base = template.match(/<view\b[^>]*class="mobile-search__lens-base"[^>]*\/>/)?.[0]
  assert.ok(base)
  const render = compile(base, { isCustomElement: tag => tag === 'view' })
  const script = component.slice(component.indexOf('const lensOwner ='), component.indexOf('const joinedSearchFrame ='))
  const code = ts.transpileModule(script, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const props = reactive({ live:true, liquid:true, suggestions:[] })
  const callbacks = [], timers = new Set()
  const scope = effectScope()
  const moving = ref(true)
  const tabPanelMoving = Symbol()
  const dependencies = {
    props, computed, ref, watch, nextTick, getCurrentInstance: () => ({ uid:1 }),
    tabPanelMoving, inject: key => key === tabPanelMoving ? computed(() => moving.value) : null,
    nativeLayout: ref({ control:{ minHeight:'48px' } }), controlGlass:ref(true),
    systemInsets:ref({ '--mobile-workspace-canvas':'#f2f3f7', '--mobile-workspace-ink':'#202020' }),
    setTimeout: callback => timers.add(callback) && callback, clearTimeout: key => timers.delete(key),
    insetSearchLens, searchShadowRoom, searchPaintTarget, paintTrackLens,
    trackTokens: dark => glassTokens[dark ? 'dark' : 'light'],
    asciiBase64: value => Buffer.from(value).toString('base64'),
    openTrackCanvas: (id, owner, ready) => callbacks.push(ready)
  }
  const setup = Function(...Object.keys(dependencies), code + '\nreturn { insetSearch, insetPainted, searchLayer, magnifier }')
  const state = scope.run(() => setup(...Object.values(dependencies)))
  const backing = () => render({ insetSearch:state.insetSearch.value, searchLayer:state.searchLayer.value }, [])
  async function flush() { await nextTick(); await nextTick() }
  assert.equal(state.insetSearch.value, undefined)
  assert.notEqual(backing().type, 'view')
  props.floatingSuggestions = true
  assert.equal(state.insetSearch.value, undefined)
  assert.match(state.magnifier.value, /^data:image\/svg\+xml;base64,/)
  props.floatingSuggestions = false
  assert.equal(state.magnifier.value, '')
  props.suggestions = undefined
  await flush()
  assert.equal(state.insetSearch.value.control, 48)
  assert.match(state.magnifier.value, /^data:image\/svg\+xml;base64,/)
  assert.equal(callbacks.length, 0)
  assert.equal(timers.size, 0)
  // A rapid reversal can cancel one transition and start another in the same tick.
  moving.value = false
  moving.value = true
  await flush()
  assert.equal(callbacks.length, 0)
  moving.value = false
  await flush()
  assert.equal(callbacks.length, 1)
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
  assert.equal(backing().props['aria-hidden'], 'true')
  assert.deepEqual(backing().props.style, { height:'46px', backgroundColor:'#ffffff' })
  const [retry] = timers
  moving.value = true
  retry()
  assert.equal(callbacks.length, 0)
  moving.value = false
  await flush()
  assert.equal(callbacks.length, 1)
  ctx.fillRect = () => {}
  callbacks.shift()(ctx)
  assert.equal(state.insetPainted.value, true)
  // The bridge may report success even when no pixels survive a layout pass.
  assert.deepEqual(backing().props.style, { height:'46px', backgroundColor:'#ffffff' })
  // Standalone editors now have a single animated surface for both shapes.
  // Never paint the static search canvas or its backing under that layer.
  Object.assign(props, { clearable:true, modelValue:'1' })
  await flush()
  assert.equal(state.searchLayer.value.control, 48)
  assert.equal(state.insetPainted.value, false)
  assert.notEqual(backing().type, 'view')
  assert.equal(callbacks.length, 0)
  props.modelValue = ''
  await flush()
  assert.equal(state.searchLayer.value.control, 48)
  assert.equal(callbacks.length, 0)
  props.clearable = false
  await flush()
  callbacks.shift()(ctx)
  assert.equal(state.insetPainted.value, true)
  moving.value = true
  await flush()
  assert.equal(state.insetPainted.value, true)
  assert.equal(callbacks.length, 0)
  dependencies.systemInsets.value['--mobile-glass-track'] = '#34353b'
  dependencies.systemInsets.value['--mobile-workspace-surface'] = '#27282a'
  dependencies.nativeLayout.value.control.minHeight = '63px'
  await flush()
  assert.deepEqual(backing().props.style, { height:'61px', backgroundColor:'#27282a' })
  props.harmonySurfaceColor = '#ffffff'
  await flush()
  assert.equal(state.insetPainted.value, false)
  assert.notEqual(backing().type, 'view')
  assert.equal(state.magnifier.value, '')
  scope.stop()
  assert.equal(timers.size, 0)
})

test('returning to a wider Android page preserves the circle and X on an old canvas', () => {
  const { paintInputLens } = load('native-input-lens')
  for (const [w,h] of [[840,220], [1080,220], [300,150], [344,80]]) {
    const box = { width: 369, height: 80 }
    const circles = [], arms = []
    let sx = 1, sy = 1
    const ctx = {
      canvas: { width:w, height:h },
      clearRect(){}, save(){}, restore(){}, translate(){}, beginPath(){}, moveTo(){}, closePath(){}, fill(){}, stroke(){},
      scale(x,y) { sx *= x; sy *= y },
      arc(x,y,r) { circles.push([r*sx*box.width/w,r*sy*box.height/h]) },
      lineTo(x,y){ arms.push([Math.abs(x)*sx*box.width/w, Math.abs(y)*sy*box.height/h]) },
      createLinearGradient(){ return { addColorStop(){} } }
    }
    const frame = { pull:1.25, softness:0, cross:1 }
    assert.ok(paintInputLens(ctx, 46, frame, true, false, box))
    assert.equal(circles.length, 3)
    assert.ok(circles.every(([rx,ry])=>Math.abs(rx-24)<.001 && Math.abs(ry-24)<.001))
    assert.equal(arms.length, 2)
    assert.ok(arms.every(([x,y])=>Math.abs(x-5.2)<.001 && Math.abs(y-5.2)<.001))
    assert.equal(paintInputLens(ctx, 46, frame, true, false, {width:0,height:0}), false)
  }
})

test('a native search fallback paints the field and clear circle in one pass across sizes and themes', () => {
  const { paintInputLens } = load('native-input-lens')
  for (const control of [48, 63, 84]) for (const dark of [true, false]) for (const apart of [true, false]) {
    const arcs = [], fills = [], lines = []
    let clear = 0, depth = 0
    const ctx = {
      canvas:{ width:344, height:control + 32 },
      clearRect(){ clear++ }, save(){ depth++ }, restore(){ depth-- },
      arc(x,y,r){ arcs.push({ x, y, r }) }, beginPath(){}, closePath(){}, moveTo(){},
      fill(){ fills.push(this.fillStyle) }, stroke(){}, translate(){}, scale(){},
      lineTo(x,y){ lines.push([x,y]) }, createLinearGradient(){ return { addColorStop(){} } }
    }
    const frame = { pull: apart ? 1.25 : 0, softness:0, cross:Number(apart) }
    assert.equal(paintInputLens(ctx, control, frame, false, dark), true)
    const end = 320 - control / 2
    assert.deepEqual(arcs.map(a => a.x), apart ? [control / 2, end - control * 1.25, end] : [control / 2, end])
    assert.ok(arcs.every(a => a.r === control / 2))
    assert.equal(clear, 1)
    assert.equal(fills.length, 1)
    assert.equal(depth, 0)
    if (apart) {
      assert.deepEqual(lines, [[5.2, 5.2], [-5.2, 5.2]])
      assert.equal(ctx.lineCap, 'butt')
      assert.equal(ctx.lineWidth, 1.4)
    }
    else assert.ok(lines.every(([x]) => x === end))
  }
})

test('the inset search leaves a logical pixel for the border and keeps its shadow outside the input', () => {
  for (const [width, control, ratio] of [[288, 48, 1], [335, 48, 2.625], [408, 63, 3.5], [728, 84, 2]]) {
    const height = control + searchShadowRoom(control)
    const { lens, scale } = insetSearchLens(width * ratio, height * ratio, control, '#27282a')
    const logical = value => value * scale / ratio
    assert.ok(Math.abs(logical(lens.x - lens.hx) - 1) < 1e-8)
    assert.ok(Math.abs(logical(lens.y - lens.hy) - 1) < 1e-8)
    assert.ok(Math.abs(logical(lens.x + lens.hx) - (width - 1)) < 1e-8)
    const clear = insetSearchLens(width * ratio, height * ratio, control, '#27282a', 60).lens
    assert.ok(Math.abs(logical(clear.x - clear.hx) - 1) < 1e-8)
    assert.ok(Math.abs(logical(clear.x + clear.hx) - (width - 61)) < 1e-8)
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

test('a wide search stays within the raster budget and preserves the aspect ratio', () => {
  const { canvas } = searchPaintTarget({ canvas:{ width:3840, height:268 }, fillRect() {} }, 48)
  assert.ok(canvas.width * canvas.height <= 320 * 1024)
  assert.ok(Math.abs(canvas.width - canvas.height * 3840 / 268) <= .5)
})

for (const [platform, w, h] of [['Android', 992, 176], ['Harmony', 1169, 234]]) {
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
  assert.deepEqual([width,height], [w,h])
  const { lens, scale } = insetSearchLens(width, height, control, '#ffffff')
  const paint = ctx => paintTrackLens(ctx, lens, scale, glassTokens.light, '#f2f3f7',
    { x:0, y:0, span:36, strength:0, aim:-Math.PI/2, mix:0 }, true)
  // The shader clips its work to the lens and shadow, which can end a few
  // physical rows before the canvas edge. Blit that rectangle just as a
  // real backing store would, leaving untouched rows transparent.
  const reference = new Uint8ClampedArray(w * h * 4)
  paint({ ...target, putImageData(frame, left, top) {
    assert.ok(left >= 0 && top >= 0 && left + frame.width <= w && top + frame.height <= h)
    for (let y = 0; y < frame.height; y++) {
      const src = y * frame.width * 4
      reference.set(frame.data.subarray(src, src + frame.width * 4), ((top + y) * w + left) * 4)
    }
  } })
  paint(target)
  assert.ok(fills > 0 && fills < width * height / 8)
  assert.equal(image[4 * (Math.floor(h / 3) * w + Math.floor(w / 2)) + 3], 255)
  assert.deepEqual(image, reference)
})
}
