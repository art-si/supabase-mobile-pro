import { coreSource, coreSourcePath, coreStylePaths } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { compileString } from 'sass'
import ts from 'typescript'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { glassScript } from './glass-platform.mjs'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')

test('invalid native fields keep the active lens under a separate, non-interactive outline', () => {
  const source = coreSource('components/MobileField.vue')
  const active = source.match(/<MobileGlassInputLayer v-if="([^"]+)"/)[1]
  const visible = Function('glassFrame','glassClearPlate','slots','error','return ' + active)
  assert.equal(visible(true, false, {}, 'invalid'), true)
  assert.equal(visible(false, false, {}, 'invalid'), false)
  assert.equal(visible(true, true, {}, 'invalid'), false)
  assert.equal(visible(true, false, { suffix:true }, 'invalid'), false)
  assert.match(source, /<MobileGlassInputLayer[\s\S]*?v-if="glassFrame && error" class="mobile-field__error-outline" aria-hidden="true"/)
})

test('phone-only fields request the numeric native keyboard without restricting account identifiers or web OTP', () => {
  const source = coreSource('components/MobileField.vue')
  const typeSource = source.slice(source.indexOf('const type = computed('), source.indexOf('</script>'))
  for (const platform of ['APP_HARMONY', 'APP_ANDROID', 'H5']) {
    const get = Function('props', 'computed', glassScript(typeSource, platform) + '\nreturn type.value')
    const kind = (inputmode, autocomplete) => get({ inputmode, autocomplete }, computed)
    assert.equal(kind('tel', 'tel'), platform === 'H5' ? 'text' : 'number')
    assert.equal(kind('tel', 'username'), 'text')
    assert.equal(kind('text', 'username'), 'text')
    assert.equal(kind('numeric', 'one-time-code'), platform === 'H5' ? 'text' : 'number')
  }
})

