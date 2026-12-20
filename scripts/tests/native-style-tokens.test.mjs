import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const source = readFileSync(new URL('../../packages/mobile-core/src/native-style-tokens.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { resolveNativeStyleAliases, nativeWorkbenchMetrics } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))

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

test('workbench sizes match the H5 content viewport without double-counting system insets', () => {
  const portrait = nativeWorkbenchMetrics(393, 830, 32, 28)
  assert.equal(portrait['--mobile-header-title-size'], '20px')
  assert.equal(portrait['--mobile-header-padding-top'], '52px')
  assert.equal(portrait['--mobile-workspace-card-padding'], '14.148px')
  assert.equal(portrait['--mobile-login-top'], '93.6px')
  assert.equal(portrait['--mobile-login-block-gap'], '26.95px')
  assert.equal(nativeWorkbenchMetrics(392, 828, 39, 19)['--mobile-login-block-gap'], portrait['--mobile-login-block-gap'])
  assert.equal(nativeWorkbenchMetrics(430, 1080, 40, 24)['--mobile-login-block-gap'], '32px')
  assert.equal(nativeWorkbenchMetrics(360, 640, 0, 0)['--mobile-header-title-size'], '18px')
  const large = nativeWorkbenchMetrics(320, 280, 20, 12, '26px')
  assert.equal(large['--mobile-header-title-size'], '26px')
  assert.equal(large['--mobile-login-top'], '44px')
  assert.equal(large['--mobile-login-block-gap'], '20px')
  assert.ok(Object.values(large).every(value => !value.includes('var(')))
})

test('compact pages retain scaled titles and the single status bar inset', () => {
  const metrics = nativeWorkbenchMetrics(393, 830, 32, 28, undefined, true)
  assert.equal(metrics['--mobile-header-title-size'], '18px')
  assert.equal(metrics['--mobile-header-padding-top'], '44px')
  assert.equal(metrics['--mobile-header-padding-left'], '16px')
  assert.equal(metrics['--mobile-workspace-card-padding'], '12px')
  assert.equal(metrics['--mobile-login-block-gap'], '20px')
  assert.equal(nativeWorkbenchMetrics(320, 280, 20, 12, '24px', true)['--mobile-header-title-size'], '24px')
})
