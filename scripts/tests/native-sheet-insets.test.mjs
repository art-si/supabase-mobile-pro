import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computed, effectScope, nextTick, onScopeDispose, reactive, ref, watch } from 'vue'
import ts from 'typescript'
import { glassScript } from './glass-platform.mjs'

const sheet = coreSource('components/MobileBottomSheet.vue')
const implementation = sheet.slice(sheet.indexOf('const nativeInsetHeading ='), sheet.indexOf('const nativePreferenceCloseStyle ='))
const heightCode = sheet.slice(sheet.indexOf('function stopHeight('), sheet.indexOf('const stops = useSheetStops'))
const plain = code => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText

test('Android Back dismisses a sheet keyboard before the sheet and ignores lower overlays', () => {
  const code = sheet.match(/onBackPress\(\(\) => \{[\s\S]*?\n\}\)/)[0]
  const register = Function('onBackPress', 'visible', 'handleOverlayBack', 'props', 'uni', 'close',
    plain(glassScript(code, 'APP_ANDROID')))
  let back, top = false
  const calls = [], visible = ref(true), props = reactive({ keyboardHeight: 251 })
  register(fn => { back = fn }, visible, dismiss => {
    if (!top) return false
    dismiss()
    return true
  }, props,
    { hideKeyboard: () => calls.push('keyboard') }, () => calls.push('sheet'))
  assert.equal(back(), false)
  assert.deepEqual(calls, [])
  top = true
  assert.equal(back(), true)
  assert.deepEqual(calls, ['keyboard'])
  props.keyboardHeight = 0
  assert.equal(back(), true)
  assert.deepEqual(calls, ['keyboard', 'sheet'])
  visible.value = false
  assert.equal(back(), false)
  assert.deepEqual(calls, ['keyboard', 'sheet'])
})

for (const platform of ['APP_HARMONY', 'APP_ANDROID']) {
  test(platform + ' keeps the picker search still while the keyboard is visible', () => {
    const code = sheet.slice(sheet.indexOf('const panelSize ='), sheet.indexOf('const bodyStyle ='))
    const render = Function('computed', 'props', 'systemInsets', 'bounds', 'glassDrawer', 'hasToolbar', 'sheetSnap',
      plain(glassScript(code, platform)) + '\nreturn panelSize')
    const props = reactive({ picker: true, contentInsets: true, glassControls: true, keyboardHeight: 313, bodyHeight: 364 })
    const frame = ref({ height: 490 })
    const tokens = ref({ '--mobile-safe-top': '35px', '--mobile-safe-bottom': '28px' })
    const glass = ref(true)
    const toolbar = ref(true)
    const snap = ref(.75)
    const size = render(computed, props, tokens, frame, glass, () => toolbar.value, snap)
    for (const rows of [364, 48, 0, 364]) {
      props.bodyHeight = rows
      assert.deepEqual(size.value, { maxHeight: '455px', height: '341.25px' })
    }
    toolbar.value = false
    assert.deepEqual(size.value, { maxHeight: '455px' })
    toolbar.value = true
    glass.value = false
    assert.deepEqual(size.value, { maxHeight: '455px' })
    glass.value = true
    props.picker = false
    assert.deepEqual(size.value, { maxHeight: '455px' })
    props.menuBackdrop = true
    props.hideFooter = true
    snap.value = .9
    assert.equal(size.value.height, '409.5px')
    snap.value = .6
    assert.equal(size.value.height, '273px')
    frame.value = { height: 251 }
    assert.equal(size.value.height, '196px')
    frame.value = { height: 203 }
    assert.equal(size.value.height, '168px')
  })
}