test('Android glass layers repaint once on return without a duplicate first paint', () => {
  const source = coreSource('native-glass-return.ts')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const api = {}
  const root = {}
  let show, hide, pageShow, pageHide, remove, draws = 0, pauses = 0
  Function('exports', 'require', outputText)(api, () => ({
    getCurrentInstance: () => ({ root }),
    onBeforeUnmount: fn => { remove = fn },
    onShow(fn, page) { assert.equal(page, root); pageShow = fn },
    onHide(fn, page) { assert.equal(page, root); pageHide = fn },
    onPageShow: fn => { show = fn }, onPageHide: fn => { hide = fn }
  }))
  api.useNativeGlassReturn(() => { draws++ }, () => { pauses++ })
  show()
  assert.equal(draws, 0)
  for (const [count, cycle] of [
    [1, [hide, hide, show, show]],
    [2, [pageHide, pageShow]],
    [3, [pageHide, hide, show, pageShow]]
  ]) {
    for (const event of cycle) event()
    assert.equal(draws, count)
    assert.equal(pauses, count)
  }
  remove()
  pageHide()
  pageShow()
  assert.equal(draws, 3)
  assert.equal(pauses, 3)
  for (const name of ['MobileGlassInputLayer','MobileGlassRim','MobileCheckbox']) {
    const script = coreSource('components/' + name + '.vue').split('</script>')[0]
    assert.match(glassScript(script, 'APP_ANDROID'), /useNativeGlassReturn\(/)
    assert.doesNotMatch(glassScript(script, 'APP_HARMONY'), /useNativeGlassReturn\(/)
  }
})

test('native grouped field errors match the glass alert while preserving plain and slotted fields', async () => {
  const field = coreSource('components/MobileField.vue')
  const script = field.slice(field.indexOf('const glassError ='), field.indexOf('// #endif', field.indexOf('const errorStyle =')))
  const css = componentCss('MobileField')
  const values = Function('props', 'glass', 'slots', 'nativeInsets', 'computed', 'ref', 'watch', 'bindGlass', 'setTimeout', 'clearTimeout',
    script + '\nreturn { glassError, errorStyle, errorEntering }')
  for (const platform of ['APP_HARMONY', 'APP_ANDROID']) {
    const native = preprocess(css, { APP:true, [platform]:true, VUE3_VAPOR:true }, { type:'css' })
    const pill = native.match(/\.mobile-field__error--glass\s*\{([^}]+)\}/)?.[1] ?? ''
    assert.match(native, /\.mobile-field__error-row\s*\{[^}]*flex-direction: row;[^}]*justify-content: center/)
    assert.match(pill, /flex-shrink: 1/)
    assert.doesNotMatch(pill, /max-width:\s*\d+%/)
    assert.match(pill, /padding: 6px 14px/)
    assert.match(pill, /border-radius: 16px/)
    assert.match(native, /\.mobile-field__error--dark\s*\{[^}]*#ffa3ac/)
  }
  assert.doesNotMatch(preprocess(css, { H5:true }, { type:'css' }), /mobile-field__error--glass/)
  const props = reactive({ error:'', plain:false, disabled:true })
  const glass = ref(true), slots = reactive({}), tokens = ref({ '--mobile-type-label':'13px' })
  const timers = new Set()
  let motion = 1
  const { glassError, errorStyle, errorEntering } = values(props, glass, slots, tokens, computed, ref, watch,
    () => motion, fn => { timers.add(fn); return fn }, fn => timers.delete(fn))
  props.error = '请输入登录密码'
  await nextTick()
  assert.equal(glassError.value, true)
  assert.equal(errorStyle.value.fontSize, '14px')
  assert.equal(errorEntering.value, true)
  tokens.value['--mobile-type-label'] = '18px'
  assert.equal(errorStyle.value.fontSize, '18px')
  props.error = ''
  await nextTick()
  assert.equal(timers.size, 0)
  motion = 0
  props.error = '重试'
  await nextTick()
  assert.equal(errorEntering.value, false)
  assert.equal(glassError.value, true)
  for (const [object, key, off] of [[props,'plain',true], [glass,'value',false], [slots,'error',() => {}]]) {
    const before = object[key]
    object[key] = off
    assert.equal(glassError.value, false)
    assert.deepEqual(errorStyle.value, {})
    object[key] = before
  }
})

test('Harmony labels refocus native editors after blur and ignore disabled, read-only and slotted fields', async () => {
  const source = coreSource('components/MobileField.vue')
  assert.match(source, /<view [^>]*class="mobile-field__label"[^>]*@click="focusField"/)
  for (const tag of ['input', 'textarea']) assert.match(source, new RegExp('<' + tag + '\\b[^>]*:focus="focus"'))
  const script = source.slice(source.indexOf('const fieldFocused ='), source.indexOf('onScopeDispose(() =>')) +
    source.slice(source.indexOf('function focusField()'), source.indexOf('function togglePassword()'))
  const props = reactive({ focus:false, adjustPosition:true })
  const slots = {}
  const { outputText } = ts.transpileModule(glassScript(script, 'APP_HARMONY'), { compilerOptions:{ target:ts.ScriptTarget.ES2022 } })
  const { focus, focusField, setFieldFocused } = Function('props', 'slots', 'ref', 'watch', 'inject', 'mobileFieldFocusReporter',
    outputText + '\nreturn { focus, focusField, setFieldFocused }')(props, slots, ref, watch, () => undefined, null)
  props.focus = true
  await nextTick()
  assert.equal(focus.value, true)
  setFieldFocused(false)
  for (const [target, key] of [[props, 'disabled'], [props, 'readonly'], [slots, 'default']]) {
    target[key] = true
    focusField()
    assert.equal(focus.value, false)
    delete target[key]
  }
  for (let tap = 0; tap < 2; tap++) {
    focusField()
    assert.equal(focus.value, true)
    setFieldFocused(true)
    setFieldFocused(false)
    assert.equal(focus.value, false)
  }
})

test('two-line glass selects include the 10px H5 frame padding on the copy only', () => {
  const source = coreSource('components/MobilePickerTrigger.vue')
  const picker = componentCss('MobilePickerTrigger')
  const select = componentCss('MobileSelect')
  for (const target of ['APP_ANDROID', 'APP_HARMONY', 'H5', 'MP_WEIXIN']) {
    const native = target.startsWith('APP_')
    const flags = { [target]:true, APP:native, VUE3_VAPOR:native }
    const css = preprocess(picker, flags, { type:'css' })
    const layout = preprocess(select, flags, { type:'css' })
    const template = preprocess(source.split('<template>')[1], flags, { type:'html' })
    if (native) {
      assert.match(template, /value && secondaryLabel" class="mobile-picker-trigger__copy"\s+:class="\{ 'mobile-picker-trigger__copy--frost': frosted/)
      assert.match(css, /\.mobile-picker-trigger__copy--frost\s*\{[^}]*padding-top:\s*18px;[^}]*padding-bottom:\s*18px;/)
      assert.match(layout, /\.mobile-select__hint\s*\{[^}]*min-height:\s*24px;/)
    } else {
      assert.doesNotMatch(css, /mobile-picker-trigger__copy--frost/)
      assert.match(css, /\.mobile-picker-trigger__copy\s*\{[^}]*padding-top:\s*var\(--mobile-space-2, 8px\)/)
    }
  }
})

test('a glass value uses the 48px picker lens without the 52px two-part pill override', () => {
  const source = coreSource('components/MobileSelect.vue')
  const script = source.slice(source.indexOf('const triggerPill ='), source.indexOf('const glassSearch ='))
  const css = componentCss('MobilePickerTrigger')
  for (const target of ['APP_ANDROID','APP_HARMONY','H5','MP_WEIXIN']) {
    const native = target.startsWith('APP_')
    const flags = { [target]:true, APP:native, VUE3_VAPOR:native }
    const props = reactive({ pill:true })
    const glass = ref(true)
    const trigger = Function('props','glass','computed',
      preprocess(script, flags, { type:'js' }) + '\nreturn triggerPill')(props,glass,computed)
    assert.equal(trigger.value, !native)
    if (native) assert.match(preprocess(css, flags, { type:'css' }),
      /\.mobile-picker-trigger--frost\s*\{[^}]*min-height:\s*48px;[^}]*padding-left:\s*20px;/)
    props.disabled=true
    assert.equal(trigger.value, !native)
    delete props.disabled
    for (const key of ['inlineLabel','compact','iconOnly']) {
      props[key]=true
      assert.equal(trigger.value,true)
      delete props[key]
    }
    glass.value=false
    assert.equal(trigger.value,true)
    props.pill=false
    assert.equal(trigger.value,false)
  }
})

test('Vapor glass select uses the H5 arrow only on the ordinary picker', () => {
  const source = coreSource('components/MobilePickerTrigger.vue')
  const css = componentCss('MobilePickerTrigger')
  const script = source.split('</script>')[0]
  assert.doesNotMatch(glassScript(script, 'H5'), /pickerArrow/)
  for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
    const native = glassScript(script, target)
    const body = native.slice(native.indexOf('const pickerArrowFailed'), native.indexOf('function activate()'))
    const props = reactive({})
    const glass = ref(true)
    const palette = ref({ '--mobile-workspace-ink':'#181b22' })
    const { pickerArrow, pickerArrowFailed } = Function('props', 'glass', 'pickerPalette', 'ref', 'computed', 'strokeImage',
      body + '\nreturn { pickerArrow, pickerArrowFailed }')(props, glass, palette, ref, computed, (...args) => args)
    assert.deepEqual(pickerArrow.value, ['m6 9 6 6 6-6', '#181b22', 2])
    props.disabled = true
    assert.deepEqual(pickerArrow.value, ['m6 9 6 6 6-6', '#181b22', 2])
    delete props.disabled
    for (const key of ['compact', 'iconOnly', 'inlineLabel', 'trailingAction', 'indicator']) {
      props[key] = key === 'indicator' ? 'schedule' : true
      assert.equal(pickerArrow.value, '', key)
      delete props[key]
    }
    glass.value = false
    assert.equal(pickerArrow.value, '')
    glass.value = true
    palette.value['--mobile-workspace-ink'] = '#fff'
    assert.deepEqual(pickerArrow.value, ['m6 9 6 6 6-6', '#fff', 2])
    pickerArrowFailed.value = true
    assert.equal(pickerArrow.value, '')
    const style = preprocess(css, { APP:true, [target]:true, VUE3_VAPOR:true }, { type:'css' })
    assert.match(style, /\.mobile-picker-trigger__glass-arrow\s*\{[^}]*width: 16px;[^}]*height: 16px;[^}]*flex-shrink: 0;[^}]*opacity: 0?\.6;/)
  }
})

