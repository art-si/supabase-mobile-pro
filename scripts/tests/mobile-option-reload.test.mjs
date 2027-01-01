import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import { useOptionReload } from '../../packages/mobile-core/src/composables/lists/option-reload.ts'
import { useLocalList } from '../../packages/mobile-core/src/composables/lists/local-list.ts'
import { searchTerms } from '../../packages/mobile-core/src/utils/forms/search-terms.ts'
import { glassSelectResults } from '../../packages/mobile-core/src/utils/forms/select-typeahead.ts'
import { coreSource } from '../mobile-core-source.mjs'
import { glassScript } from './glass-platform.mjs'

function pendingReads() {
  const reads = []
  function reloadOptions() {
    const read = Promise.withResolvers()
    reads.push(read)
    return read.promise
  }
  return { reads, reloadOptions }
}

test('closing or disposing invalidates in-flight refreshes, including a same-tick reopen', async t => {
  const scope = vue.effectScope()
  t.after(() => scope.stop())
  const open = vue.ref(false)
  const props = vue.reactive({})
  const applied = t.mock.fn()
  const state = scope.run(() => useOptionReload(open, props, applied))
  const { reads, reloadOptions } = pendingReads()
  open.value = true
  await state.reload()
  assert.equal(state.reloadError.value, false)
  open.value = false
  props.reloadOptions = reloadOptions
  await state.reload()
  assert.equal(reads.length, 0)
  open.value = true
  const first = state.reload()
  await state.reload()
  assert.equal(reads.length, 1)
  assert.equal(state.reloading.value, true)
  open.value = false
  assert.equal(state.reloading.value, false)
  open.value = true
  const second = state.reload()
  reads[0].reject(new Error('stale failure'))
  await first
  assert.equal(state.reloadError.value, false)
  assert.equal(state.reloading.value, true)
  open.value = false
  open.value = true
  const third = state.reload()
  reads[1].resolve()
  await second
  assert.equal(applied.mock.callCount(), 0)
  assert.equal(state.reloading.value, true)
  reads[2].resolve()
  await third
  assert.equal(applied.mock.callCount(), 1)
  assert.equal(state.reloading.value, false)
  const last = state.reload()
  scope.stop()
  reads[3].reject(new Error('disposed'))
  await last
  assert.equal(state.reloadError.value, false)
  assert.equal(state.reloading.value, false)
})

// Run each picker's native setup with real Vue watchers, filtering, pagination and reload.
// Only the component macros and the appearance store need a host.
function picker(name, platform, bindings) {
  const { descriptor } = parse(coreSource('components/' + name + '.vue'))
  const source = glassScript(descriptor.scriptSetup.content, platform) +
    '\nexport { model, query, reload, reloading, reloadError, ' + bindings + ' }'
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } })
  const modules = {
    vue, '../search-terms': { searchTerms }, '../select-typeahead': { glassSelectResults },
    '../option-reload': { useOptionReload }, '../local-list': { useLocalList },
    '../display-settings': { useControlGlass: () => vue.ref(true) },
  }
  function mount(t, initial) {
    const scope = vue.effectScope()
    t.after(() => scope.stop())
    const { reads, reloadOptions } = pendingReads()
    const options = Array.from({ length: 67 }, (_, index) => ({
      id: String(index + 1), name: index === 66 ? '北区末站' : '普通站点' + (index + 1),
    }))
    const props = vue.reactive({ options, reloadOptions, disabled: false, clearable: true })
    const api = {}
    const host = {
      exports: api, require: id => modules[id] ?? {}, defineOptions() {},
      defineProps: () => props, withDefaults: value => value, defineModel: () => vue.ref(initial),
      defineEmits: () => () => {},
    }
    scope.run(() => Function(...Object.keys(host), outputText)(...Object.values(host)))
    return { state: vue.proxyRefs({ ...api, disabled: vue.toRef(props, 'disabled') }), props, reads }
  }
  return { mount, template: descriptor.template.content }
}

