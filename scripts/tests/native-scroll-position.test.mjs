import assert from 'node:assert/strict'
import test from 'node:test'
import { createNativeScrollPosition } from '../../packages/mobile-core/src/utils/platform/native/interaction/native-scroll-position.ts'

test('a native list restores once on the current scroll body, without moving its page', () => {
  const calls = []
  let body = { scrollTop: 729 }
  globalThis.uni = {
    getElementById(id) { assert.equal(id, 'list'); return body },
    pageScrollTo() { assert.fail('must not scroll the page') }
  }
  try {
    const position = createNativeScrollPosition('list')
    position.remember()
    body = { scrollTop: 50, scrollTo: (x, y) => calls.push([x, y]) }
    position.restore()
    position.restore()
    assert.deepEqual(calls, [[0, 729]])

    position.remember()
    position.clear() // Navigation failed.
    position.restore()
    assert.equal(calls.length, 1)

    position.remember()
    position.reset() // A new query supersedes the previous list.
    position.restore()
    assert.deepEqual(calls, [[0, 729], [0, 0]])

    body = null
    position.remember()
    position.reset()
    position.restore()
    assert.equal(calls.length, 2)
  } finally {
    delete globalThis.uni
  }
})
