import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const read = file => coreSource(file)
const component = name => {
  const { descriptor, errors } = parse(read('components/Mobile' + name + '.vue'))
  assert.deepEqual(errors, [])
  return descriptor
}
const options = component('AppearanceOptions')
const slider = component('GlassSlider')

test('Vapor preview preserves both reading border-box and workbench content-box dimensions', () => {
  const preview = component('AppearancePreview')
  const source = preview.styles[0].content
  assert.match(component('Workspace').scriptSetup.content, /provide\('mobile-reading-border-box', !!props\.brandDisplay\)/)
  assert.match(preview.scriptSetup.content, /const contentBox = !inject\('mobile-reading-border-box', false\)/)
  assert.match(preview.template.content, /'switch--content-box': contentBox/)
  assert.match(preview.template.content, /'dock--content-box': contentBox && display\?\.settings\.dock !== '固定'/)
  const readSize = (css, selector, property) => {
    const rules = Array.from(css.matchAll(new RegExp('\\.' + selector + '\\s*\\{([^}]+)\\}', 'g')))
    return rules.map(match => match[1].match(new RegExp(property + ':\\s*([0-9]+)px'))?.[1])
      .filter(Boolean).map(Number).at(-1)
  }
  const css = flags => preprocess(source, flags, { type: 'css' })
  const web = css({ H5: true })
  assert.match(web, /\.switch\s*\{[^}]+padding: 2px;/)
  assert.match(web, /\.dock\s*\{[^}]+padding: 3px 12px 3px 3px;/)
  for (const os of ['APP_HARMONY', 'APP_ANDROID']) {
    const native = css({ APP: true, VUE3_VAPOR: true, [os]: true })
    for (const [selector, property, padding] of [['switch','width',4], ['switch','height',4], ['dock','width',15]]) {
      assert.equal(readSize(native,selector,property), readSize(web,selector,property))
      assert.equal(readSize(native,selector+'--content-box',property), readSize(web,selector,property) + padding)
    }
    assert.equal(readSize(native,'knob','height'), readSize(web,'knob','height'))
    assert.match(native, /\.dock--fixed\s*\{ width: 100%;/)
  }
})

test('字号保留 44px 点击区、无障碍名称与两端禁用条件', () => {
  const template = options.template.content
  assert.match(options.styles[0].content, /\.scale-action\.mobile-action\s*\{[^}]*min-width: 44px; min-height: 44px;/)
  assert.match(template, /:disabled="scale <= 80" aria-label="减小字号"/)
  assert.match(template, /:disabled="scale >= 140" aria-label="增大字号"/)
  assert.match(template, /<MobileGlassSlider[^>]*thumb-outline[^>]*:min="80" :max="140" :step="5"/)
  assert.equal(template.match(/:variant="scaleVariant"/g)?.length, 2)
  assert.match(options.styles[0].content, /\.scale-label\s*\{[^}]*color: var\(--mobile-workspace-accent\)/)
  assert.match(options.styles[0].content, /\[aria-disabled="true"\] \.scale-label \{ color:var\(--mobile-workspace-muted\)/)
  assert.match(options.styles[0].content, /\.scale-action\.mobile-action--disabled \{ opacity: 1;/)
  assert.match(options.styles[0].content, /\.scale-label--disabled \{ color: var\(--mobile-workspace-muted\)/)
})

for (const [name, flags] of Object.entries({
  H5: { H5: true }, 'H5 Vapor': { H5: true, VUE3_VAPOR: true }, WeChat: { MP: true, MP_WEIXIN: true },
  Android: { APP: true, APP_ANDROID: true, VUE3_VAPOR: true },
  HarmonyOS: { APP: true, APP_HARMONY: true, VUE3_VAPOR: true }
})) {
  test(name + ' 字号按钮跟随工作区的玻璃和链接设置，原生图标保留全角占位', () => {
    const script = preprocess(options.scriptSetup.content, flags, { type: 'js' })
    const template = preprocess(options.template.content, flags, { type: 'html' })
    const policy = script.match(/^const scaleVariant = (.+)$/m)?.[1]
    assert.ok(policy)
    const variant = Function('inject', 'return ' + policy)
    for (const inline of [false, true]) {
      assert.equal(variant((key, fallback) => {
        assert.equal(key, 'mobile-inline-actions')
        assert.equal(fallback, false)
        return inline
      }), inline ? 'link' : undefined)
    }
    assert.equal(template.split(`:glass-material="scaleVariant ? undefined : 'clear'"`).length - 1, 2)
    assert.equal(template.includes('A＋'), !flags.APP)
    assert.equal(template.includes('<MobileIcon name="add"'), !!flags.APP)
    assert.equal(template.includes('class="scale-plus"'), !!flags.APP)
    if (flags.APP) {
      assert.match(template, /<MobileIcon name="add"(?:[^">]|"[^"]*")*\ssize="1\.5em"/)
      assert.match(options.styles[0].content, /\.scale-plus\s*\{[^}]*width: var\(--mobile-type-body, 16px\)/)
      assert.match(template, /'scale-label--disabled': scale <= 80/)
      assert.match(template, /'scale-label--disabled': scale >= 140/)
      assert.match(template, /:tone="scale >= 140 \? 'muted' : 'accent'"/)
    }
    assert.ok(template.includes('A−'))
  })
}

// Exercise the real slider geometry and setup without a device or browser.
test('原生字号滑块在两端和按压时共用同一边界，不拦截手势', () => {
  const code = preprocess(slider.scriptSetup.content, { APP:true, APP_HARMONY:true, VUE3_VAPOR:true }, { type:'js' })
  let mounted, size = 0
  const frames = new Set()
  const element = { getBoundingClientRect: () => ({ width: size, height: size && 52 }) }
  const modules = {
    vue: { ...vue, inject:()=>null, getCurrentInstance:()=>({ uid: 37 }), onMounted(fn){ mounted = fn }, onBeforeUnmount(){}, watch(){} },
    './native-glass-surface': { observeCardCanvas: () => undefined },
    './frame-scheduler': { createFrameScheduler: run => ({ schedule: () => frames.add(run), cancel: () => frames.delete(run) }) },
    '../system-insets': { useSystemInsets:()=>vue.ref({}) },
    '../native-glass-tracks': { trackLight:()=>({}) },
    '../frame-scheduler': { createFrameScheduler:()=>({}) },
    '../display-settings': { useControlGlass:()=>vue.ref(true) }
  }
  const props = { min:80, max:140, step:5 }
  const value = vue.ref(100)
  const changes = []
  function compile(source) {
    const output = {}
    const js = ts.transpileModule(source, { compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 } }).outputText
    const bindings = {
      uni: { getElementById(id) { assert.equal(id, 'range-rail-37'); return element } },
      exports:output, require:id=>modules[id] || {}, defineProps:()=>props, withDefaults:p=>p,
      defineModel:()=>value, defineEmits:()=>(event,n)=>changes.push([event,n])
    }
    Function(...Object.keys(bindings), js)(...Object.values(bindings))
    return output
  }
  modules['../glass-slider-model'] = compile(read('glass-slider-model.ts'))
  modules['../native-glass-width'] = compile(read('native-glass-width.ts'))
  const api = compile(code+'\nexport { position, pressure, width, drawRange, thumbBox, lensStyle, commit, preview }')
  mounted()
  assert.equal(api.width.value, 0)
  assert.equal(frames.size, 1)
  size = 200
  for (const run of [...frames]) { frames.delete(run); run() }
  assert.equal(api.width.value, 200)
  assert.equal(frames.size, 0)
  assert.doesNotMatch(code, /createSelectorQuery\(\)\.in\(/)
  for (const x of [0, .5, 1]) {
    api.position.x = x
    for (const press of [0, .5, 1]) {
      api.pressure.x = press
      api.drawRange()
      for (const [key, v] of Object.entries(api.thumbBox.value)) {
        assert.equal(api.lensStyle.value[key], v)
        assert.ok(Number.isFinite(Number.parseFloat(v)))
      }
      if (!press) {
        assert.equal(api.thumbBox.value.width, '49.5px')
        const expected = Math.max(0, Math.min(150.5, x * 200 - 24.75))
        assert.ok(Math.abs(Number.parseFloat(api.thumbBox.value.left) - expected) < .001)
      }
    }
  }
  api.preview(113)
  assert.equal(value.value, 115)
  assert.deepEqual(changes, [])
  api.commit(143)
  api.commit(75)
  assert.deepEqual(changes, [['change',140], ['change',80]])
  assert.match(slider.styles[0].content, /\.glass-native-range__outline\s*\{[^}]*pointer-events:none/)
  assert.match(slider.template.content, /v-if="thumbOutline"[^>]*opacity: 1 - lens\.clear/)
  assert.ok(slider.template.content.indexOf('class="glass-native-range__outline"') > slider.template.content.indexOf('<canvas'))
})
