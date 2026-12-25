import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../../packages/mobile-core/src/glass-binding.ts', import.meta.url), 'utf8')
function adapter(bindGlass) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const exports = {}
  runInNewContext(outputText, { exports, require: () => ({ bindGlass }), console: { warn() {} } })
  return exports.bindGlass
}

test('preserves native retry, reduced motion and attached responses', () => {
  const modes = [-1, 0, 1]
  const bind = adapter((...args) => {
    assert.deepEqual(args, ['rail', 'lens', true])
    return modes.shift()
  })
  for (const expected of [-1, 0, 1]) assert.equal(bind('rail', 'lens', true), expected)
})

test('unregistered Android plugin falls back without throwing in subsequent frames', () => {
  let calls = 0
  const bind = adapter(() => { calls++; throw new Error('missing UTS module') })
  for (const active of [true, true, false, true]) assert.equal(bind('rail', 'lens', active), 1)
  assert.equal(calls, 1)
})
