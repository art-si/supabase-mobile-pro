import { coreSource } from '../mobile-core-source.mjs'
import { prepareNativeTemplate } from '../mobile-x-project.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import { computed, reactive, ref } from 'vue'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const read = path => coreSource(path)
const search = parse(read('components/MobileSearch.vue')).descriptor
const action = parse(read('components/MobileAction.vue')).descriptor
// The shared disabled style tests APP-ANDROID || APP-HARMONY. The preprocessor
// needs the inactive identifier defined too when evaluating that expression.
const harmony = { APP: true, VUE3_VAPOR: true, APP_ANDROID: false, APP_HARMONY: true }
const android = { APP: true, VUE3_VAPOR: true, APP_ANDROID: true, APP_HARMONY: false }
const template = (component, flags) => preprocess(component.template.content, flags, { type: 'html' })
const script = (component, flags) => preprocess(component.scriptSetup.content, flags, { type: 'js' })
const shadowSource = read('glass-button-motion.ts').match(/export function pressShadow\([\s\S]*?^}/m)[0]
test('only opted-in native Vapor editors bind clear focus, leaving the other inputs intact', () => {
  const web = { H5:true, APP:false, VUE3_VAPOR:false, APP_ANDROID:false, APP_HARMONY:false }
  for (const platform of [android, harmony]) {
    const choice = parse(read('components/MobileMultiChoice.vue')).descriptor
    assert.match(template(choice, platform), /<MobileSearch\b[^>]*fit-keyboard\s+:clear-focus-active="opened && !disabled"/)
    const select = parse(read('components/MobileSelect.vue')).descriptor
    assert.match(template(select, platform), /<MobileSearch\b[^>]*fit-keyboard\s+:clear-focus-active="visible && !disabled && !glassSearch"/)
    const native = template(search, platform)
    assert.match(native, /<input v-else-if="managesClearFocus"[^>]*:focus="clearFocus"[^>]*@input="trackNativeInput"[^>]*@blur="blurClearInput"/)
    assert.match(native, /:cursor="nativeCursor" :focus="editing"/)
  }
  for (const flags of [web, { ...web, H5:false, MP_WEIXIN:true }, { ...harmony, VUE3_VAPOR:false }]) {
    assert.doesNotMatch(template(search, flags), /managesClearFocus|:focus="clearFocus"|blurClearInput/)
    assert.doesNotMatch(script(search, flags), /clearRevision|canReturnFocus/)
  }
})
const pressShadow = Function(ts.transpile(shadowSource.replace('export ', '')) + '\nreturn pressShadow')()

// Use the same style selection as the rendered root, including disabled and
// press feedback. A normal hybrid action has a different stationary shadow.
function control(flags) {
  const source = script(action, flags)
  const styles = source.slice(source.indexOf('const glassButton ='), source.indexOf('const { pressStyle,')) +
    source.slice(source.indexOf('const neutralClear ='), source.indexOf('const singleRowCard =')) +
    source.match(/const lensStyle = computed\([\s\S]*?^}\)/m)[0]
  const props = reactive({ variant: 'plain', glassMaterial: 'clear', nativeSearchClearDiameter: 46 })
  const glass = ref(true)
  const palette = ref({ '--mobile-glass-track': '#c6c5c9' })
  const press = ref()
  const style = Function('props', 'computed', 'glass', 'palette', 'pressStyle', 'pressShadow', 'hybridActionShadow',
    styles + '\nreturn computed(() => disabledGlassStyle.value || lensStyle.value)')(
    props, computed, glass, palette, press, pressShadow, 'hybrid')
  return { props, glass, palette, press, style }
}

test('branded Harmony clear cap uses one shadow at the H5 inset field scale and retains native press feedback', () => {
  const { props, press, style } = control(harmony)
  const source = script(search, harmony)
  const detach = source.match(/const detachedClear = computed\([\s\S]*?^}\)/m)[0]
  const field = ref({ control: 48 })
  const cap = Function('computed', 'props', 'searchLayer', detach + '\nreturn detachedClear')(
    computed, { modelValue: '0', clearable: true }, field)
  for (const diameter of [46, 48, 61, 82]) {
    field.value.control = diameter + 2
    props.nativeSearchClearDiameter = cap.value.diameter
    assert.equal(cap.value.size, diameter + 'px')
    assert.equal(cap.value.reserve, diameter * 1.25)
    // web-glass.ts uses the inner diameter for both the body and droplet.
    const unit = diameter / 120
    const expected = '0 ' + (22 * .5 * unit).toFixed(2) + 'px ' +
      (34 * .6 * unit).toFixed(2) + 'px rgba(0,0,0,0.066)'
    assert.equal(style.value.boxShadow, expected)
    press.value = { transform: 'scale(1.04)', boxShadow: 'button-shadow' }
    assert.equal(style.value.transform, press.value.transform)
    assert.equal(style.value.boxShadow, expected)
    press.value = undefined
    assert.equal(style.value.transform, undefined)
  }
})

