import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { computed, ref, shallowRef, watch } from 'vue'

// Run the native branch with deterministic renderer frames. No real timers,
// window or device storage are needed to exercise cached page lifecycles.
function harness() {
  const callbacks = {}
  const tasks = new Set()
  const settings = { motion: '滑动' }
  const schedule = fn => { tasks.add(fn); return fn }
  const hooks = {
    onShow: fn => { callbacks.show = fn },
    onHide: fn => { callbacks.hide = fn },
    onMounted: fn => { callbacks.mount = fn },
    onBeforeUnmount: fn => { callbacks.unmount = fn },
  }
  const modules = {
    vue: { computed, ref, shallowRef, watch, ...hooks },
    '@dcloudio/uni-app': hooks,
    './display-settings': { useDisplaySettings: () => ({ settings }) },
  }
  let now = 0
  for (const name of ['frame-scheduler', 'native-motion']) {
    const source = readFileSync(new URL('../../packages/mobile-core/src/' + name + '.ts', import.meta.url), 'utf8')
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
    const exports = {}
    runInNewContext(code.outputText, {
      exports, require: id => modules[id], setTimeout: schedule, clearTimeout: fn => tasks.delete(fn),
      Date: { now: () => now }, uni: { getWindowInfo: () => ({ windowWidth: 393 }) },
    })
    modules['./' + name] = exports
  }
  function frame() {
    for (const task of [...tasks]) { tasks.delete(task); task() }
  }
  return { ...modules['./native-motion'], callbacks, settings, frame, tasks, expire: () => { now += 2600 } }
}

test('a native tab enters one width, can reverse immediately and clears styles after settling', () => {
  const { rememberNativeTab: tap, useSceneMotion, callbacks, frame, tasks } = harness()
  const tab = ref('first')
  const style = useSceneMotion(() => tab.value)
  callbacks.mount()
  assert.equal(style.value.transform, undefined)
  tap('last', 4)
  tab.value = 'last'
  assert.equal(style.value.transform, 'translateX(393px)')
  assert.equal(style.value.transitionDuration, '0ms')
  frame()
  tap('first', -4)
  tab.value = 'first'
  assert.equal(style.value.transform, 'translateX(-393px)')
  frame()
  frame()
  assert.equal(style.value.transitionDuration, '300ms')
  assert.equal(style.value.transform, 'translateX(0px)')
  frame()
  assert.equal(style.value.transform, undefined)
  assert.equal(tasks.size, 0)
})

test('only a matching native destination consumes the tap, respects fade and cancels on hide', () => {
  const { rememberNativeTab: tap, useSceneMotion, callbacks, settings, tasks, frame, expire } = harness()
  settings.motion = '淡入'
  tap('mine', 1)
  const style = useSceneMotion(() => 'mine')
  assert.equal(style.value.opacity, 0)
  assert.equal(tasks.size, 0)
  callbacks.mount()
  frame()
  frame()
  assert.equal(style.value.transitionDuration, '220ms')
  callbacks.hide()
  assert.equal(tasks.size, 0)
  for (const args of [['other', 1], ['mine', 0], ['mine', 1, true]]) {
    tap(...args)
    callbacks.show()
    assert.equal(style.value.opacity, undefined)
  }
  tap('mine', 1)
  expire()
  callbacks.show()
  assert.equal(style.value.opacity, undefined)
  tap('mine', 1)
  callbacks.show()
  assert.equal(style.value.opacity, 0)
  callbacks.unmount()
  assert.equal(tasks.size, 0)
})
