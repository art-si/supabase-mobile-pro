import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'

// Mount the real setup with a controlled v-model, independently of the host form.
const file = new URL('../../packages/mobile-core/src/components/MobileNumberField.vue', import.meta.url)
const { descriptor } = parse(readFileSync(file, 'utf8'))
const { content } = compileScript(descriptor, { id: 'number-field-test' })
const { outputText } = ts.transpileModule(content, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
})
const exports = {}
Function('exports', 'require', outputText)(exports, name => name === 'vue' ? vue : {})
const renderer = vue.createRenderer({
  createComment: () => ({}),
  insert(node, parent) { node.parent = parent },
  remove(node) { node.parent = null },
  parentNode: node => node.parent,
  nextSibling: () => null
})

function mount(t, initial, options = {}) {
  const value = vue.ref(initial)
  const confirms = []
  let field
  const component = {
    ...exports.default,
    setup(props, context) {
      field = vue.getCurrentInstance()
      return exports.default.setup(props, context)
    },
    render: () => null
  }
  const app = renderer.createApp({
    render: () => vue.h(component, {
      field: 'sort', label: '排序', ...options, modelValue: value.value,
      'onUpdate:modelValue': raw => { value.value = raw },
      onConfirm: () => confirms.push(value.value)
    })
  })
  app.mount({})
  t.after(() => app.unmount())
  return { state: field.setupState, confirms }
}

test('clearing preserves an empty string and only required fields block confirmation', async t => {
  for (const required of [true, false]) {
    const { state, confirms } = mount(t, '0', { required })
    assert.equal(state.decreaseDisabled, true)
    state.update('')
    await vue.nextTick()
    assert.equal(state.model, '')
    assert.equal(state.message, required ? '请填写排序' : '')
    state.confirm()
    assert.deepEqual(confirms, required ? [] : [''])
    state.adjust(1)
    await vue.nextTick()
    assert.equal(state.model, '1')
    assert.equal(state.message, '')
  }
})

test('invalid input is never coerced by stepping or accepted on confirm', async t => {
  const { state, confirms } = mount(t, '1', { min: 1, max: 99999 })
  for (const raw of ['0', '-1', '100000', '1.2', '1e3', ' ', 'x', '9007199254740992']) {
    state.update(raw)
    await vue.nextTick()
    assert.ok(state.message)
    assert.ok(state.decreaseDisabled && state.increaseDisabled)
    state.adjust(-1)
    state.adjust(1)
    state.confirm()
    await vue.nextTick()
    assert.equal(state.model, raw)
  }
  assert.deepEqual(confirms, [])
})

test('explicit steps respect both endpoints, including a partial last step', async t => {
  const { state, confirms } = mount(t, '-2', { min: -2, max: 3, step: 2 })
  assert.equal(state.decreaseDisabled, true)
  for (const expected of ['0', '2', '3', '3']) {
    state.adjust(1)
    await vue.nextTick()
    assert.equal(state.model, expected)
  }
  assert.equal(state.increaseDisabled, true)
  state.confirm()
  assert.deepEqual(confirms, ['3'])
  state.adjust(-1)
  await vue.nextTick()
  assert.equal(state.model, '1')
})

test('disabled controls and invalid limits cannot emit changes from buttons', async t => {
  for (const options of [{ disabled: true }, { min: 5, max: 4 }, { step: 0 }, { step: 1.5 }]) {
    const { state, confirms } = mount(t, '2', options)
    assert.ok(state.decreaseDisabled && state.increaseDisabled)
    if (options.disabled) state.update('3')
    else assert.ok(state.message)
    state.adjust(1)
    state.confirm()
    await vue.nextTick()
    assert.equal(state.model, '2')
    assert.deepEqual(confirms, [])
  }
})
