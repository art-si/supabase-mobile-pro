import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, ref, watch } from 'vue'

const component = readFileSync(new URL('../../packages/mobile-core/src/components/MobileModuleWorkbench.vue', import.meta.url), 'utf8')
const settings = component.slice(component.indexOf('const appearance ='), component.indexOf('function switchApp'))
const openSettings = /^function openSettings\(\) \{[\s\S]*?^\}/m.exec(component)?.[0]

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
