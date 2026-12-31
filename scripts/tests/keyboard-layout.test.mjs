import assert from 'node:assert/strict'
import { test } from 'node:test'
import { editingHeight, keyboardFrame, suggestionHeight } from '../../packages/mobile-core/src/utils/forms/keyboard-layout.ts'

test('keyboard overlay, already resized and partially resized yield the same usable space', () => {
  for (const current of [852, 733, 463])
    assert.deepEqual(keyboardFrame(852, current, 389), { height: 463, bottom: current - 463 })
  assert.equal(editingHeight(852, 463, 463, 0), 389)
  assert.equal(editingHeight(852, 852, 443, 20), 389)
  assert.equal(editingHeight(852, 733, 443, 20), 389)
  assert.equal(editingHeight(852, 852, 812, 0), 0)
  assert.equal(keyboardFrame(852, 852, 0).bottom, 0)
})

test('the last complete multiline suggestion fits and oversized rows still scroll', () => {
  assert.equal(suggestionHeight(321, [74, 166, 238, 310.2, 383]), 311)
  assert.equal(suggestionHeight(310, [74, 166, 238, 310.2, 383]), 238)
  assert.equal(suggestionHeight(93, [122]), 93)
  assert.equal(suggestionHeight(-3, [45]), 0)
})
