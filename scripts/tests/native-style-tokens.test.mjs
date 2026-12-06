import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const source = readFileSync(new URL('../../packages/mobile-core/src/native-style-tokens.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { resolveNativeStyleAliases } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))

test('native aliases follow the shared text scale and safe inset without nested CSS var values', () => {
  const aliases = { '--app-caption': '--mobile-type-caption', '--header-caption': '--app-caption', '--header-left': '--safe-left' }
  assert.deepEqual(resolveNativeStyleAliases({ '--mobile-type-caption': '12px', '--safe-left': '16px' }, aliases), {
    '--app-caption': '12px', '--header-caption': '12px', '--header-left': '16px'
  })
  assert.equal(resolveNativeStyleAliases({ '--mobile-type-caption': '18px' }, aliases)['--header-caption'], '18px')
})

test('missing inputs and cycles cannot overwrite existing consumer tokens', () => {
  const aliases = { '--a': '--b', '--b': '--a', '--missing': '--unknown', '--custom': '--source', '--unsafe': '--unresolved' }
  assert.deepEqual(resolveNativeStyleAliases({ '--custom': '14px', '--source': '20px', '--unresolved': 'var(--other)' }, aliases), {})
})
