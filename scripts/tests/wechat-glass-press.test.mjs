import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function harness(tinted = false) {
  const callbacks = [], watchers = [], cleanups = []
  const owner = {}, palette = { value: { '--mobile-workspace-accent': '#106953' } }
  let active = true, tick, time = 200
  const query = {
    in(scope) { assert.equal(scope, owner); return this },
    select(selector) { assert.equal(selector, '.button'); return this },
    boundingClientRect(cb) { callbacks.push(cb); return this },
    exec() {}
  }
  const mocks = {
    vue: {
      inject: () => palette, getCurrentInstance: () => ({ proxy: owner }),
      shallowRef: () => ({ value: undefined }),
      watch: (_, fn) => watchers.push(fn), onBeforeUnmount: fn => cleanups.push(fn)
    },
    './system-insets': {}, './glass-binding': { bindGlass: () => 1 },
    './frame-scheduler': { createFrameScheduler: render => ({
      schedule() { tick = render }, cancel() { tick = undefined }
    }) }
  }
  function load(name) {
    if (mocks[name]) return mocks[name]
    const source = readFileSync(new URL('../../packages/mobile-core/src/' + name + '.ts', import.meta.url), 'utf8')
    const { outputText } = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
    } })
    const api = {}
    Function('exports', 'require', 'Date', 'uni', outputText)(api, load,
      { now: () => time }, { createSelectorQuery: () => query })
    return api
  }
  const button = load('wechat-glass-press').useWechatGlassPress('.button', () => active, () => true, () => tinted)
  return {
    button, palette, callbacks,
    disable() { active = false; watchers.forEach(fn => fn(false)) },
    unmount() { cleanups.forEach(fn => fn()) },
    frames(n) {
      for (let i = 0; i < n && tick; i++) {
        time += 16
        const next = tick
        tick = undefined
        next()
      }
    }
  }
}
const touch = (clientX, identifier = 2) => ({ touches: [{ clientX, clientY: 42, identifier }] })
const icon = { width: 44, height: 44, left: 10, top: 20 }

test('late WeChat measurements cannot revive a released, interrupted or detached button', () => {
  for (const stop of [h => h.button.end(), h => h.button.cancel(), h => h.disable(), h => h.unmount(),
    h => h.button.move(touch(50, 3)), h => h.button.move({ touches: [...touch(40).touches, ...touch(50, 3).touches] })]) {
    const h = harness()
    h.button.start(touch(32))
    stop(h)
    h.callbacks[0](icon)
    h.frames(10)
    assert.equal(h.button.style, undefined)
  }
})

test('WeChat button uses the latest gesture and buffers movement in scoped coordinates', () => {
  const h = harness()
  h.button.start(touch(30))
  h.button.end()
  h.button.start(touch(32))
  h.button.move(touch(76))
  h.callbacks[0](icon)
  assert.equal(h.button.style, undefined)
  h.callbacks[1]([icon])
  h.frames(45)
  assert.match(h.button.style.transform, /^translate\(7\.37px,0\.00px\) scale\(1\.17/)
  const light = h.button.style.backgroundImage
  assert.match(light, / at 22\.0px 22\.0px,/)
  assert.equal(light.match(/rgba\(/g).length, 13)
  h.palette.value['--mobile-glass-track'] = '#34353b'
  assert.notEqual(h.button.style.backgroundImage, light)
  h.button.end()
  h.frames(360)
  assert.equal(h.button.style, undefined)
})

test('wide primary stays still until the finger leaves, and disabling it clears active frames', () => {
  const h = harness(true)
  h.button.start(touch(170))
  h.callbacks[0]({ ...icon, width: 320, height: 48 })
  h.button.move(touch(265))
  h.frames(50)
  assert.match(h.button.style.transform, /^translate\(0\.00px,0\.00px\) scale\(1\.0[34]/)
  h.button.move(touch(356))
  h.frames(50)
  assert.match(h.button.style.transform, /^translate\([1-9]/)
  h.disable()
  h.frames(100)
  assert.equal(h.button.style, undefined)
  h.button.start(touch(10))
  assert.equal(h.callbacks.length, 1)
})
