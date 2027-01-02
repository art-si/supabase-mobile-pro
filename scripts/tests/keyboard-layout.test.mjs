import assert from 'node:assert/strict'
import { test } from 'node:test'
import { editingHeight, keyboardFrame, suggestionHeight } from '../../packages/mobile-core/src/utils/forms/keyboard-layout.ts'
import { coreSource } from '../mobile-core-source.mjs'
import ts from 'typescript'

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

test('web search includes its joined inset and preserves the current row across pagination', () => {
  const source = coreSource('visible-viewport.ts')
  const { outputText } = ts.transpileModule(source.slice(source.indexOf('export function fitSuggestionList(')), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const api = {}, host = Object.assign(new EventTarget(), { innerHeight: 815 })
  const style = { paddingBottom: '6px', borderBottomWidth: '0px', removeProperty() {} }
  Function('exports', 'window', 'getComputedStyle', 'suggestionHeight', 'cancelAnimationFrame', outputText)(
    api, host, () => style, suggestionHeight, () => {})
  const list = {
    style, scrollTop: 0, getBoundingClientRect: () => ({ width: 358, top: 170 }),
    querySelectorAll: () => heights.map((_, i) => ({
      getBoundingClientRect: () => ({ bottom: 174 + heights.slice(0,i+1).reduce((a,b) => a+b,0) - list.scrollTop })
    }))
  }
  const heights = [68.5,68.5,68.5]
  for (const [count,scroll,size] of [[3,0,216],[4,0,284],[10,0,284],[20,450,284]]) {
    while (heights.length < count) heights.push(68.5)
    list.scrollTop = scroll
    const release = api.fitSuggestionList(list)
    assert.equal(list.style.maxHeight, size + 'px')
    assert.equal(list.scrollTop, scroll)
    release()
  }
})