test('a disabled glass picker keeps its geometry and rim but ignores activation', () => {
  const source = coreSource('components/MobilePickerTrigger.vue')
  for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
    const flags = { [target]:true, APP:true, VUE3_VAPOR:true }
    const script = glassScript(source.split('</script>')[0], target)
    const props = reactive({ disabled:true })
    const glass = ref(true)
    const clicks = []
    const code = script.slice(script.indexOf('const frosted ='), script.indexOf('const pickerFrame ='))
      + script.slice(script.indexOf('function activate()'))
    const { frosted, activate } = Function('computed','props','glass','emit',
      code + '\nreturn { frosted, activate }')(computed, props, glass, event => clicks.push(event))
    assert.equal(frosted.value, true)
    activate()
    assert.deepEqual(clicks, [])
    props.disabled = false
    assert.equal(frosted.value, true)
    activate()
    assert.deepEqual(clicks, ['click'])
    for (const key of ['iconOnly', 'compact']) {
      props[key] = true
      assert.equal(frosted.value, false)
      delete props[key]
    }
    glass.value = false
    assert.equal(frosted.value, false)
    const css = preprocess(componentCss('MobilePickerTrigger'), flags, {type:'css'})
    assert.match(css, /\.mobile-picker-trigger--dimmed\s*\{\s*opacity:\s*0?\.4;/)
    assert.match(source, /<MobileGlassRim v-if="frosted" field action frost/)
    assert.match(source, /'mobile-picker-trigger--dimmed': disabled && frosted/)
  }
})

test('ordinary light Vapor selects rest on the same shadow as the H5 glass surface', () => {
  const source = coreSource('components/MobilePickerTrigger.vue')
  const script = source.split('</script>')[0]
  assert.doesNotMatch(glassScript(script, 'H5'), /pickerFrame|hybridActionShadow/)
  assert.match(source, /class="mobile-picker-trigger" :style="pickerFrame"/)
  for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
    const native = glassScript(script, target)
    const body = native.slice(native.indexOf('const pickerFrame'), native.indexOf('const equalColumnGap'))
    const props = reactive({})
    const glass = ref(true)
    const palette = ref({ '--mobile-glass-track': '#eee' })
    const error = ref(false)
    const frame = Function('props', 'glass', 'pickerPalette', 'isInvalid', 'computed', 'hybridActionShadow',
      body + '\nreturn pickerFrame')(props, glass, palette, error, computed, 'glass-shadow')
    assert.deepEqual(frame.value, { boxShadow: 'glass-shadow' })
    for (const name of ['disabled', 'iconOnly', 'trailingAction', 'compact', 'indicator']) {
      props[name] = name === 'indicator' ? 'time' : true
      assert.equal(frame.value, undefined, name)
      delete props[name]
    }
    props.inlineLabel = true
    assert.deepEqual(frame.value, { minHeight: '52px', paddingLeft: '16px' })
    props.inlineLabel = false
    glass.value = false
    assert.equal(frame.value, undefined)
    glass.value = true
    error.value = true
    assert.equal(frame.value, undefined)
    error.value = false
    palette.value['--mobile-glass-track'] = '#34353b'
    assert.equal(frame.value, undefined)
  }
})

test('paired native pickers can use the gap next to the arrow for a short unit label', () => {
  const source = coreSource('components/MobilePickerTrigger.vue')
  const row = coreSource('components/MobileControlRow.vue')
  const expression = source.match(/class="mobile-picker-trigger__glass-arrow"\s+:style="([^"]+)"/)[1]
  const style = Function('equalColumnGap', 'return ' + expression)
  for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
    const script = glassScript(row.split('</script>')[0], target)
    const provide = script.match(/provide\('mobile-equal-column-gap',[\s\S]*?undefined\)/)[0]
    let gap
    const props = { hasAction:true, fieldGrow:1, actionGrow:1, fieldBasis:128, actionBasis:128, gap:12 }
    Function('provide', 'props', provide)((key, read) => { gap = read }, props)
    assert.deepEqual(style(gap), { marginLeft: '0px' })
    props.actionGrow = 2
    assert.equal(style(gap), undefined)
  }
  assert.doesNotMatch(glassScript(row.split('</script>')[0], 'H5'), /mobile-equal-column-gap/)
  assert.equal(style(() => undefined), undefined)
})

