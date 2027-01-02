import { coreSource } from '../mobile-core-source.mjs'
import { strict as assert } from 'node:assert'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, reactive, ref, watch } from 'vue'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const read = name => coreSource('components/' + name + '.vue')
const demo = read('MobileNativeGlassDemo')
const dialog = read('MobileConfirmDialog')
function fragment(source, from, to) {
  const start = source.indexOf(from), end = source.indexOf(to,start)
  assert.ok(start >= 0 && end > start)
  return source.slice(start,end)
}
function setup(source, expose, env) {
  const options = { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 }
  const { outputText } = ts.transpileModule(source + '\nexport { ' + expose + ' }', { compilerOptions:options })
  const bindings = { computed, ref, watch, ...env }, api = {}
  Function('exports',...Object.keys(bindings),outputText)(api,...Object.values(bindings))
  return api
}

test('native scenes size to the safe viewport like the H5 gallery, including button scenes', () => {
  const theme = ref({})
  const sizeFor = example => setup(fragment(demo, 'const sceneHeight =', 'const layouts ='), 'sceneHeight', { theme, example }).sceneHeight
  const sceneHeight = sizeFor('glass-button-basic')
  assert.equal(sizeFor('glass-accordion-basic').value, '560px')
  function height(window, top, bottom) {
    theme.value = {
      '--mobile-window-height': window + 'px',
      '--mobile-safe-top': top + 'px',
      '--mobile-safe-bottom': bottom + 'px',
    }
    return parseFloat(sceneHeight.value)
  }
  assert.equal(height(825, 34, 0).toFixed(2), '435.05')
  assert.equal(height(853, 34, 28), height(825, 34, 0))
  assert.equal(height(568, 32, 0), 340)
  assert.equal(height(1200, 44, 24), 560)
  assert.doesNotMatch(read('MobileNativeGlassButtons'), /\.buttons\s*\{[^}]*min-height\s*:/)
})

test('native gallery lets the scene reach the page gutters and the picker cast its shadow', () => {
  const browser = read('MobileHarmonyExamples')
  assert.match(browser, /<MobileSelect\b[^>]*class="example-browser__picker"/)
  const hosts = [
    [read('MobileAppearanceSettings'), 'mobile-appearance-settings'],
    [read('MobileGlassExamples'), 'mobile-glass-examples'],
    [read('MobileGlassGallery'), 'glass-examples'],
    [browser, 'example-browser'],
    [browser, 'example-browser__picker'],
  ]
  for (const target of ['APP_ANDROID','APP_HARMONY']) {
    const flags = { APP:true, VUE3_VAPOR:true, APP_ANDROID:target==='APP_ANDROID', APP_HARMONY:target==='APP_HARMONY' }
    for (const [host, name] of hosts) {
      const css = preprocess(fragment(host, '<style', '</style>'),flags,{ type:'css' })
      assert.match(css,new RegExp('\\.' + name + '\\s*\\{[^}]*overflow:\\s*visible\\b'),target + ' .' + name)
    }
  }
})

test('native four-way menu, picker locations and small reel presets follow the reference', () => {
  for (const [side,x,y] of [['top',56,0],['left',0,56],['right',112,56],['bottom',56,112]]) {
    const style = fragment(demo,'.kit-side--' + side + ' {','}')
    const offsets = [...style.matchAll(/(?:left|top):([\d.]+)/g)].map(m => Number(m[1]))
    assert.deepEqual(offsets,[x,y])
  }
  assert.match(demo,/\.kit-sides\s*\{[^}]*width:160px; height:160px/)
  assert.match(demo,/\.speed\s*\{[^}]*max-width:256px/)
  assert.match(demo,/\.scene--city\s*\{[^}]*justify-content:flex-start; padding-top:60px/)
  assert.match(demo,/\.reel-button\.mobile-action\s*\{[^}]*min-height:32px/)
  assert.match(demo,/\.reel-label\s*\{[^}]*font-size:13px/)
})

