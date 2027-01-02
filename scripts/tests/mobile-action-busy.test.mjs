import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import { computed, reactive, ref } from 'vue'
import { glassScript } from './glass-platform.mjs'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const component = coreSource('components/MobileAction.vue').replace(/\r\n/g,'\n')
const implementation = /^function activate\(\) \{[\s\S]*?^\}/m.exec(component)?.[0]

function checkButtonState(platform) {
  const script = component.slice(component.indexOf('const glassButton ='), component.indexOf('const { pressStyle')) +
    component.slice(component.indexOf('const neutralClear ='), component.indexOf('const roundIcon ='))
  const props = reactive({ disabled:false, glassMaterial:'tinted' })
  const glass = ref(true)
  const palette = ref({})
  const { lens, disabledGlassStyle } = Function('props', 'glass', 'palette', 'computed', 'hybridActionShadow',
    glassScript(script, platform) + '\nreturn { lens, disabledGlassStyle }')(props, glass, palette, computed, 'shadow')
  assert.equal(lens.value, true)
  assert.equal(disabledGlassStyle.value, undefined)
  props.ariaDisabled = true
  assert.equal(lens.value, false)
  assert.deepEqual(disabledGlassStyle.value, { opacity:.4 })
  props.ariaDisabled = false
  props.disabled = true
  assert.equal(lens.value, false)
  assert.deepEqual(disabledGlassStyle.value, { opacity:.4 })
  props.glassMaterial = 'clear'
  assert.deepEqual(disabledGlassStyle.value, { opacity:.4, backgroundColor:'rgba(255,255,255,.36)' })
  props.glassBackdrop = true
  assert.deepEqual(disabledGlassStyle.value, { opacity:.4, backgroundColor:'rgba(255,255,255,.42)', backdropFilter:'blur(6px)' })
  props.glassBackdrop = false
  props.block = true
  assert.deepEqual(disabledGlassStyle.value, { opacity:.4, backgroundColor:'#ffffff' })
  props.block = false
  props.glassTint = 0
  assert.deepEqual(disabledGlassStyle.value, { opacity:.4 })
  delete props.glassTint
  palette.value['--mobile-glass-track'] = '#34353b'
  assert.deepEqual(disabledGlassStyle.value, { opacity:.4 })
  for (const busy of ['loading', 'ariaBusy']) {
    props[busy] = true
    assert.deepEqual(disabledGlassStyle.value, {})
    assert.equal(lens.value, false)
    props[busy] = false
  }
  glass.value = false
  assert.equal(disabledGlassStyle.value, undefined)
  glass.value = true
  props.disabled = false
  assert.equal(disabledGlassStyle.value, undefined)
  assert.equal(lens.value, true)
  Object.assign(props, { tone: 'primary', disabled: true, loading: true, ariaBusy: true, block: true })
  assert.equal(lens.value, false)
  assert.deepEqual(disabledGlassStyle.value, { borderRadius: '24px', boxShadow: 'shadow' })
  props.disabled = false
  assert.equal(lens.value, false)
  assert.deepEqual(disabledGlassStyle.value, { borderRadius: '24px', boxShadow: 'shadow' })
  props.loading = props.ariaBusy = false
  assert.equal(lens.value, true)
  assert.equal(disabledGlassStyle.value, undefined)
  props.variant = 'link'
  assert.equal(lens.value, false)
  assert.equal(disabledGlassStyle.value, undefined)
  props.variant = 'plain'
  glass.value = false
  assert.equal(lens.value, false)
  assert.equal(disabledGlassStyle.value, undefined)
}

for (const platform of ['APP_ANDROID', 'APP_HARMONY']) {
  test(platform + ' keeps static glass, dims disabled buttons and releases press motion while busy', () => checkButtonState(platform))
}

