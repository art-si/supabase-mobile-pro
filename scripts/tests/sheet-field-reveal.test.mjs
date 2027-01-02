import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, ref, watch } from 'vue'
import { coreSource } from '../mobile-core-source.mjs'
import { glassScript } from './glass-platform.mjs'

function mount(t, platform = 'APP_ANDROID', bodyId = 'body') {
  const source = coreSource('form-focus.ts')
  const code = glassScript(source.slice(source.indexOf('function useFieldKeyboard('),
    source.indexOf('export function usePageFieldKeyboard(')), platform)
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const timers = new Set(), open = ref(true), moves = [], focused = []
  const boxes = { body:[200,500], contact:[265,313], 'contact-field-label':[235,255], 'contact-error':[330,356] }
  const uni = { getElementById: id => boxes[id] ? {
    getBoundingClientRect: () => ({ top: boxes[id][0], bottom: boxes[id][1] }),
    scrollBy: (x,y) => moves.push([id,x,y])
  } : null }
  const api = {}
  Function('exports','uni','ref','watch','nextTick','computed','revealControl','setTimeout','clearTimeout',outputText)(
    api, uni, ref, watch, nextTick, computed, (id,{when}) => when() && focused.push(id),
    fn => { timers.add(fn); return fn }, fn => timers.delete(fn))
  const scope = effectScope()
  t.after(() => scope.stop())
  const sheet = scope.run(() => api.useSheetFieldKeyboard(() => open.value, bodyId))
  const paint = async () => {
    await nextTick()
    for (const run of timers) run()
    timers.clear()
  }
  return { ...sheet, paint, boxes, moves, open, focused, timers }
}

test('measured sheets keep the label and error still if both fit, then scroll only the occluded distance', async t => {
  const page = mount(t)
  await page.focusInvalid('contact')
  await page.paint()
  assert.equal(page.requestedFocus.value, 'contact')
  assert.equal(page.bodyScrollTarget.value, undefined)
  assert.deepEqual(page.moves, [])
  page.boxes.body[1] = 332
  page.fieldKeyboard(168,'contact')
  await page.paint()
  // A 121 px group in a 132 px viewport leaves just 5.5 px above and below.
  assert.deepEqual(page.moves, [['body',0,29.5]])
  page.boxes['contact-field-label'][0] = 171
  page.boxes.body[1] = 500
  await page.focusInvalid('contact')
  await page.paint()
  assert.deepEqual(page.moves.at(-1), ['body',0,-41])
  page.boxes.body[1] = 260
  page.fieldKeyboard(240,'contact')
  await page.paint()
  assert.deepEqual(page.moves.at(-1), ['body',0,59])
})

test('moving from picker search to a custom name keeps a visible Android keyboard on either blur order', async t => {
  const form = mount(t, 'APP_ANDROID', '')
  const field = coreSource('components/MobileField.vue')
  const picker = coreSource('components/MobileMultiChoice.vue')
  assert.match(picker, /useFieldKeyboard\(\(\) => opened.value, false\)/)
  assert.match(picker, /fieldKeyboard\(\$event, 'search'\)/)
  assert.match(picker, /fieldKeyboard\(\$event, 'custom'\)/)
  assert.match(field, /@focus="setFieldFocused\(true, \$event\)"/)
  const source = field.slice(field.indexOf('function setFieldFocused('), field.indexOf('onScopeDispose(', field.indexOf('function setFieldFocused(')))
  const { outputText } = ts.transpileModule(glassScript(source, 'APP_ANDROID'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  })
  const focus = Function('emit','props','focus','fieldFocused','reportFocus',outputText+';return setFieldFocused')(
    (name,height) => name === 'keyboard' && form.fieldKeyboard(height,'custom'),
    { adjustPosition:false }, ref(false), ref(false), undefined)
  for (const early of [true,false]) {
    form.fieldKeyboard(252,'search')
    if (early) form.fieldKeyboard(0,'search')
    focus(true, { detail:{ height:252 } })
    if (!early) form.fieldKeyboard(0,'search')
    assert.equal(form.keyboardHeight.value,252)
    focus(false)
    assert.equal(form.keyboardHeight.value,0)
  }
  focus(true, { detail:{ height:Infinity } })
  assert.equal(form.keyboardHeight.value,0)
  form.open.value = false
  await form.paint()
  focus(true, { detail:{ height:252 } })
  assert.equal(form.keyboardHeight.value,0)
})

test('invalid focus can be requested twice, and does not survive dismissal mid-request', async t => {
  const form = mount(t,'APP_ANDROID','')
  const states = []
  const stop = watch(form.requestedFocus, next => states.push(next), { flush:'sync' })
  t.after(stop)
  await form.focusInvalid('nickname')
  await form.focusInvalid('nickname')
  assert.deepEqual(states, ['nickname','','nickname'])
  const repeat = form.focusInvalid('nickname')
  form.open.value = false
  await repeat
  await form.paint()
  assert.equal(form.requestedFocus.value,'')
  assert.deepEqual(form.moves,[])
})

test('a late blur, rapid field change or dismissed sheet cannot scroll a different form', async t => {
  const page = mount(t)
  page.fieldKeyboard(218,'first')
  await nextTick()
  page.fieldKeyboard(208,'contact')
  page.fieldKeyboard(0,'first')
  await nextTick()
  assert.equal(page.keyboardHeight.value,208)
  assert.equal(page.timers.size,1)
  page.open.value = false
  await page.paint()
  assert.equal(page.keyboardHeight.value,0)
  assert.equal(page.requestedFocus.value,'')
  assert.deepEqual(page.moves,[])
  await page.focusInvalid('contact')
  assert.equal(page.requestedFocus.value,'')
})

test('H5 delegates validation to the active field and legacy native sheets still target the label', async t => {
  const web = mount(t,'H5')
  await web.focusInvalid('contact')
  assert.deepEqual(web.focused,['contact'])
  assert.equal(web.bodyScrollTarget.value,undefined)
  for (const target of ['APP_ANDROID','APP_HARMONY']) {
    const form = mount(t,target,'')
    form.fieldKeyboard(218,'contact')
    assert.equal(form.bodyScrollTarget.value,'contact-field-label')
    assert.equal(form.timers.size,0)
  }
})
