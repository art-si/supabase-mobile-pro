import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wrappedTextLines } from '../../packages/mobile-core/src/vendor/liquid-glass/dom-snapshot.ts'

function measure(text, rects) {
  const node = { textContent: text }
  const offsets = []
  const lines = wrappedTextLines(node, text, {
    setStart(target, start) {
      assert.equal(target, node)
      offsets.push([start])
    },
    setEnd(target, end) {
      assert.equal(target, node)
      offsets.at(-1).push(end)
    },
    getBoundingClientRect() {
      return rects[offsets.length - 1]
    },
  })
  return { lines, offsets }
}

test('the lens follows browser breaks for Chinese text and uses UTF-16 range offsets', () => {
  const first = { top: 8, left: 4, width: 12 }
  const second = { top: 26, left: 6, width: 12 }
  const { lines, offsets } = measure('中🌊文', [first, { top: 8.5, left: 16, width: 16 }, second])
  assert.deepEqual(offsets, [[0, 1], [1, 3], [3, 4]])
  assert.deepEqual(lines, [{ raw: '中🌊', rect: first }, { raw: '文', rect: second }])
})

test('zero-width markers do not create empty lines or replace the left edge', () => {
  const marker = { top: 0, left: 0, width: 0 }
  const visible = { top: 20, left: 8, width: 14 }
  const { lines } = measure('\u200b甲乙\u200b', [
    marker, { top: 20, left: 22, width: 14 }, visible, { ...marker, top: 20 },
  ])
  assert.deepEqual(lines, [{ raw: '甲乙\u200b', rect: visible }])
  assert.deepEqual(measure('', []).lines, [])
})