test('H5 suppresses the disabled host fill only on transparent controls and unselected segments', () => {
  const source = coreSource('styles/actions.scss')
  const styles = flags => preprocess(source, { H5:false, APP:false, VUE3_VAPOR:false, ...flags }, { type:'css' })
  const web = styles({ H5:true })
  const rule = /\.mobile-action\.mobile-checkbox\[aria-disabled="true"\][^{]*\{\s*background-color: transparent;\s*\}/
  const reset = web.match(rule)?.[0]
  assert.ok(reset)
  assert.deepEqual(reset.split('{')[0].split(',').map(selector => selector.trim()), [
    '.mobile-action.mobile-checkbox[aria-disabled="true"]',
    '.mobile-action.mobile-field__reveal[aria-disabled="true"]',
    '.mobile-segmented__option[aria-pressed="false"][aria-disabled="true"]'
  ])
  assert.doesNotMatch(styles({ APP:true, VUE3_VAPOR:true }), rule)
  assert.doesNotMatch(styles({ MP_WEIXIN:true }), rule)
})

test('primary glass keeps the 48px H5 silhouette with or without full-width layout', () => {
  const view = parse(component).descriptor.template.ast.children.find(el => el.tag === 'view')
  const classes = view.props.find(prop => prop.arg?.content === 'class').exp.content
  const state = Function('glass', 'block', 'variant', 'tone', 'glassMaterial', 'lens', 'disabled', 'loading',
    'ariaBusy', 'wrap', 'leadingIcon', 'label', 'return (' + classes + ')["mobile-action--capsule"]')
  for (const block of [false, true]) {
    assert.equal(state(true, block, 'plain', 'primary'), true)
    assert.equal(state(true, block, 'plain', 'primary', undefined, false, true, true), true)
    assert.equal(state(true, block, 'plain', undefined, 'clear'), block)
    for (const variant of ['link', 'icon']) assert.equal(state(true, block, variant, 'primary'), false)
    assert.equal(state(false, block, 'plain', 'primary'), false)
  }
  // Variant heights take precedence over the 44px icon-label minimum on Vapor.
  const label = classes.indexOf("'mobile-action--icon-label'")
  for (const variant of ['link', 'capsule']) {
    assert.ok(label >= 0 && label < classes.indexOf("'mobile-action--" + variant + "'"))
  }
  assert.match(component, /\.mobile-action\.mobile-action--link\s*\{[^}]*min-height: var\(--mobile-action-link-height, 44px\)/)
  assert.match(component, /\.mobile-action--capsule\s*\{\s*min-height:\s*48px;\s*border-radius:\s*24px;/)
})

test('both Vapor targets use the same stationary edge and H5 loading indicator', () => {
  const template = parse(component).descriptor.template.content
  const render = flags => preprocess(template, flags, { type: 'html' })
  const native = { APP: true, VUE3_VAPOR: true }
  for (const android of [false, true]) {
    const flags = { ...native, APP_ANDROID: android, APP_HARMONY: !android }
    const button = render(flags)
    const script = glassScript(parse(component).descriptor.scriptSetup.content, android ? 'APP_ANDROID' : 'APP_HARMONY')
    assert.match(script, /import MobileActionSpinner from/)
    assert.match(button, /<MobileGlassRim v-else-if="disabledGlassStyle" action/)
    assert.match(button, /<MobileActionSpinner v-if="loading"/)
    assert.doesNotMatch(button, /<loading\b|:loading=/)
  }
  const ios = render({ ...native, APP_ANDROID:false, APP_HARMONY:false, APP_IOS:true })
  assert.match(ios, /<loading v-if="loading"/)
  assert.doesNotMatch(ios, /MobileActionSpinner/)
  for (const flags of [
    { H5: true, APP: false, VUE3_VAPOR: false },
    { H5: true, APP: false, VUE3_VAPOR: true },
    { APP: true, APP_HARMONY: true, VUE3_VAPOR: false }
  ]) {
    const button = render(flags)
    assert.match(button, /<button\b[^>]*:loading="loading \|\| undefined"/)
    assert.doesNotMatch(button, /<loading\b|MobileActionSpinner/)
  }
})

test('the native spinner follows the H5 twelve-step second and stops on unmount', () => {
  const { scriptSetup, styles, template } = parse(coreSource('components/MobileActionSpinner.vue')).descriptor
  assert.match(styles[0].content, /width: 18px; height: 18px/)
  assert.match(template.content, /frame \* 30/)
  const { outputText } = ts.transpileModule(scriptSetup.content + '\nexport { frame, spokes }', {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const start = 1420
  let now = start, tick, mount, unmount, cleared
  const api = {}
  const imports = {
    vue: { ref, onMounted: fn => { mount = fn }, onBeforeUnmount: fn => { unmount = fn } },
    '../native-glass-glyph': { asciiBase64: text => Buffer.from(text).toString('base64') }
  }
  Function('exports', 'require', 'Date', 'setInterval', 'clearInterval', outputText)(
    api, name => imports[name], { now: () => now },
    (fn, delay) => { assert.equal(delay, 1000 / 12); tick = fn; return 42 },
    id => { cleared = id }
  )
  assert.equal(api.spokes.match(/<rect /g).length, 12)
  mount()
  assert.equal(api.frame.value, 0)
  for (let step = 1; step <= 12; step++) {
    now = start + Math.round(step * 1000 / 12)
    tick()
    assert.equal(api.frame.value, step % 12)
  }
  unmount()
  assert.equal(cleared, 42)
})

test('Vapor action cards size to their contents with the resolved page inset', () => {
  const card = component.match(/\.mobile-action--card \{[^}]+\}/)?.[0]
  assert.ok(card)
  const native = preprocess(card, { APP: true, VUE3_VAPOR: true }, { type: 'css' })
  assert.match(native, /padding: var\(--mobile-workspace-card-padding, 16px\)/)
  assert.match(native, /min-height: 44px;/)
  assert.doesNotMatch(native, /\s(?:height|max-height|gap):/)
  const web = preprocess(card, { H5: true }, { type: 'css' })
  assert.match(web, /padding: var\(--mobile-action-card-inset, 16px\)/)
  assert.doesNotMatch(web, /min-height:/)
})

test('native card gutters follow wrapping and leave regular control rows alone', () => {
  const control = coreSource('components/MobileControlRow.vue')
  const card = component.match(/const singleRowCard = computed\(\(\) => (.+)\)/)?.[1]
  const verticalGap = control.match(/const nativeRowGap = computed\(\(\) => (.+)\)/)?.[1]
  assert.ok(card && verticalGap)
  const gap = Function('props', 'singleRowCard', 'return ' + verticalGap)
  const single = Function('props', 'return ' + card)
  for (const [variant, wrap, expected] of [['card', false, 0], ['card', true, 4], ['row', false, 4]]) {
    assert.equal(gap({ gap: 10, rowGap: 4 }, { value: single({ variant, wrap }) }), expected)
  }
  assert.equal(gap({ gap: 12 }, null), 12)
  assert.equal(gap({ gap: 12, rowGap: 0 }, null), 0)
})

test('a loading action ignores repeat pointer and keyboard activation and works again after loading', () => {
  assert.ok(implementation)
  let clicks = 0
  const props = { disabled:false, loading:true }
  const activate = Function('props','emit', implementation+'\nreturn activate')(props, event => {
    assert.equal(event,'click')
    clicks++
  })
  activate(); activate()
  assert.equal(clicks,0)
  props.loading = false
  activate()
  assert.equal(clicks,1)
  props.disabled = true
  activate()
  assert.equal(clicks,1)
  props.disabled = false
  props.ariaDisabled = true
  activate()
  assert.equal(clicks,1)
  props.ariaDisabled = false
  activate()
  assert.equal(clicks,2)
})

test('H5 and native mark the busy state and keep the loading-only tab stop', () => {
  for (const tag of ['view', 'button']) {
    const start = component.indexOf('<' + tag + '\n')
    assert.ok(start >= 0)
    const root = component.slice(start, component.indexOf('>', start))
    assert.match(root, /class="mobile-action"/)
    assert.match(root, /:aria-disabled="!!disabled \|\| !!loading \|\| !!ariaDisabled"/)
    assert.match(root, /:aria-busy="loading \|\| ariaBusy"/)
    assert.match(root, /:tabindex="disabled \? -1 : 0"/)
    assert.match(root, /@click="activate"/)
    if (tag === 'view') {
      assert.match(root, /@keyup="activateActionKey\(\$event, activate\)"/)
    } else {
      assert.match(root, /@keyup="buttonKeyup"/)
      assert.match(component, /const buttonKeyup = computed\(\(\) => delegateButtonKeys\.value \? undefined :\s*\(event: KeyboardEvent\) => activateActionKey\(event, activate\)\)/)
    }
  }
})