test('the native refresh header follows a pull, never the initial directory load', async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const code = sheet.slice(sheet.indexOf('const nativePulled ='), sheet.indexOf('// #ifdef', sheet.indexOf('const nativePulled =')))
  const bind = Function('visible', 'props', 'ref', 'watch', 'onScopeDispose', 'nativePullSettleMs', 'emit',
    plain(code) + '\nreturn { nativePulled, refreshFromPull }')
  const props = reactive({ refreshable: true, busy: false, refreshing: true })
  const visible = ref(true)
  const calls = []
  const { nativePulled, refreshFromPull } = scope.run(() =>
    bind(visible, props, ref, watch, onScopeDispose, 350, name => { calls.push(name); props.refreshing = true }))
  assert.match(sheet, /:refresher-triggered="nativePulled"/)
  assert.equal(nativePulled.value, false)
  props.refreshing = false
  await nextTick()
  refreshFromPull()
  refreshFromPull()
  await nextTick()
  assert.deepEqual(calls, ['refresh'])
  assert.equal(nativePulled.value, true)
  t.mock.timers.tick(500)
  assert.equal(nativePulled.value, true, 'a slow refresh outlives its minimum animation')
  props.refreshing = false
  await nextTick()
  assert.equal(nativePulled.value, false)
  refreshFromPull()
  props.refreshing = false
  await nextTick()
  t.mock.timers.tick(349)
  assert.equal(nativePulled.value, true, 'a synchronous cache hit still raises the header')
  t.mock.timers.tick(1)
  assert.equal(nativePulled.value, false)
  refreshFromPull()
  t.mock.timers.tick(200)
  visible.value = false
  visible.value = true
  await nextTick()
  assert.equal(nativePulled.value, false)
  props.refreshing = false
  refreshFromPull()
  props.refreshing = false
  t.mock.timers.tick(150)
  assert.equal(nativePulled.value, true, 'the previous presentation cannot end this pull')
  props.busy = true
  assert.equal(nativePulled.value, false)
  refreshFromPull()
  assert.equal(nativePulled.value, false)
  props.refreshable = false
  props.busy = false
  refreshFromPull()
  assert.equal(nativePulled.value, false)
  assert.equal(calls.length, 4)
})

function mount(platform, props = {}, heading = false) {
  const system = ref({})
  const form = ref(true)
  const nested = ref(false)
  const material = ref()
  const render = Function('computed', 'systemInsets', 'insetForm', 'nativeAnchor', 'nativePreferenceMaterial', 'insetDrawer', 'props',
    'hasHeading', 'fittedMenu', 'glassDrawer', 'parentSheet', 'preferenceDrawer',
    plain(glassScript(heightCode + implementation, platform)) + '\nreturn { style: nativePreferenceContentStyle, title: nativeSheetTitle, expanded: nativeInsetHeading, tint: nativeMenuTint }')
  return { form, material, system, nested, ...render(computed, system, form, ref(), material, form, props,
    () => heading, ref(false), ref(true), nested, ref(props.surfaceVariant === 'preferences')) }
}

test('a slotted header reserves just its control height, including during a submit', () => {
  for (const platform of ['APP_ANDROID', 'APP_HARMONY']) {
    const { style, title, system } = mount(platform, { contentInsets: true, initialSnap: .75 }, true)
    for (const height of [480, 712, 852]) {
      system.value = { '--mobile-window-height': height + 'px' }
      assert.equal(title.value, undefined)
      assert.equal(style.value['--sheet-heading-bottom'], '0px')
    }
  }
})

