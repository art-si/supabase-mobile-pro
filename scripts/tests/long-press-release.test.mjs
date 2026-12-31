import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import { effectScope, onScopeDispose, shallowRef, watch } from 'vue'
import { glassScript } from './glass-platform.mjs'

const source = coreSource('long-press-action.ts')
const compiled = ts.transpileModule(glassScript(source, 'H5'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText

function fixture(t) {
  let now = 0
  const api = {}
  const document = new EventTarget()
  const card = new EventTarget()
  card.closest = () => null
  const vue = { onScopeDispose, watch, inject: (_, fallback) => fallback, provide() {} }
  Function('exports', 'require', 'document', 'Date', compiled)(api, () => vue, document, { now: () => now })
  const scope = effectScope()
  t.after(() => scope.stop())
  const gesture = scope.run(() => api.useLongPressAction(() => {}, () => true, shallowRef(card)))
  gesture.hold()
  gesture.release()
  function click(target = document, detail = 1) {
    return target.dispatchEvent(Object.assign(new Event('click', { cancelable: true }), { detail }))
  }
  return { gesture, document, card, click, advance: ms => { now += ms }, dispose: () => scope.stop() }
}

test('a release retargeted to the confirmation mask is swallowed once even after 4731 ms', t => {
  const { document, click, advance, gesture } = fixture(t)
  let dismissed = 0
  document.addEventListener('click', () => dismissed++)
  advance(4731)
  assert.equal(gesture.allowClick(), true, 'the short native tap guard has already expired')
  assert.equal(click(), false)
  assert.equal(dismissed, 0)
  assert.equal(click(), true)
  assert.equal(dismissed, 1)
})

for (const type of ['pointerdown', 'touchstart', 'keydown']) {
  test(type + ' starts an independent interaction immediately', t => {
    const { gesture, document, card, click } = fixture(t)
    document.dispatchEvent(new Event(type))
    assert.equal(gesture.allowClick(), true)
    assert.equal(click(), true)
    assert.equal(click(card), true)
  })
}

test('accessible activation works on the dialog and on a guarded card', t => {
  const { gesture, document, card, click } = fixture(t)
  assert.equal(click(document, 0), true)
  assert.equal(click(card, 0), true)
  assert.equal(gesture.allowClick(), true)
})

test('replacing a card or unmounting it clears pending document interception', t => {
  const { gesture, card, click, dispose } = fixture(t)
  gesture.reset()
  assert.equal(click(), true)
  gesture.hold()
  gesture.release()
  dispose()
  assert.equal(click(), true)
  assert.equal(click(card), true)
})
