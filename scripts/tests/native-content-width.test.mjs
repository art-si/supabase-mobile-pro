import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import * as Vue from 'vue'
import { coreSource } from '../mobile-core-source.mjs'
import { glassScript } from './glass-platform.mjs'

const script = coreSource('components/MobileSegmented.vue').match(/<script setup[^>]*>([\s\S]*?)<\/script>/)[1]
const options = ['全部', '自然水域', '水库', '钓场', '其他'].map(label => ({ label, value: label }))

function mountRow(platform, observe = true) {
  const code = source => ts.transpileModule(glassScript(source, platform), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const scope = Vue.effectScope()
  const insets = Vue.ref({ '--mobile-window-width': '361px', '--mobile-workspace-inset': '16px', '--mobile-type-name': '13px' })
  const props = Vue.reactive({ contentWidth: true, options, modelValue: '全部' })
  const frames = new Set()
  let mount, unmount, notify, width = 0, disconnected = 0
  const track = { getBoundingClientRect: () => ({ width, height: width ? 48 : 0 }) }
  class Observer {
    constructor(callback) { notify = callback }
    observe(element) { assert.equal(element, track) }
    disconnect() { disconnected++ }
  }
  const surface = {}, scheduler = {}, model = {}
  Function('exports', 'require', 'UniResizeObserver', code(coreSource('native-glass-surface.ts')))(
    surface, () => ({}), observe ? Observer : undefined)
  Function('exports', 'require', code(coreSource('glass-tab-model.ts')))(model, () => ({}))
  Function('exports', 'requestAnimationFrame', 'cancelAnimationFrame', code(coreSource('frame-scheduler.ts')))(
    scheduler, fn => { frames.add(fn); return fn }, fn => frames.delete(fn))
  const deps = {
    vue: { ...Vue, inject: () => insets, onMounted(fn) { mount = fn }, onBeforeUnmount(fn) { unmount = fn } },
    '../native-glass-surface': surface, '../frame-scheduler': scheduler, '../glass-tab-model': model,
    '../display-settings': { useControlGlass: () => Vue.ref(true) },
    '../native-glass-tabs': { useNativeGlassTabs: enabled => ({
      id: 'track', get enabled() { return enabled() }, itemStyle: () => ({}), width: () => width
    }) }
  }
  const uni = { getElementById: id => id === 'track' ? track : null }
  const observer = {}
  Function('exports', 'require', 'uni', code(coreSource('native-glass-width.ts')))(
    observer, name => name.endsWith('frame-scheduler') ? scheduler : surface, uni)
  deps['../native-glass-width'] = observer
  const row = {}
  const setup = Function('exports', 'require', 'defineOptions', 'defineProps', 'defineEmits', 'uni',
    code(script + '\nexport { linear, tabs, optionLayout }'))
  scope.run(() => setup(row, key => deps[key] || {}, () => {}, () => props, () => {}, uni))
  mount()
  return {
    row, insets, frames,
    resize(value) { width = value; notify?.([{ contentRect: track.getBoundingClientRect() }]) },
    frame() { for (const fn of [...frames]) { frames.delete(fn); fn() } },
    bases: () => options.map((option, i) => row.optionLayout(option, i).flexBasis),
    dispose() { unmount(); scope.stop(); assert.equal(frames.size, 0); assert.equal(disconnected, observe ? 1 : 0) }
  }
}

for (const platform of ['APP_HARMONY', 'APP_ANDROID']) {
  test(platform + ' uses the same row and label widths at first layout, resize and large text', async () => {
    const fixture = mountRow(platform)
    const { row, resize, bases, insets } = fixture
    const normal = ['57.4px', '83.4px', '57.4px', '57.4px', '57.4px']
    assert.equal(row.linear.value, true)
    assert.deepEqual(bases(), normal)
    assert.equal(row.tabs.enabled, false)
    resize(329)
    assert.equal(row.linear.value, true)
    assert.equal(row.tabs.enabled, true)
    assert.deepEqual(bases(), normal)
    fixture.frame()
    resize(267)
    assert.equal(row.linear.value, false)
    assert.equal(row.tabs.enabled, false)
    assert.notDeepEqual(bases(), normal)
    resize(268)
    assert.equal(row.linear.value, true)
    assert.deepEqual(bases(), ['48px', '60px', '48px', '48px', '48px'])
    resize(329)
    insets.value['--mobile-type-name'] = '26px'
    await Vue.nextTick()
    assert.equal(row.linear.value, false)
    fixture.dispose()
    resize(800)
    assert.equal(row.linear.value, false)
  })
  test(platform + ' retries a missing width for a bounded number of frames without an observer', () => {
    const fixture = mountRow(platform, false)
    fixture.frame()
    fixture.resize(267)
    fixture.frame()
    assert.equal(fixture.row.linear.value, false)
    fixture.dispose()
    const hidden = mountRow(platform, false)
    for (let i = 0; i < 5; i++) hidden.frame()
    assert.equal(hidden.frames.size, 0)
    hidden.dispose()
  })
}

test('H5 retains its DOM resize and keyboard path without native measurements', () => {
  const web = glassScript(script, 'H5')
  assert.doesNotMatch(web, /measureContent|measuredWidth|native-glass-surface|native-glass-width|frame-scheduler/)
  assert.match(web, /new ResizeObserver\(updateRow\)/)
  assert.match(web, /addEventListener\('keydown', navigate\)/)
})
