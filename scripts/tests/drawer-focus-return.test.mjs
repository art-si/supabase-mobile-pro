import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

// uni-app H5 can replace the previous invalidation handler for a single watch.
// A retained surface then prevents the next, unrelated dialog restoring focus.
test('closing a searchable drawer releases its layer and pending focus listener together', () => {
  const file = new URL('../../packages/mobile-core/src/components/MobileBottomSheet.vue', import.meta.url)
  const source = readFileSync(file, 'utf8')
  const watchBody = source.slice(source.indexOf('watch(panel,'), source.indexOf('watch([visible, panel,'))
  const { outputText } = ts.transpileModule(watchBody, { compilerOptions: { target: ts.ScriptTarget.ES2022 } })
  const layers = new Set()
  let update
  let release
  class Frame extends EventTarget {
    closest() { return this }
    contains() { return false }
  }
  const register = frame => {
    layers.add(frame)
    return () => layers.delete(frame)
  }
  Function('watch', 'HTMLElement', 'panel', 'document', 'vueDrawer', 'visible', 'props', 'registerDrawerSurface',
    'nextTick', 'focusDrawerTarget', outputText)(
    (_, callback) => { update = callback }, Frame, {}, {}, { value: true }, {}, { initialFocus: 'input' },
    register, () => assert.fail('stale focus callback'), () => {})
  for (let i = 0; i < 3; i++) {
    const frame = new Frame()
    update(frame, undefined, fn => { release = fn })
    assert.equal(layers.size, 1)
    release()
    assert.equal(layers.size, 0)
    frame.isConnected = true
    frame.contains = () => true
    frame.dispatchEvent(new Event('focusin'))
  }
})
