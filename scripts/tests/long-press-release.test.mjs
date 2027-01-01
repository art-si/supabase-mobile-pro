import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import { effectScope, onScopeDispose, shallowRef, watch } from 'vue'
import { glassScript } from './glass-platform.mjs'

const source = coreSource('long-press-action.ts')
const compile = platform => ts.transpileModule(glassScript(source, platform), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText

const web = compile('H5')

function fixture(t, compiled = web) {
  let now = 0
  const api = {}
  const document = new EventTarget()
  const card = new EventTarget()
  card.closest = () => null
  const vue = { onScopeDispose, watch, inject: (_, fallback) => fallback, provide() {} }
  Function('exports', 'require', 'document', 'Date', compiled)(api, () => vue, document, { now: () => now })
  const scope = effectScope()
  t.after(() => scope.stop())
  let opened = 0
  const gesture = scope.run(() => api.useLongPressAction(() => opened++, () => true, shallowRef(card)))
  gesture.hold()
  gesture.release()
  function click(target = document, detail = 1) {
    return target.dispatchEvent(Object.assign(new Event('click', { cancelable: true }), { detail }))
  }
  function touch(type, x = 0) {
    const event = { type, timeStamp: now, touches: [{ clientX: x, clientY: 0 }] }
    if (type === 'touchstart') gesture.begin(event)
    else gesture.track(event)
  }
  return { gesture, document, card, click, touch, opened: () => opened, advance: ms => { now += ms }, dispose: () => scope.stop() }
}

test('a delayed timer between the start and end of a 1 ms tap does not reopen the dialog', t => {
  const { gesture, card, click, document, advance, touch, opened } = fixture(t)
  document.dispatchEvent(new Event('pointerdown'))
  advance(21047)
  touch('touchstart')
  advance(672)
  gesture.hold({ type: 'longpress' })
  advance(673)
  gesture.release({ type: 'touchend', timeStamp: 21048 })
  assert.equal(opened(), 1, 'only the initial hold from the fixture')
  assert.equal(click(card), true)
  assert.equal(gesture.allowClick(), true)
})

for (const platform of ['APP_HARMONY', 'APP_ANDROID']) {
  test(platform + ' never prompts during a swipe or after a cancelled touch', t => {
    const { gesture, touch, opened, advance } = fixture(t, compile(platform))
    advance(1000)
    for (const action of ['drag', 'drag-then-hold', 'cancel', 'release-away', 'hold']) {
      touch('touchstart')
      if (action === 'drag-then-hold') touch('touchmove', 51)
      gesture.hold({ type: 'longpress' })
      assert.equal(opened(), 1, 'recognizer fires before release')
      if (action === 'drag') touch('touchmove', 35)
      if (action === 'cancel') gesture.cancel()
      gesture.release({ type: 'touchend', changedTouches: [{ clientX: action === 'release-away' ? 44 : 2, clientY: 1 }] })
      assert.equal(opened(), action === 'hold' ? 2 : 1, action)
      assert.equal(gesture.allowClick(), action !== 'hold')
    }
  })
}

test('only a sustained stationary contact confirms a timed long press once', t => {
  const { gesture, document, click, touch, opened } = fixture(t)
  for (const result of ['moved', 'cancelled', 'reset', 'held']) {
    document.dispatchEvent(new Event('pointerdown'))
    touch('touchstart')
    gesture.hold({ type: 'longpress' })
    if (result === 'moved') touch('touchmove', 11)
    if (result === 'reset') gesture.reset()
    gesture.release({ type: result === 'cancelled' ? 'touchcancel' : 'touchend', timeStamp: 820 })
    assert.equal(opened(), result === 'held' ? 2 : 1, result)
    assert.equal(click(), result !== 'held', result)
  }
  assert.equal(click(), true)
})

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