test('only single-line Vapor verification fields use the lighter authentication fill', () => {
  const source = coreSource('components/MobileField.vue')
  const script = source.slice(source.indexOf('const inputWrapState ='), source.indexOf('const inputTextStyle ='))
  const name = 'mobile-field__input-wrap--auth'
  for (const target of ['APP_ANDROID', 'APP_HARMONY', 'H5']) {
    const state = glassScript(script, target)
    const props = reactive({ authSupport: true })
    const glassFrame = ref(true)
    const wrap = Function('props', 'computed', 'glassFrame', 'slots', 'canClear', 'offersClear', 'solidSurface',
      state + '\nreturn inputWrapState')(props, computed, glassFrame, {}, ref(false), ref(false), ref(false))
    if (target === 'H5') {
      assert.equal(name in wrap.value, false)
      continue
    }
    const css = preprocess(componentCss('MobileField'), {
      APP: true, APP_HARMONY: target === 'APP_HARMONY', APP_ANDROID: target === 'APP_ANDROID', VUE3_VAPOR: true
    }, { type: 'css' })
    assert.match(css, /\.mobile-field__input-wrap--auth\s*\{\s*background-color: var\(--mobile-glass-auth-field-fill,/)
    assert.equal(wrap.value[name], true)
    props.authSupport = false
    assert.equal(wrap.value[name], false)
    props.authSupport = true
    props.multiline = true
    assert.equal(wrap.value[name], false)
    props.multiline = false
    glassFrame.value = false
    assert.equal(wrap.value[name], false)
  }
})

test('Vapor multiline editors and prompts follow the field font without taking over frame sizing', () => {
  const field = coreSource('components/MobileField.vue')
  const source = field.slice(field.indexOf('const inputTextStyle ='), field.indexOf('const labelFor ='))
  assert.match(field, /<textarea\b[^>]*:style="textareaControlStyle"[^>]*:placeholder-style="placeholderStyle"/)
  assert.match(field, /<text v-if="!model && placeholder" class="mobile-field__textarea-placeholder"[^>]*:style="placeholderStyle"/)
  for (const target of ['APP_ANDROID', 'APP_HARMONY', 'H5', 'MP_WEIXIN']) {
    const script = target === 'MP_WEIXIN'
      ? preprocess(source, { APP:false, APP_HARMONY:false, VUE3_VAPOR:false, MP_WEIXIN:true }, { type:'js' })
      : glassScript(source, target)
    const { outputText } = ts.transpileModule(script, { compilerOptions:{ target:ts.ScriptTarget.ES2022 } })
    const setup = Function('props', 'computed', 'nativeInsets', '__MOBILE_TMS_SC__', 'glass',
      outputText + '\nreturn { inputTextStyle, placeholderStyle, textareaControlStyle, textareaWrapStyle, textareaPlaceholder }')
    const props = reactive({ multiline:true, multilineRows:3, placeholder:'第一行\n第二行' })
    if (target === 'H5' || target === 'MP_WEIXIN') {
      const view = setup(props, computed)
      assert.equal(view.placeholderStyle.value, undefined)
      assert.equal(view.textareaPlaceholder.value, props.placeholder)
      assert.equal(view.textareaWrapStyle.value, undefined)
      assert.equal(view.textareaControlStyle.value.height, 'max(100px, calc(4.2em + 22px))')
      assert.equal(view.textareaControlStyle.value.fontFamily, undefined)
      continue
    }
    for (const weights of [null, [400, 500, 700]]) {
      const palette = ref({ '--mobile-type-input':'20px', '--mobile-workspace-muted':'#556677' })
      const glass = ref(true)
      const view = setup(props, computed, palette, weights, glass)
      props.plain = false
      props.multilineRows = undefined
      assert.equal(view.textareaWrapStyle.value.height, 'var(--mobile-field-grouped-textarea-height, 132px)')
      palette.value['--mobile-type-input'] = '15px'
      assert.equal(view.textareaWrapStyle.value.height, 'var(--mobile-field-grouped-textarea-height, 109.6px)')
      props.multilineRows = 2
      props.multilineMinHeight = 68
      assert.equal(view.textareaWrapStyle.value.height, '68px')
      if (target === 'APP_ANDROID') {
        assert.equal(view.textareaControlStyle.value.paddingTop, '5px')
        assert.equal(view.textareaControlStyle.value.paddingBottom, '5px')
      }
      props.multilineRows = undefined
      props.multilineMinHeight = undefined
      glass.value = false
      assert.equal(view.textareaWrapStyle.value.height, 'var(--mobile-field-grouped-textarea-height, 100px)')
      palette.value['--mobile-type-input'] = '20px'
      props.multilineRows = 3
      glass.value = true
      const fallback = weights ? 'TmsSC400' : 'sans-serif'
      for (const plain of [false, true]) {
        props.plain = plain
        for (const choice of [undefined, 'serif', 'monospace', undefined]) {
          palette.value['--mobile-display-family'] = choice
          const fontFamily = choice || fallback
          assert.deepEqual(view.textareaControlStyle.value, { fontFamily })
          assert.equal(view.inputTextStyle.value.fontFamily, fontFamily)
          assert.equal(view.placeholderStyle.value, 'color:#556677;font-size:20px;font-family:' + fontFamily + ';')
          assert.equal(view.textareaPlaceholder.value, target === 'APP_HARMONY' ? '' : props.placeholder)
          assert.equal(view.textareaWrapStyle.value.height, target === 'APP_ANDROID' && !plain ? '127px' : '106px')
          assert.equal(view.textareaWrapStyle.value.overflow, plain ? 'hidden' : undefined)
        }
      }
      palette.value['--mobile-display-family'] = 'serif'
      props.password = true
      assert.equal(view.inputTextStyle.value.fontFamily, fallback)
      assert.equal(view.placeholderStyle.value, 'color:#556677;font-size:20px;')
      props.password = false
    }
  }
})

test('the assistant fades only its resting glass face and preserves the active and stop buttons', () => {
  const composer = coreSource('components/MobileAssistantComposer.vue')
  const script = composer.slice(composer.indexOf('const sendDisabled ='), composer.indexOf('const rows ='))
  const styles = composer.match(/<style scoped>([\s\S]+?)<\/style>/)[1]
  assert.match(composer, /:disabled="sendDisabled"/)
  assert.match(composer, /v-if="glass && sendDisabled" class="send-rest" aria-hidden="true"/)
  assert.match(composer, /:glass-material="sendMaterial"/)
  for (const platform of ['APP_ANDROID', 'APP_HARMONY', 'H5']) {
    const app = platform !== 'H5'
    const { outputText } = ts.transpileModule(glassScript(script, platform),
      { compilerOptions: { target: ts.ScriptTarget.ES2022 } })
    const mount = Function('question', 'props', 'glass', 'computed', 'inject', 'systemInsetsKey', outputText +
      '\nreturn { sendDisabled, sendMaterial, composerStyle }')
    const question = ref('  '), props = reactive({ busy: false }), glass = ref(true)
    const palette = ref({ '--mobile-workspace-accent': '#5146ce', '--mobile-workspace-surface': '#ffffff' })
    const view = mount(question, props, glass, computed, () => palette, Symbol())
    assert.equal(view.sendDisabled.value, true)
    assert.equal(view.sendMaterial.value, app ? undefined : 'tinted')
    const css = preprocess(styles, { APP: app, [platform]: true, VUE3_VAPOR: true }, { type: 'css' })
    assert.match(css, /\.send\.mobile-action\s*\{[^}]*width: 44px; height: 44px;/)
    if (app) {
      assert.match(css, /\.send-rest\s*\{[^}]*top: 0; left: 0; right: 0; bottom: 0;[^}]*opacity: \.4; pointer-events: none;/)
      assert.match(css, /\.send-face--glass\s*\{\s*background-color: transparent;/)
      assert.match(view.composerStyle.value.backgroundImage, /rgba\(81,70,206,0\.06\)/)
      palette.value = { '--mobile-workspace-accent': '#4bc6b0', '--mobile-workspace-surface': '#222222' }
      assert.equal(view.composerStyle.value.backgroundColor, '#222222')
      assert.match(view.composerStyle.value.backgroundImage, /rgba\(75,198,176,0\.06\)/)
    } else {
      assert.equal(view.composerStyle.value, undefined)
      assert.doesNotMatch(css, /\.send-rest\s*\{/)
    }
    for (const draft of ['一', '一\n二\n三']) {
      question.value = draft
      assert.equal(view.sendDisabled.value, false)
      assert.equal(view.sendMaterial.value, 'tinted')
    }
    question.value = ''
    props.busy = true
    assert.equal(view.sendDisabled.value, false)
    assert.equal(view.sendMaterial.value, 'tinted')
    props.busy = false
    glass.value = false
    assert.equal(view.sendDisabled.value, true)
    assert.equal(view.sendMaterial.value, 'tinted')
    assert.equal(view.composerStyle.value, undefined)
  }
})

test('Harmony uses the same first line for the assistant caret, draft and empty prompt', () => {
  const component = name => coreSource('components/' + name + '.vue')
  const field = component('MobileField')
  assert.match(component('MobileAssistantComposer'), /plain multiline centered-multiline no-bottom-space/)
  const input = component('MobileAssistantComposer').match(/<style scoped>([\s\S]+?)<\/style>/)[1]
  for (const target of ['APP_HARMONY', 'APP_ANDROID', 'H5']) {
    const css = preprocess(input, { APP:target!=='H5', [target]:true, VUE3_VAPOR:true }, { type:'css' })
    const inset = css.match(/--mobile-field-plain-inset:\s*([\d.]+)px/)
    assert.equal(Number(inset?.[1] ?? 0), target==='APP_HARMONY' ? 0 : 11)
  }
  assert.match(field, /'mobile-field__control--centered': props\.multiline && props\.plain && props\.centeredMultiline/)
  assert.match(field, /\.mobile-field__control--centered\s*\{\s*caret-color: var\(--mobile-workspace-ink, #172033\)/)
  assert.match(field, /\.mobile-field__control--textarea\.mobile-field__control--centered\s*\{\s*padding-top: 0;\s*padding-bottom: 0;/)
  assert.match(field, /:style="textareaWrapStyle" @click="focusEditorFrame"/)
  assert.match(field, /\.mobile-field__textarea-wrap--centered\s*\{[^}]*justify-content: center/)
  const source = field.slice(field.indexOf('const inputTextStyle ='), field.indexOf('const labelFor ='))
  for (const os of ['APP_HARMONY', 'APP_ANDROID']) {
    const {outputText} = ts.transpileModule(glassScript(source, os), {compilerOptions:{target:ts.ScriptTarget.ES2022}})
    const setup = Function('props','computed','nativeInsets','__MOBILE_TMS_SC__', outputText +
      '\nreturn { textareaControlStyle, textareaWrapStyle, placeholderStyle }')
    const props = reactive({ plain:true, multiline:true, centeredMultiline:true, multilineMinHeight:44, multilineRows:1 })
    const palette = ref({ '--mobile-type-input':'16px', '--mobile-display-family':'TmsSC400' })
    const view = setup(props,computed,palette,true)
    for (const size of [14,16,18,20,24]) {
      palette.value['--mobile-type-input'] = size + 'px'
      for (const rows of [1,2,3,1]) {
        props.multilineRows = rows
        const frame = parseFloat(view.textareaWrapStyle.value.height)
        const editor = view.textareaControlStyle.value
        assert.ok(frame >= 44)
        if (os === 'APP_ANDROID') {
          assert.deepEqual(editor,{fontFamily:'TmsSC400'})
          continue
        }
        assert.equal(editor.paddingTop,'0px')
        assert.equal(editor.paddingBottom,'0px')
        const height = parseFloat(editor.height)
        const leading = parseFloat(editor.lineHeight)
        assert.ok(Number.isInteger(height) && height >= leading * rows && height < leading * rows + 1)
        const prompt = view.placeholderStyle.value
        const top = parseFloat(prompt.match(/;top:([.\d]+)px;/)[1])
        assert.ok(Math.abs(top * 2 + height - frame) < .01)
        assert.ok(prompt.includes('line-height:' + editor.lineHeight + ';'))
        assert.ok(prompt.includes('font-size:' + editor.fontSize + ';'))
      }
    }
  }
})

test('assistant shortcuts use the same clear group on both Vapor targets and H5', () => {
  const file = coreSource('components/MobileAssistantShortcuts.vue')
  for(const target of ['H5','APP_ANDROID','APP_HARMONY']){
    const script = glassScript(file.split('</script>')[0],target)
    assert.match(script,/import MobileGlassButtonGroup/)
    assert.match(script,/pressed:props.selected/)
    assert.match(script,/disabled:props.disabled/)
    assert.doesNotMatch(script,/import MobileInlineLabel/)
  }
})

test('Harmony separates the 48px clear lens from the input without moving the touch target', () => {
  const source = coreSource('components/MobileField.vue')
  const script = source.split('</script>')[0]
  const native = glassScript(script, 'APP_HARMONY')
  const body = native.slice(native.indexOf('const offersClear ='), native.indexOf('const inputVersion =')) +
    native.slice(native.indexOf('const glassFrame ='), native.indexOf('const glassError ='))
  const props = reactive({ nativeFormLayout:true })
  const slots = reactive({})
  const model = ref('')
  const glass = ref(true)
  const split = Function('props', 'slots', 'model', 'glass', 'authGlass', 'computed',
    body + '\nreturn splitClear')(props, slots, model, glass, ref(false), computed)
  assert.equal(split.value, false)
  model.value = 0
  assert.equal(split.value, true)
  for (const [key, value] of Object.entries({ nativeFormLayout:false, clearable:false, disabled:true, multiline:true,
    readonly:true, password:true, plain:true, authSupport:true, glassClearPlate:true, error:'请填写昵称' })) {
    const previous = props[key]
    props[key] = value
    assert.equal(split.value, false, key)
    props[key] = previous
    assert.equal(split.value, true)
  }
  props.clearable = true
  slots.suffix = () => {}
  assert.equal(split.value, false)
  delete slots.suffix
  glass.value = false
  assert.equal(split.value, false)
  glass.value = true
  model.value = ''
  assert.equal(split.value, false)
  const style = preprocess(componentCss('MobileField'), { APP:true, APP_HARMONY:true, VUE3_VAPOR:true }, { type:'css' })
  assert.match(style, /\.mobile-field__split\s*\{[^}]*position: absolute;[^}]*pointer-events: none;/)
  assert.match(style, /\.mobile-field__split-body\s*\{[^}]*right: 60px;/)
  assert.match(style, /\.mobile-field__split-drop\s*\{[^}]*width: 48px;/)
  assert.match(style, /\.mobile-field__clear\.mobile-action\s*\{[^}]*width: 48px;[^}]*min-height: 44px;/)
})

test('appearance values reserve room for their labels and reset action on Vapor', () => {
  const parts = ['MobileThemePicker', 'MobilePickerTrigger', 'MobileAppearanceSettings'].map(componentCss)
  const css = platform => parts.map(part => preprocess(part, platform, { type: 'css' })).join('\n')
  for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
    const native = css({ APP: true, [target]: true, VUE3_VAPOR: true })
    assert.doesNotMatch(native, /max-width:\s*\d+%/)
    assert.match(native, /\.theme-picker__current\s*\{[^}]*\bwidth:\s*48%/)
    assert.match(native, /\.mobile-picker-trigger__current\s*\{[^}]*\bwidth:\s*60%/)
    assert.doesNotMatch(native, /\.theme-picker__palette\s+\.theme-picker__choice/)
    assert.match(native, /\.theme-picker__choice\.mobile-row\.mobile-action\s*\{[^}]*min-width:\s*44px/)
    assert.doesNotMatch(native, /\.mobile-appearance-settings[^{}]*\{[^}]*\bgap:/)
  }
  const web = css({ H5: true })
  assert.match(web, /max-width:\s*48%/)
  assert.match(web, /max-width:\s*60%/)
  assert.match(web, /\.theme-picker__palette\s+\.theme-picker__choice/)
})

test('the tree selector includes both vertical insets in its web touch target', () => {
  const css = componentCss('MobileTreeWorkspace')
  for (const target of ['APP_ANDROID', 'APP_IOS', 'APP_HARMONY', 'H5', 'MP_WEIXIN']) {
    const native = target.startsWith('APP_')
    const output = preprocess(css, { [target]: true, APP: native, VUE3_VAPOR: native }, { type: 'css' })
    const rules = [...output.matchAll(/\.tree-workspace__open\.mobile-action\s*\{([^}]+)\}/g)]
    const declarations = rules.map(match => match[1]).join('\n')
    const minimum = [...declarations.matchAll(/min-height:\s*([^;]+);/g)].at(-1)?.[1]
    assert.match(declarations, /padding: var\(--mobile-space-3\);/)
    if (native) assert.equal(parseFloat(minimum) + 2 * 12, 44, target)
    else assert.equal(minimum, 'var(--mobile-touch-min, 44px)', target)
    assert.doesNotMatch(declarations, /(^|\s)height:/, 'long paths must still wrap')
  }
})

test('account service groups use heading spacing without an extra trailing section gap', () => {
  const css = componentCss('MobileAccountOverview')
  const native = preprocess(css, { APP: true, APP_ANDROID: true, VUE3_VAPOR: true }, { type: 'css' })
  assert.match(native, /\.mobile-account-overview\s*\{[^}]*--mobile-group-section-gap:\s*0px;/)
  assert.match(native, /\.mobile-account-overview__section\s*\{[^}]*margin-top:\s*var\(--mobile-business-account-stack\);/)
  assert.doesNotMatch(preprocess(css, { H5: true, APP: false, VUE3_VAPOR: false }, { type: 'css' }), /--mobile-group-section-gap:/)
})

function componentCss(name) {
  const url = pathToFileURL(coreSourcePath('components/' + name + '.vue'))
  const style = readFileSync(url, 'utf8').match(/<style\b[^>]*>([\s\S]*?)<\/style>/)
  assert.ok(style, name + ' is missing its component styles')
  const loadPaths = [fileURLToPath(new URL('../../node_modules/', import.meta.url))]
  return compileString(style[1], { url, loadPaths, quietDeps: true, silenceDeprecations: ['if-function'] }).css
}

function radius(css, name) {
  const blocks = css.split('.' + name + ' {').slice(1).map(block => block.split('}')[0])
  const value = blocks.map(block => block.match(/border-radius: ([\d.]+)px/)?.[1]).find(Boolean)
  assert.ok(value, name + ' is missing a radius')
  return Number(value)
}

test('native glass login, input and textarea retain their material without painting a second focus border', () => {
  const login = componentCss('MobileLogin')
  const field = componentCss('MobileField')
  const single = radius(field, 'mobile-field__input-wrap--frost')
  const multi = radius(field, 'mobile-field__textarea-wrap--frost')
  assert.equal(single, 24)
  assert.equal(radius(login, 'login-wb-lens'), single)
  assert.ok(multi < single)
  assert.doesNotMatch(field, /\.mobile-field__focus-ring|\.mobile-field__control--focused/)
  assert.doesNotMatch(login, /\.login-form__field--focused|\.login-wb-field-focused/)
  assert.match(field, /\.mobile-field__control--error[^}]*border-color:/)
  assert.match(field, /\.mobile-field__clear\.mobile-action:focus-visible[^}]*outline:/)
  assert.match(login, /\.login-wb-lens \{[^}]*border-color: var\(--mobile-glass-field-edge, var\(--mobile-glass-panel-edge, var\(--mobile-workspace-line,[^}]*height: 48px;/)
})

test('Android and Harmony render the 2px validation outline outside only the single-line glass frame', () => {
  for (const name of ['MobileField', 'MobileLogin']) {
    const source = coreSource('components/' + name + '.vue')
    const template = source.slice(source.indexOf('<template>'), source.lastIndexOf('</template>'))
    const css = componentCss(name)
    for (const flags of [{ H5: true }, { APP: true, APP_ANDROID: true, VUE3_VAPOR: false }, { MP_WEIXIN: true }]) {
      assert.doesNotMatch(preprocess(template, flags, { type: 'html' }), /__error-outline/)
      assert.doesNotMatch(preprocess(css, flags, { type: 'css' }), /__error-outline/)
    }
    for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
      const flags = { APP: true, [target]: true, VUE3_VAPOR: true }
      const html = preprocess(template, flags, { type: 'html' })
      const native = preprocess(css, flags, { type: 'css' })
      const ring = native.match(/__error-outline\s*\{([^}]+)\}/)?.[1] ?? ''
      assert.match(ring, /position: absolute/)
      assert.match(ring, /pointer-events: none/)
      assert.match(ring, /border: 2px solid var\(--mobile-field-error,/)
      assert.match(ring, /border-radius: 26px/)
      for (const side of ['top', 'right', 'bottom', 'left']) assert.ok(ring.includes(side + ': -3px'))
      const conditions = [...html.matchAll(/<view v-if="([^"]+)" class="[^"]+__error-outline" aria-hidden="true"/g)].map(match => match[1])
      if (name === 'MobileField') {
        assert.deepEqual(conditions, ['glassFrame && error'])
        assert.ok(html.indexOf('__error-outline') > html.indexOf('mobile-field__input-wrap--single'))
        assert.match(native, /\.mobile-field__input-wrap--frost\.mobile-field__input-wrap--error\s*\{\s*border-color: transparent;/)
      } else {
        assert.deepEqual(conditions, ['isWorkbench && glass && accountError', 'isWorkbench && glass && passwordError'])
        assert.ok(html.indexOf('__error-outline') < html.indexOf('login-account-clear'))
        assert.match(native, /\.login-wb-lens\.login-wb-field-error\s*\{[^}]*border-color: transparent;/)
      }
    }
  }
})

test('Vapor paired fields keep the glass shadow visible across both columns', () => {
  const row = componentCss('MobileControlRow')
  for (const harmony of [true, false]) {
    const css = preprocess(row, { APP:true, VUE3_VAPOR:true, APP_HARMONY:harmony, APP_ANDROID:!harmony }, { type:'css' })
    assert.match(css, /\.mobile-control-row,\s*\.mobile-control-row__flow,\s*\.mobile-control-row__column\s*\{\s*overflow:\s*visible;/)
  }
})

test('Vapor auth checkboxes can paint past their shared left edge without moving the tap target', () => {
  const native = (css, harmony = true) => preprocess(css, {
    APP: true, VUE3_VAPOR: true, APP_HARMONY: harmony, APP_ANDROID: !harmony,
  }, { type: 'css' })
  const checkbox = componentCss('MobileCheckbox')
  const row = /\.mobile-checkbox\s*\{\s*overflow:\s*visible;\s*\}/
  assert.match(native(checkbox), row)
  assert.match(native(checkbox, false), row)
  assert.match(native(checkbox), /\.mobile-checkbox__native-host\s*\{[^}]*overflow:\s*visible/)
  assert.match(native(checkbox), /\.mobile-checkbox__canvas\s*\{[^}]*pointer-events:\s*none/)
  const login = native(componentCss('MobileLogin'))
  assert.match(login, /\.login-wb-form,\s*\.login-wb-options,\s*\.login-wb-remember\s*\{\s*overflow:\s*visible;\s*\}/)
  const register = componentCss('MobileRegistrationForm')
  assert.match(native(register), /\.registration,\s*\.registration__form,\s*\.registration__consent\s*\{\s*overflow:\s*visible;\s*\}/)
})

test('Vapor glass uses the dark-aware shell material without overriding the primary ink', () => {
  const field = componentCss('MobileField')
  const action = componentCss('MobileAction')
  for (const frame of ['mobile-field__input-wrap--frost', 'mobile-field__textarea-wrap--frost']) {
    const rule = field.split('.' + frame + ' {')[1].split('}')[0]
    assert.match(rule, /--mobile-glass-field-fill, var\(--mobile-glass-panel-fill/)
    assert.match(rule, /--mobile-glass-field-edge, var\(--mobile-glass-panel-edge/)
  }
  const lens = action.split('.mobile-action--lens {')[1].split('}')[0]
  assert.match(lens, /box-shadow:/)
  assert.match(lens, /border-width: 0;/, 'the inner rim must not increase native button height')
  assert.doesNotMatch(lens, /(^|\n)\s*(color|background-color):/)
})

test('appearance rows share the group lens while standalone skin cards retain selection', () => {
  const loadPaths = [...coreStylePaths(), fileURLToPath(new URL('../../node_modules/', import.meta.url))]
  const css = compileString("@use 'glass-controls' as glass; @include glass.controls('.mobile-page', 'mobile');", {
    loadPaths, quietDeps: true, silenceDeprecations: ['if-function']
  }).css
  const selector = css.match(/--mobile-glass-cards:\s*([^;]+)/)?.[1] || ''
  assert.match(selector, /\.theme-picker__choice/)
  assert.match(selector, /:where\(\.workspace-hub\) \.mobile-load-error--panel/)
  const custom = compileString("@use 'glass-controls' as glass; @include glass.controls('.example-page', 'mobile', $glass-error-panels: true);", {
    loadPaths, quietDeps: true, silenceDeprecations: ['if-function']
  }).css
  assert.match(custom, /:where\(\.example-page\) \.mobile-load-error--panel/)
  assert.match(selector, /:not\([^)]*\.mobile-group\s*>\s*\.mobile-row/)
  assert.match(css, /\.theme-picker__choice\.mobile-action:not\(\.mobile-row\)\.theme-picker__choice--selected/)
  const alpha = Number(css.match(/--mobile-glass-card-edge-alpha:\s*([\d.]+)/)?.[1])
  assert.ok(alpha > 0 && alpha <= .16, 'dark business surfaces need a subtle edge')
})

test('native multi-choice sheets give text nodes their own theme colors', () => {
  const css = componentCss('MobileMultiChoice')
  for (const [part, token] of [['name', 'ink'], ['add-label', 'accent'], ['hint', 'muted']]) {
    const rule = css.split('.mobile-multi-choice__' + part + ' {').at(-1).split('}')[0]
    assert.ok(rule.includes('color: var(--mobile-workspace-' + token + ','), part + ' must not rely on button color inheritance')
  }
})

test('stacked form rows keep one 12px gap, including the date input with a calendar sibling', () => {
  const css = compileString("@use 'workspace'; @include workspace.apply();", {
    loadPaths: coreStylePaths(), quietDeps: true, silenceDeprecations: ['if-function']
  }).css
  const source = coreSource('components/MobileDateField.vue')
  for (const target of ['APP_ANDROID', 'APP_HARMONY', 'H5', 'MP_WEIXIN']) {
    const native = target.startsWith('APP_')
    const flags = { [target]:true, APP:native, VUE3_VAPOR:native }
    const style = preprocess(css, flags, {type:'css'})
    const stack = style.match(/\.mobile-form-stack\s*\{([^}]+)\}/)[1]
    if (native) {
      assert.match(stack, /--mobile-stack-gap:\s*12px/)
      assert.match(style, /\.mobile-stack-item\s*\{[^}]*margin-top:\s*var\(--mobile-stack-gap,/)
      assert.doesNotMatch(stack, /\s+gap:/)
    } else {
      assert.match(stack, /\s+gap:\s*var\(--mobile-space-3, 12px\)/)
      assert.doesNotMatch(stack, /--mobile-stack-gap:/)
    }
    const markup = preprocess(source.split('<template>')[1], flags, {type:'html'})
    assert.match(markup, /<MobileField\b[^>]*:class="\$attrs.class"/)
    assert.doesNotMatch(markup, /<MobileCalendarDate\b[^>]*\$attrs/)
  }
})

test('editable date, comment and conversation fields do not draw an extra focus frame', () => {
  const input = componentCss('MobileDateField')
  assert.doesNotMatch(input, /\.mobile-date__frame--focus/)
  const source = coreSource('components/MobileDateField.vue')
  assert.match(source, /<MobileField\b[^>]*:error="error"/)
  assert.match(source, /<template #suffix>/)
  assert.doesNotMatch(source, /<input\b|mobile-date__frame/)
  assert.match(componentCss('MobileField'), /\.mobile-field__control--error[^}]*border-color:/)
  assert.match(input, /\.mobile-date__action:focus-visible/)
  assert.doesNotMatch(componentCss('MobileCommentComposer'), /\.mobile-comment-composer__focus-ring|\.mobile-comment-composer:focus-within/)
  assert.doesNotMatch(componentCss('MobileConversation'), /\.conversation__composer(?:--focused|:focus-within)/)
  assert.doesNotMatch(componentCss('MobileAssistantComposer'), /\.composer:focus-within/)
})

test('a delayed Android glass lookup does not retain the proxy of a page being released', () => {
  const tracks = coreSource('native-glass-tracks.ts')
  const part = tracks.slice(tracks.indexOf('type Surface ='), tracks.indexOf('export function trackLight'))
  for (const target of ['APP_ANDROID','APP_HARMONY']) {
    const api = {}
    const code = ts.transpileModule(glassScript(part, target), {
      compilerOptions: { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 }
    }).outputText
    let request
    Function('exports','uni', code)(api, { createCanvasContextAsync(value) { request = value } })
    const owner = {}
    let ready
    api.openTrackCanvas('glass-rim-42', owner, context => { ready = context }, false)
    assert.equal(request.id, 'glass-rim-42')
    if (target === 'APP_ANDROID') assert.ok(!Object.hasOwn(request, 'component'))
    else assert.equal(request.component, owner)
    const ctx = {}
    request.success({ getContext: kind => kind === '2d' && ctx })
    assert.equal(ready, ctx)
  }
})
