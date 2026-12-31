import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, ref, watch } from 'vue'

const component = coreSource('components/MobileModuleWorkbench.vue')
const settings = component.slice(component.indexOf('const appearance ='), component.indexOf('function switchApp'))
const openSettings = /^function openSettings\(\) \{[\s\S]*?^\}/m.exec(component)?.[0]

test('a refreshed directory retains the selected group only while it is available', async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const group = ref('费用')
  const features = ref([{ group: '费用' }, { group: '应收' }])
  const groups = component.slice(component.indexOf('const groups ='), component.indexOf('const needle ='))
  const mount = Function('features', 'group', 'computed', 'watch', groups)
  scope.run(() => mount(features, group, computed, watch))
  assert.equal(group.value, '费用')
  features.value = [{ group: '应收' }]
  await nextTick()
  assert.equal(group.value, '全部')
})

test('workspace resets both directory filters on account or module change', t => {
  const page = readFileSync(new URL('../../modules/supabase-mobile-workspace/src/pages/tools/Query.vue', import.meta.url), 'utf8')
  assert.match(page, /v-model:group="directoryGroup" v-model:keyword="directoryKeyword"/)
  const scope = effectScope()
  t.after(() => scope.stop())
  const session = ref('first')
  const script = page.slice(page.indexOf('const code ='), page.indexOf('const view ='))
  const mount = Function('sessionAccount', 'ref', 'watch', script + '\nreturn [code, directoryGroup, directoryKeyword]')
  const [code, group, keyword] = scope.run(() => mount(session, ref, watch))
  code.value = 'fms'
  for (const [target, next] of [[session, 'second'], [code, 'tms']]) {
    group.value = '费用'
    keyword.value = '出差'
    target.value = next
    assert.deepEqual([group.value, keyword.value], ['全部', ''])
  }
})

test('opening appearance starts at the top and dismissing it restores the account scroll after rendering', async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const positions = []
  const window = { scrollY: 137, scrollTo: (_, y) => positions.push(y) }
  const props = {}
  let layer
  const register = (active, close) => { layer = { active, close } }
  const { outputText } = ts.transpileModule(settings + '\n' + openSettings, {
    compilerOptions: { target: ts.ScriptTarget.ESNext }
  })
  const setup = Function('window', 'props', 'ref', 'watch', 'computed', 'tab', 'useWeixinBackLayer',
    outputText + '\nreturn openSettings')
  const open = scope.run(() => setup(window, props, ref, watch, computed, ref('mine'), register))
  open()
  assert.ok(layer.active())
  assert.deepEqual(positions, [])
  await nextTick()
  assert.deepEqual(positions, [0])
  window.scrollY = 24
  layer.close()
  assert.equal(layer.active(), false)
  assert.deepEqual(positions, [0])
  await nextTick()
  assert.deepEqual(positions, [0, 137])
  let delegated = false
  props.onAppearance = () => { delegated = true }
  open()
  await nextTick()
  assert.ok(delegated)
  assert.equal(layer.active(), false)
  assert.deepEqual(positions, [0, 137])
  assert.match(component, /guard-system-back :back-action="closeSettings"/)
})
