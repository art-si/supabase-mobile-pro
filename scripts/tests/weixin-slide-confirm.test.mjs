import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { preprocess } from '@dcloudio/uni-cli-shared/lib/preprocess/lib/preprocess.js'
import ts from 'typescript'
import { computed, ref } from 'vue'

const component = readFileSync(new URL('../../packages/mobile-core/src/components/MobileSlideConfirm.vue', import.meta.url), 'utf8')
const script = component.split('<script setup lang="ts">')[1].split('</script>')[0]
const { outputText } = ts.transpileModule(preprocess(script, { MP_WEIXIN: true }, 'js') +
  '\nexport { touchStart, touchMove, touchEnd, cancelTouch, offset, ready, request, asking }',
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })

function control() {
  const owner = {}, callbacks = [], events = [], api = {}, props = {}
  let unmount, changed, now = 1000
  const query = {
    in(scope) { assert.equal(scope, owner); return this },
    select(name) { assert.equal(name, '.slide-confirm__track'); return this },
    boundingClientRect(fn) { callbacks.push(fn); return this },
    exec() {}
  }
  const vue = { ref, computed, getCurrentInstance: () => ({ proxy: owner }),
    watch: (_, fn) => { changed = fn }, onBeforeUnmount: fn => { unmount = fn } }
  runInNewContext(outputText, {
    exports: api, require: name => name === 'vue' ? vue : { useControlGlass: () => ref(true) },
    uni: { createSelectorQuery: () => query }, Date: { now: () => now },
    defineProps: () => props, withDefaults: value => value, defineEmits: () => name => events.push(name)
  })
  return { ...api, events, callbacks, unmount, props, changed, tick(ms) { now += ms } }
}

const track = { left: 80, width: 220 }
const touch = (clientX, identifier = 4) => ({ touches: [{ clientX, identifier }] })
const release = clientX => ({ touches: [], changedTouches: touch(clientX).touches })

test('WeChat slide tracks the first move and confirms only once on release', () => {
  const h = control()
  h.touchStart(touch(100))
  h.touchMove(touch(210))
  h.callbacks[0]([track])
  assert.equal(h.offset.value, 110)
  h.touchMove(touch(275))
  assert.equal(h.ready.value, true)
  assert.deepEqual(h.events, [])
  h.touchEnd(release(275))
  h.touchEnd(release(275))
  h.request()
  assert.equal(h.asking.value, false)
  assert.equal(h.offset.value, 0)
  assert.deepEqual(h.events, ['confirm'])
})

test('late selector results cannot revive a canceled, released, replaced or detached contact', () => {
  for (const stop of [h => h.cancelTouch(), h => h.touchEnd(release(270)), h => h.touchStart(touch(110)),
    h => h.touchMove(touch(270, 9)), h => h.touchMove({ touches: [1, 2] }), h => h.changed(), h => h.unmount()]) {
    const h = control()
    h.touchStart(touch(100))
    h.touchMove(touch(270))
    stop(h)
    h.callbacks[0](track)
    assert.equal(h.offset.value, 0)
    h.touchEnd(release(270))
    assert.deepEqual(h.events, [])
  }
})

test('slow partial drags, missing geometry and touches outside the thumb cannot submit', () => {
  for (const box of [track, null, { width: 90, left: 80 }, { width: 220, left: 5 }]) {
    const h = control()
    h.touchStart(touch(100))
    h.tick(300)
    h.callbacks[0](box)
    h.tick(10)
    h.touchEnd(release(box === track ? 200 : 300))
    assert.deepEqual(h.events, [])
  }
})

test('tap keeps the confirmation dialog and blocked actions never start a drag', () => {
  for (const key of ['busy', 'disabled', 'done', undefined]) {
    const h = control()
    if (key) h.props[key] = true
    h.touchStart(touch(100))
    assert.equal(h.callbacks.length, key ? 0 : 1)
    h.touchEnd(release(100))
    h.request()
    assert.equal(h.asking.value, !key)
    assert.deepEqual(h.events, [])
  }
})