test('inline sharing stays within the album and keeps the normal dialog and alert geometry unchanged', () => {
  assert.match(demo,/\.album\s*\{[^}]*height:416px; overflow:hidden; border-radius:28px/)
  assert.match(demo,/class="album-layer"[^>]*>\s*<MobileConfirmDialog native-inline/)
  assert.match(dialog,/class="mobile-confirm-scrim"\s+:style="scrimStyle"/)
  for (const target of ['APP_HARMONY','APP_ANDROID']) {
    const flags = { APP:true, VUE3_VAPOR:true, [target]:true }
    const props = reactive({ nativeInline:true, alert:false })
    const layout = fragment(dialog,'const noticeLayout =','const messageId =')
    const scrim = fragment(dialog,'let singleFrame =','function close').replace(/\/\/ #endif\s*$/, '')
    const source = preprocess(layout + '\n' + scrim,flags,{ type:'js' })
    const { panelSize, scrimStyle } = setup(source,'panelSize, scrimStyle',{
      props, glass:ref(true), fluid:false, display:false, reduced:ref(false), expanded:ref(true),
      fadeDuration:ref(150), nativeZIndex:ref(70),
      insets:ref({ '--mobile-window-width':'393px', '--mobile-window-height':'800px' }),
    })
    assert.equal(panelSize.value.width,'100%')
    assert.equal(panelSize.value.maxWidth,'448px')
    assert.equal(scrimStyle.value.position,'absolute')
    assert.equal(scrimStyle.value.zIndex,0)
    props.nativeInline = false
    assert.equal(panelSize.value.width,393 * .84 + 'px')
    assert.equal(scrimStyle.value.position,'fixed')
    assert.equal(scrimStyle.value.zIndex, target === 'APP_ANDROID' ? 70 : 69)
    assert.equal(scrimStyle.value.opacity,1)
    props.alert = true
    assert.equal(panelSize.value.width,'320px')
  }
})

test('rename selects the saved name on entrance, respecting a manual edit, cancel and reopen', () => {
  const board = ref('Summer'), draft = ref(''), editing = ref(false)
  const rename = setup(fragment(demo,'const renameFocus =','const colorSlot ='),
    'beginRename,renameFocus,touchBoardName,selectBoardName',{ board,draft,editing })
  rename.renameFocus.value = 'touch'
  rename.beginRename()
  rename.selectBoardName()
  assert.equal(rename.renameFocus.value,'manual','Touch opens the dialog without the keyboard')
  editing.value = false
  rename.beginRename()
  assert.equal(draft.value,'Summer')
  assert.equal(rename.renameFocus.value,'pending')
  rename.touchBoardName()
  rename.selectBoardName()
  assert.equal(rename.renameFocus.value,'manual')
  editing.value = false
  rename.beginRename()
  draft.value = 'Winter'
  rename.selectBoardName()
  assert.notEqual(rename.renameFocus.value,'select')
  editing.value = false
  rename.beginRename()
  editing.value = false
  rename.selectBoardName()
  assert.notEqual(rename.renameFocus.value,'select')
  board.value = 'Spring'
  rename.beginRename()
  rename.selectBoardName()
  assert.equal(rename.renameFocus.value,'select')
  assert.equal(draft.value,'Spring')
  assert.match(dialog, /@after-enter="visible && emit\('after-enter'\)"/)
  assert.match(demo, /@after-enter="selectBoardName"/)
  assert.match(demo, /:selection-start="renameFocus==='select' \? 0 : -1" :selection-end="renameFocus==='select' \? board.length : -1"/)
  assert.match(demo, /:focus="editing && renameFocus==='select'"/)
})

test('subscription follows its own width and cancels the validation movement on edit or reduced motion', async t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const scope = effectScope()
  t.after(()=>scope.stop())
  const message = ref('')
  let width = 447, reduced = false
  const source = fragment(demo,'const subscriptionId =','const gridStyle =') +
    fragment(demo,'const animateEmail =','const renameFocus =')
  const state = scope.run(()=>setup(source,'measureSubscription,wideSubscription,animateEmail,hintPhase,emailOffset',{
    example:'glass-input-basic', owner:{uid:1}, theme:ref({}), onMounted:fn=>fn(),
    uni:{ getElementById:()=>({getBoundingClientRect:()=>({width})}) },
    message, bindGlass:()=>reduced ? 0 : 1,
  }))
  assert.equal(state.wideSubscription.value,false)
  width = 448
  state.measureSubscription()
  assert.equal(state.wideSubscription.value,true)
  message.value = 'Enter a valid email address.'
  await nextTick()
  assert.equal(state.hintPhase.value,'in')
  t.mock.timers.tick(45)
  assert.equal(state.hintPhase.value,'shown')
  assert.equal(state.emailOffset.value,2)
  message.value = ''
  await nextTick()
  t.mock.timers.tick(2050)
  assert.equal(state.hintPhase.value,'shown')
  assert.equal(state.emailOffset.value,0)
  reduced = true
  message.value = 'Enter your email address.'
  await nextTick()
  t.mock.timers.tick(45)
  assert.equal(state.animateEmail.value,false)
  assert.equal(state.emailOffset.value,0)
  const field = read('MobileField')
  assert.match(field,/<!-- #ifdef H5 \|\| APP && VUE3-VAPOR -->\s*<view v-if="slots.leading"/)
  assert.match(field,/\.mobile-field__control--leading\s*\{\s*padding-left: 45px;/)
  assert.match(field,/<slot v-if="error" name="error"[\s\S]*?class="mobile-field__error" role="alert"/)
})