const listProps = { menuBackdrop: true, glassControls: true, hideFooter: true }
test('date, time and choice pickers share H5 insets with the renderer-specific material', () => {
  for (const stop of [{ fitHeight: 612 }, { fitHeight: 420 }, { initialSnap: .9 }, { initialSnap: .75 }]) {
    const props = { picker: true, contentInsets: true, ...stop }
    const { system, title, style, tint } = mount('APP_HARMONY', props)
    system.value = { '--mobile-window-width': '361px', '--mobile-window-height': '803px',
      '--mobile-safe-top': '35px', '--mobile-safe-bottom': '28px' }
    assert.equal(title.value.fontSize, '17.71px')
    assert.equal(style.value['--sheet-heading-right'], '20px')
    assert.equal(style.value['--sheet-heading-bottom'], '14px')
    assert.equal(style.value['--sheet-left'], '24px')
    assert.equal(style.value['--sheet-right'], '24px')
    assert.equal(style.value['--sheet-footer-bottom'], '18px')
    assert.equal(tint.value, '')
    assert.equal(mount('APP_HARMONY', { ...props, menuBackdrop: true }).tint.value, '')
    assert.equal(mount('APP_HARMONY', { ...props, contentInsets: false }).title.value, undefined)
    assert.equal(mount('APP_HARMONY', { ...props, compactTitle: true }).title.value, undefined)
    assert.equal(mount('APP_HARMONY', props, true).title.value, undefined)
    system.value['--mobile-window-height'] = '783px'
    assert.equal(style.value['--sheet-heading-bottom'], '6px')
    const android = mount('APP_ANDROID', props)
    android.system.value = system.value
    assert.deepEqual(android.title.value, title.value)
    assert.equal(android.style.value['--sheet-left'], '24px')
    assert.equal(android.style.value['--sheet-heading-bottom'], '6px')
    assert.equal(android.tint.value, 'rgba(255,255,255,.74)')
    android.nested.value = true
    assert.equal(android.tint.value, '')
    assert.equal(mount('APP_ANDROID', { ...props, compactTitle: true }).title.value, undefined)
    assert.equal(mount('APP_ANDROID', props, true).title.value, undefined)
  }
})