for (const platform of ['APP_ANDROID', 'APP_HARMONY']) {
  const single = picker('MobileSelect', platform,
    'visible, open, renderedChoices, filterQuery, moreOptions, choose, clearSelection, inlineEmpty, emptyText')
  const multi = picker('MobileMultiSelect', platform, 'opened, nodes, more, append, toggle, caption')

  test(platform + ' empty fields explain missing data without hiding refresh, prerequisites or existing values', async t => {
    const { state, props, reads } = single.mount(t, '')
    const reload = props.reloadOptions
    props.reloadOptions = undefined
    props.options = [{ id: '', name: '全部' }]
    props.emptyLabel = '暂无收款账户，请先维护收款信息。'
    assert.equal(state.inlineEmpty, true)
    state.open()
    assert.equal(state.visible, false)
    assert.match(single.template, /<text v-if="inlineEmpty"[^>]*role="status">\{\{ emptyLabel \}\}/)
    for (const key of ['disabled', 'compact', 'iconOnly', 'inlineLabel']) {
      props[key] = true
      assert.equal(state.inlineEmpty, false)
      props[key] = false
    }
    state.model = 'previous'
    assert.equal(state.inlineEmpty, false)
    state.model = ''
    props.reloadOptions = reload
    state.open()
    assert.equal(state.visible, true)
    assert.equal(state.emptyText, props.emptyLabel)
    const pending = state.reload()
    props.options = [{ id: 'current', name: '新账户' }]
    reads[0].resolve()
    await pending
    assert.equal(state.renderedChoices[0].id, 'current')
    state.query = state.filterQuery = '无匹配'
    assert.equal(state.renderedChoices.length, 0)
    assert.equal(state.emptyText, '没有匹配的选项')
    props.noMatchesLabel = 'No city found'
    assert.equal(state.emptyText, props.noMatchesLabel)
    props.options = []
    assert.equal(state.emptyText, props.emptyLabel)
    props.reloadOptions = undefined
    assert.equal(state.inlineEmpty, false)
    state.visible = false
    assert.equal(state.inlineEmpty, true)
  })

  test(platform + ' pickers preserve choices on refresh failure and allow one retry', async t => {
    for (const component of [single, multi]) {
      const one = component === single
      const { state, props, reads } = component.mount(t, one ? '' : [])
      if (one) state.open()
      else state.opened = true
      const ids = () => (one ? state.renderedChoices : state.nodes).map(row => row.id)
      const before = ids()
      assert.equal(before.length, 32)
      const failed = state.reload()
      await state.reload()
      assert.equal(reads.length, 1)
      reads[0].reject(new Error('retry'))
      await failed
      assert.equal(state.reloadError, true)
      assert.equal(state.reloading, false)
      assert.deepEqual(ids(), before)
      const retry = state.reload()
      assert.equal(state.reloadError, false)
      assert.equal(state.reloading, true)
      props.options = [{ id: 'new', name: '新站点' }, ...props.options]
      reads[1].resolve()
      await retry
      assert.equal(state.reloading, false)
      assert.equal(state.reloadError, false)
      assert.equal(ids()[0], 'new')
      assert.match(component.template, /:refreshable="!!reloadOptions" :refreshing="reloading" @refresh="reload"/)
      assert.match(component.template, /<MobileLoadError v-if="reloadError"[^>]*@retry="reload"/)
    }
  })

  test(platform + ' single select searches all pages and reveals the selected last row after reload', async t => {
    const { state, reads } = single.mount(t, '')
    state.open()
    assert.equal(state.renderedChoices.length, 32)
    state.filterQuery = '北区 末站'
    assert.deepEqual(state.renderedChoices.map(item => item.id), ['67'])
    state.filterQuery = ''
    assert.equal(state.renderedChoices.length, 32)
    state.moreOptions()
    assert.equal(state.renderedChoices.length, 64)
    state.moreOptions()
    assert.equal(state.renderedChoices.at(-1).id, '67')
    state.choose('67')
    assert.equal(state.visible, false)
    state.open()
    assert.equal(state.renderedChoices.at(-1).id, '67')
    const refresh = state.reload()
    reads[0].resolve()
    await refresh
    assert.equal(state.renderedChoices.at(-1).id, '67')
    state.visible = false
    state.clearSelection()
    assert.equal(state.model, '')
    state.open()
    assert.equal(state.renderedChoices.length, 32)
    assert.match(single.template, /@reach-bottom="moreOptions"/)
    assert.match(single.template, /@more="moreOptions"/)
  })

  test(platform + ' multi-select restores the first page and retains off-page selections until cleared', async t => {
    const { state, props } = multi.mount(t, ['1'])
    state.opened = true
    assert.equal(state.nodes.length, 32)
    state.query = '末站'
    assert.deepEqual(state.nodes.map(item => item.id), ['67'])
    state.query = ''
    assert.equal(state.nodes.length, 32)
    state.append()
    state.append()
    assert.equal(state.nodes.length, 64)
    await vue.nextTick()
    state.append()
    assert.equal(state.more, false)
    state.toggle(state.nodes.at(-1).id)
    assert.deepEqual(state.model, ['1', '67'])
    state.query = '未匹配'
    assert.deepEqual(state.nodes, [])
    state.opened = false
    await vue.nextTick()
    state.opened = true
    assert.equal(state.query, '')
    assert.equal(state.nodes.length, 32)
    assert.equal(state.caption, '普通站点1、北区末站')
    assert.match(multi.template, /@reach-bottom="append"/)
    assert.match(multi.template, /@more="append"/)
    const clear = multi.template.match(/<MobileAction\b[^>]*>清空<\/MobileAction>/)[0]
    const render = vue.compile(clear, { isCustomElement: () => true })
    const button = () => render(state, [])
    props.disabled = true
    assert.equal(button().props.disabled, true)
    state.toggle('67')
    assert.deepEqual(state.model, ['1', '67'])
    props.disabled = false
    assert.equal(button().props.disabled, false)
    button().props.onClick()
    assert.deepEqual(state.model, [])
    assert.equal(state.caption, '')
    assert.equal(button().props.disabled, true)
    assert.equal(state.nodes.length, 32)
  })
}