test('Harmony keeps the painted clear cap hit target and direct press feedback without a second shadow', () => {
  const { props, press, style } = control(harmony)
  const fallback = style.value.boxShadow
  props.nativeSearchClearPainted = true
  assert.deepEqual(style.value, { backgroundColor: 'transparent', boxShadow: 'none' })
  press.value = { transform: 'scale(1.04)', boxShadow: 'pressed-shadow' }
  assert.equal(style.value.transform, 'scale(1.04)')
  assert.equal(style.value.boxShadow, 'none')
  press.value = undefined
  assert.match(template(action, harmony), /lens && \(!nativeSearchClearPainted \|\| pressStyle\)/)
  for (const flags of [harmony, android]) {
    assert.match(template(search, flags), /:native-search-clear-painted="insetPainted"/)
    assert.match(template(search, flags), /<MobileGlassInputLayer :apart="!!detachedClear"[^>]*@paint="insetPainted = \$event"/)
  }
  props.nativeSearchClearPainted = false
  assert.equal(style.value.boxShadow, fallback)
})

test('the inline search clear retains a 44px target without a separate native material', () => {
  const native = prepareNativeTemplate(read('components/MobileSearch.vue'), 'MobileSearch.vue')
  const clear = native.match(/<MobileAction\b[^>]*class="mobile-search__clear"[^>]*>/)?.[0]
  assert.ok(clear)
  assert.match(clear, /variant="icon"/)
  assert.match(clear, /aria-label="清除搜索"[^>]*:disabled="disabled"[^>]*@click="clear"/)
  assert.doesNotMatch(clear, /glass-material=|native-round-icon|native-search-clear-diameter/)
  const style = search.styles[0].content.match(/^\.mobile-search__clear\s*\{([^}]+)\}/m)?.[1]
  assert.ok(style)
  for (const rule of ['flex: 0 0 44px', 'width: 44px', 'min-height: 44px']) assert.ok(style.includes(rule), rule)
  assert.doesNotMatch(style, /box-shadow|background/)
})

test('Android and unrelated, disabled, dark or non-glass actions keep their existing styles', () => {
  assert.equal(control(android).style.value.boxShadow, 'hybrid')
  const { props, glass, palette, style } = control(harmony)
  props.nativeSearchClearDiameter = undefined
  assert.equal(style.value.boxShadow, 'hybrid')
  props.nativeSearchClearDiameter = 46
  props.disabled = true
  assert.equal(style.value.opacity, .4)
  assert.equal(style.value.boxShadow, undefined)
  props.disabled = false
  palette.value['--mobile-glass-track'] = '#34353b'
  assert.equal(style.value?.boxShadow, undefined)
  palette.value['--mobile-glass-track'] = '#c6c5c9'
  glass.value = false
  assert.equal(style.value?.boxShadow, undefined)
})

test('the diameter is a component prop only on the detached action and never a root attribute', () => {
  for (const flags of [harmony, android]) {
    const markup = template(search, flags)
    assert.equal(markup.match(/:native-search-clear-diameter=/g)?.length, 1)
    assert.match(markup, /<MobileAction v-if="detachedClear"[^>]*:native-search-clear-diameter="detachedClear\.diameter"[^>]*:disabled="disabled"[^>]*@click="clear"/)
    assert.match(script(action, flags), /defineProps<\{[\s\S]*?nativeSearchClearDiameter\?: number/)
    assert.doesNotMatch(template(action, flags), /native-search-clear-diameter|nativeSearchClearDiameter/)
    assert.match(template(action, flags), /:style="disabledGlassStyle \|\| lensStyle"/)
  }
  for (const flags of [{ H5: true }, { MP_WEIXIN: true }]) {
    assert.doesNotMatch(template(search, flags), /native-search-clear-diameter/)
    assert.doesNotMatch(script(action, flags), /nativeSearchClearDiameter/)
  }
})
