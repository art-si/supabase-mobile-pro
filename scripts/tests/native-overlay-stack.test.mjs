import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const source = readFileSync(new URL('../../packages/mobile-core/src/native-overlay-stack.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { createNativeOverlayStack } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))

test('nested native layers rise above their actual parent and own Back independently', () => {
  const stack = createNativeOverlayStack()
  assert.equal(stack.hasActive(), false)
  const comments = Symbol(), emoji = Symbol(), confirm = Symbol()
  assert.equal(stack.activate(comments, 140), 140)
  assert.equal(stack.activate(emoji, 90), 150)
  assert.equal(stack.isTop(comments), false)
  assert.equal(stack.isTop(emoji), true)
  assert.equal(stack.activate(confirm, 70), 160)
  stack.deactivate(confirm)
  assert.equal(stack.isTop(emoji), true)
  stack.deactivate(emoji)
  assert.equal(stack.hasActive(), true)
  assert.equal(stack.isTop(comments), true)
  stack.deactivate(comments)
  assert.equal(stack.hasActive(), false)
  assert.equal(stack.isTop(comments), false)
  assert.equal(stack.activate(emoji, 90), 90)
})

test('repeated activation, cleanup and independent page stacks do not leak layers', () => {
  const first = createNativeOverlayStack(), second = createNativeOverlayStack()
  const key = Symbol(), sibling = Symbol()
  assert.equal(first.activate(key, 140), 140)
  assert.equal(first.activate(key, 140), 140)
  assert.equal(second.activate(sibling, 40), 40)
  first.deactivate(key)
  first.deactivate(key)
  assert.equal(first.activate(sibling, 40), 40)
  assert.equal(second.isTop(sibling), true)
})
