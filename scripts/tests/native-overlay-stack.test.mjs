import { coreSource } from '../mobile-core-source.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
const source = coreSource('native-overlay-stack.ts')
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

test('one Back cannot also dismiss the discard dialog it opens or the sheet below it', async () => {
  const stack = createNativeOverlayStack()
  const sheet = Symbol(), discard = Symbol()
  stack.activate(sheet, 140)
  const dismissSheet = () => stack.handleBack(sheet, () => stack.activate(discard, 70))
  const cancel = () => stack.handleBack(discard, () => stack.deactivate(discard))
  assert.equal(dismissSheet(), true)
  assert.equal(cancel(), false)
  await Promise.resolve()
  assert.equal(stack.isTop(discard), true)
  assert.equal(cancel(), true)
  assert.equal(dismissSheet(), false)
  await Promise.resolve()
  assert.equal(stack.isTop(sheet), true)
})

test('a pending Back is ignored if its owner is covered or removed', async () => {
  const stack = createNativeOverlayStack()
  const sheet = Symbol(), cover = Symbol()
  let dismissed = 0
  stack.activate(sheet, 70)
  stack.handleBack(sheet, () => dismissed++)
  stack.activate(cover, 70)
  await Promise.resolve()
  stack.handleBack(cover, () => dismissed++)
  stack.deactivate(cover)
  await Promise.resolve()
  assert.equal(dismissed, 0)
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