test('Harmony menu shade follows the moving edge and leaves the blur sample clear', () => {
  const mask = sheet.slice(sheet.indexOf('const nativeShade ='), sheet.indexOf('// #endif', sheet.indexOf('const nativeListShade =')))
  const run = Function('computed', 'systemInsets', 'nativeMenuTint', 'nativeInsetHeading', 'nativeAnchor', 'nativeRaised', 'pullShade', 'fluid',
    plain(mask) + '\nreturn nativeListShade')
  const system = ref({})
  const tint = ref('')
  const heading = ref(true)
  const raised = ref(true)
  const pull = ref({})
  const shade = run(computed, system, tint, heading, ref(null), raised, pull, true)
  assert.equal(shade.value, undefined)
  tint.value = 'rgba(255,255,255,.74)'
  assert.equal(shade.value, undefined)
  for (const [width, height, gutter] of [[361,803,0],[361,490,0],[780,721,102]]) {
    system.value = { '--mobile-window-width': width + 'px', '--mobile-window-height': height + 'px' }
    assert.equal(shade.value.top, -height + 'px')
    assert.equal(shade.value.borderTopWidth, height + 'px')
    assert.equal(shade.value.borderLeftWidth, gutter + 'px')
    assert.equal(shade.value.borderRightWidth, gutter + 'px')
    assert.equal(shade.value.left, -gutter + 'px')
    assert.equal(shade.value.right, -gutter + 'px')
    assert.equal(shade.value.opacity, 1)
  }
  heading.value = false
  assert.equal(shade.value.borderLeftWidth, '110px')
  pull.value = { opacity: .4 }
  assert.equal(shade.value.opacity, .4)
  pull.value = {}
  raised.value = false
  assert.equal(shade.value.opacity, 0)
  tint.value = ''
  assert.equal(shade.value, undefined)
  assert.match(sheet, /scrim--clear': !!nativeListShade/)
  assert.match(sheet, /v-if="nativeListShade && !fullscreen" class="mobile-native-sheet__corners" :style="nativeShade"/)
  assert.match(sheet, /borderColor: nativeListShade.borderColor/)
  const ring = sheet.match(/\.mobile-native-sheet__corner-ring\s*\{([^}]+)/)[1]
  const px = prop => Number(ring.match(new RegExp(prop + ': (-?[0-9]+)px'))[1])
  const radius = px('border-radius') - px('border-width')
  assert.equal(radius, 32)
  for (const edge of ['left', 'top', 'right']) assert.equal(px(edge) + px('border-width'), 0)
  assert.match(ring, /pointer-events: none/)
  assert.match(sheet, /grip--form': insetForm && !nativeMenuTint/)
})

test('Harmony tall forms share GlassSheet typography without changing the frame or footer', () => {
  const props = { tall: true, contentInsets: true }
  const { system, style, title, expanded, tint, form } = mount('APP_HARMONY', props)
  system.value = { '--mobile-window-width': '361px', '--mobile-type-title': '14px', '--mobile-window-height': '804px' }
  assert.deepEqual(title.value, { fontSize: '17.71px', fontWeight: '680', lineHeight: 1.35 })
  assert.equal(!!expanded.value, false)
  assert.equal(tint.value, '')
  assert.equal(style.value['--sheet-heading-bottom'], '10px')
  assert.equal(style.value['--sheet-footer-top'], '12px')
  system.value['--mobile-display-family'] = 'serif'
  system.value['--mobile-window-width'] = '375px'
  assert.equal(title.value.fontFamily, 'serif')
  assert.equal(title.value.fontSize, '18.40px')
  form.value = false
  assert.equal(title.value, undefined)
  assert.equal(mount('APP_HARMONY', props, true).title.value, undefined)
  assert.equal(mount('APP_HARMONY', { ...props, compactTitle: true }).title.value, undefined)
  const standard = mount('APP_HARMONY', { ...props, tall: false })
  assert.equal(standard.title.value.fontSize, '18.40px')
  assert.equal(standard.expanded.value, true)
  const android = mount('APP_ANDROID', props)
  assert.equal(android.title.value.fontSize, '18.40px')
  assert.equal(android.expanded.value, true)
})

test('reading glass titles retain the H5 rem base on both Vapor targets', () => {
  for (const platform of ['APP_ANDROID', 'APP_HARMONY']) {
    const props = { picker: true, contentInsets: true, fitHeight: 612 }
    const { system, title } = mount(platform, props)
    for (const width of [320, 361, 394, 480, 600]) {
      system.value = { '--mobile-window-width': width + 'px', '--mobile-glass-sheet-title-size': '18.4px' }
      assert.deepEqual(title.value, { fontSize: '18.4px', fontWeight: '680', lineHeight: 1.35 })
    }
    system.value = { '--mobile-glass-sheet-title-size': '27.6px', '--mobile-display-family': 'serif' }
    assert.equal(title.value.fontSize, '27.6px')
    assert.equal(title.value.fontFamily, 'serif')
    for (const other of [mount(platform, props, true), mount(platform, { ...props, compactTitle: true })]) {
      other.system.value = system.value
      assert.equal(other.title.value, undefined)
    }
  }
})

test('inset list sheets follow the GlassSheet rem title and compact heading breakpoint', () => {
  const { system, style, title, form } = mount('APP_HARMONY', listProps)
  assert.match(sheet, /class="mobile-sheet__title" :style="nativeSheetTitle"/)
  assert.match(sheet, /nativeInsetHeading.value \? '576px' : '560px'/)
  for (const [width, expected] of [[320,'15.70'], [361,'17.71'], [375,'18.40'], [440,'21.59'], [480,'23.55'], [481,'18.40']]) {
    for (const size of ['14px', '23px']) {
      system.value = { '--mobile-window-width': width + 'px', '--mobile-type-title': size }
      assert.deepEqual(title.value, { fontSize: expected + 'px', fontWeight: '680', lineHeight: 1.35 })
    }
  }
  system.value = { '--mobile-window-height': '783px', '--mobile-safe-top': '35px', '--mobile-safe-bottom': '28px' }
  assert.equal(style.value['--sheet-heading-bottom'], '6px')
  assert.equal(style.value['--sheet-footer-top'], '12px')
  system.value['--mobile-window-height'] = '784px'
  assert.equal(style.value['--sheet-heading-bottom'], '14px')
  form.value = false
  assert.equal(title.value, undefined)
  for (const change of [{ picker:true }, { compactTitle:true }, { glassControls:false }, { menuBackdrop:false }, { hideFooter:false }]) {
    const normal = mount('APP_HARMONY', { ...listProps, ...change })
    assert.equal(normal.title.value, undefined)
    assert.equal(normal.style.value['--sheet-heading-bottom'], '10px')
  }
  assert.equal(mount('APP_HARMONY', listProps, true).title.value, undefined)
  const android = mount('APP_ANDROID', { ...listProps, contentInsets: true })
  android.system.value = { '--mobile-window-width': '375px' }
  assert.equal(android.title.value.fontSize, '18.40px')
  android.form.value = false
  assert.equal(android.title.value, undefined)
})

test('a top-level preference sheet uses the GlassSheet lens after measurement and keeps fallback surfaces', () => {
  const { system, nested, form, title, material, tint } = mount('APP_HARMONY', { surfaceVariant: 'preferences' })
  form.value = false
  material.value = { surface: '#f1f1f1' }
  assert.equal(tint.value, '')
  system.value = { '--mobile-window-width': '361px', '--mobile-window-height': '804px' }
  assert.equal(tint.value, 'rgba(255,255,255,.74)')
  assert.deepEqual(title.value, { fontSize: '17.71px', fontWeight: '680', lineHeight: 1.35 })
  nested.value = true
  assert.equal(tint.value, '')
  nested.value = false
  material.value = { plainClose: '#edf2ee' }
  assert.equal(tint.value, '')
  assert.equal(title.value, undefined)
})

test('only an opt-in top-level list uses the native glass menu backdrop on list sheets', () => {
  const { style, system, nested, tint } = mount('APP_HARMONY', listProps)
  assert.equal(tint.value, 'rgba(255,255,255,.74)')
  assert.equal(style.value.backgroundColor, 'transparent')
  system.value['--mobile-glass-track'] = '#34353b'
  assert.equal(tint.value, 'rgba(22,24,33,.74)')
  nested.value = true
  assert.equal(tint.value, '')
  assert.equal(style.value.backgroundColor, undefined)
  for (const change of [{ menuBackdrop:false }, { hideFooter:false }, { picker:true }]) {
    assert.equal(mount('APP_HARMONY', { ...listProps, ...change }).tint.value, '')
  }
  assert.equal(mount('APP_HARMONY', { ...listProps, tall:true }).tint.value, 'rgba(255,255,255,.74)')
  assert.equal(mount('APP_ANDROID', listProps).tint.value, '')
})

test('a six-row platform chooser keeps the H5 90% opening stop through loading', () => {
  const chooser = coreSource('components/MobileApplicationChooser.vue')
  const code = chooser.slice(chooser.indexOf('const tall ='), chooser.indexOf('const fitHeight ='))
  const tall = platform => Function('computed', 'openingRows', 'controlGlass',
    glassScript(code, platform) + '\nreturn tall.value')(computed, ref(6), ref(true))
  assert.equal(tall('H5'), true)
  assert.equal(tall('APP_HARMONY'), true)
  assert.equal(tall('APP_ANDROID'), false)
  assert.match(chooser, /content-insets menu-backdrop hide-footer/)
  assert.match(chooser, /padding-left:var\(--sheet-left,16px\)/)
})

test('Harmony inset sheet heading, list slots and footer share the web gutters after resizing', () => {
  const { system, style, form, material } = mount('APP_HARMONY')
  for (const width of [320, 339, 340, 359, 361, 844]) {
    system.value['--mobile-window-width'] = width + 'px'
    const gutter = width < 340 ? 20 : 24
    assert.deepEqual(style.value, {
      '--sheet-left': gutter + 'px', '--sheet-right': gutter + 'px',
      '--mobile-page-inset-left': gutter + 'px', '--mobile-page-inset-right': gutter + 'px',
      '--sheet-heading-right': (gutter - 4) + 'px',
      '--sheet-heading-bottom': '10px', '--sheet-footer-top': '12px', '--sheet-footer-bottom': '18px'
    })
  }
  system.value['--mobile-safe-left'] = '51px'
  system.value['--mobile-safe-right'] = '30px'
  assert.equal(style.value['--sheet-left'], '51px')
  assert.equal(style.value['--sheet-heading-right'], '26px')
  assert.equal(style.value['--sheet-right'], '30px')
  assert.equal(style.value['--mobile-page-inset-left'], '51px')
  assert.equal(style.value['--mobile-page-inset-right'], '30px')
  form.value = false
  assert.equal(style.value, undefined)
  material.value = { surface:'rgba(0,0,0,.25)' }
  assert.deepEqual(style.value, { backgroundColor: 'transparent' })
})

test('Harmony inset sheets switch the GlassSheet footer and heading together at the short-window boundary', () => {
  const { system, style } = mount('APP_HARMONY')
  for (const [height, expected] of [[844, ['10px','12px','18px']], [560, ['6px','6px','8px']],
    [360, ['6px','6px','8px']], [561, ['10px','12px','18px']]]) {
    system.value['--mobile-window-height'] = height + 'px'
    assert.deepEqual(['--sheet-heading-bottom','--sheet-footer-top','--sheet-footer-bottom'].map(key => style.value[key]), expected)
  }
  system.value = { '--mobile-window-height': '620px', '--mobile-safe-top': '36px', '--mobile-safe-bottom': '24px' }
  assert.equal(style.value['--sheet-footer-top'], '6px')
  system.value['--mobile-window-height'] = '621px'
  assert.equal(style.value['--sheet-footer-top'], '12px')
})

test('Android gives an inset form the sheet title and an isolated preference drawer one lens', () => {
  const info = mount('APP_ANDROID', { contentInsets:true })
  info.system.value = { '--mobile-window-width': '394px', '--mobile-window-height': '759px', '--mobile-safe-top':'47px' }
  assert.equal(info.title.value.fontSize, '19.33px')
  assert.equal(info.style.value['--sheet-heading-bottom'], '6px')
  const preferences = mount('APP_ANDROID', { surfaceVariant:'preferences' })
  preferences.form.value = false
  assert.equal(preferences.tint.value, 'rgba(255,255,255,.74)')
  preferences.nested.value = true
  assert.equal(preferences.tint.value, '')
})

test('Android keeps unframed and nested materials separate from a top-level glass editor', () => {
  const { style, material, form } = mount('APP_ANDROID')
  form.value = false
  assert.equal(style.value, undefined)
  material.value = { surface:'rgba(0,0,0,.25)' }
  assert.deepEqual(style.value, { backgroundColor: 'transparent' })
  const editor = mount('APP_ANDROID', { contentInsets: true, tall: true }, true)
  editor.system.value = { '--mobile-window-width': '393px', '--mobile-window-height': '852px' }
  assert.equal(editor.tint.value, 'rgba(255,255,255,.74)')
  assert.equal(editor.style.value.backgroundColor, 'transparent')
  assert.equal(editor.style.value['--sheet-left'], '24px')
  assert.equal(editor.style.value['--sheet-footer-bottom'], '18px')
  editor.system.value['--mobile-glass-track'] = '#34353b'
  assert.equal(editor.tint.value, 'rgba(22,24,33,.74)')
  editor.nested.value = true
  assert.equal(editor.tint.value, '')
})

test('a separately composited Android map remains faint under the top sheet in both themes', () => {
  const overlay = mount('APP_ANDROID', { contentInsets:true, nativeSurfaceBehind:true }, true)
  assert.equal(overlay.tint.value, 'rgba(255,255,255,.96)')
  overlay.system.value['--mobile-glass-track'] = '#34353b'
  assert.equal(overlay.tint.value, 'rgba(22,24,33,.96)')
  overlay.nested.value = true
  assert.equal(overlay.tint.value, '')
})
