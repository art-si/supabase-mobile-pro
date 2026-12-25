import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { compileString } from 'sass'
import ts from 'typescript'
async function loadNativeModule(name) {
  const source = readFileSync(new URL('../../packages/mobile-core/src/' + name + '.ts', import.meta.url), 'utf8')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  return import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))
}
const { resolveNativeStyleAliases, nativeWorkbenchMetrics, nativeReadingMetrics, nativeReadingStyle } = await loadNativeModule('native-style-tokens')
const { nativeActionMaterial, nativeActionLabelClasses } = await loadNativeModule('native-action-label')

test('bound action classes switch lens and label together without styling destructive actions', () => {
  for (const [tone, material] of [['primary', 'tinted'], ['secondary', 'clear'], ['danger', undefined]]) {
    const classes = ['grow', [{ [tone]: true, disabled: false }, 'stack']]
    assert.equal(nativeActionMaterial(classes), material)
    assert.deepEqual(nativeActionLabelClasses(classes), ['mobile-action__label--' + tone])
  }
  assert.equal(nativeActionMaterial({ primary: false, 'save-secondary-action': true }), 'clear')
  assert.equal(nativeActionMaterial(['primary', { danger: true }]), undefined)
  assert.equal(nativeActionMaterial(['row', 'primary-link']), undefined)
})

test('reading screens keep H5 typography, responsive card geometry and accessible controls', () => {
  const normal = nativeReadingMetrics({ '--mobile-window-width': '361px' }, false)
  const roles = readFileSync(new URL('../../packages/mobile-core/src/styles/typography.scss', import.meta.url), 'utf8')
    .split('$reading-roles: (')[1].split(');')[0]
  for (const role of ['title', 'subtitle', 'heading', 'body', 'action', 'nav']) {
    const size = roles.match(new RegExp(role + ': [(]([0-9]+),'))[1]
    assert.equal(normal['--mobile-type-' + role], size + 'px')
  }
  assert.equal(normal['--mobile-header-title-size'], '16px')
  assert.equal(normal['--mobile-workspace-card-padding'], '14.44px')
  assert.equal(normal['--mobile-workspace-card-radius'], '28px')
  assert.equal(normal['--tms-control-height'], '48px')
  const large = nativeReadingMetrics({ '--mobile-text-scale': '1.5', '--mobile-window-width': '320px' }, true)
  assert.equal(large['--mobile-header-title-size'], '27px')
  assert.equal(large['--mobile-type-body'], '21px')
  assert.equal(large['--mobile-workspace-card-padding'], '14px')
  assert.equal(large['--tms-control-height'], '51px')
  assert.equal(nativeReadingMetrics({ '--mobile-window-width': '430px' }, false)['--mobile-workspace-card-padding'], '16px')
})

test('reading preset shares brand, group shape and header geometry with the stylesheet', () => {
  const palette = {
    canvas: '#101010', surface: '#212121', subtle: '#333333', ink: '#fafafa', muted: '#eeeeee', line: '#343434',
    accent: '#8877dd', accentRgb: '136,119,221', accentSurface: '#412389', onAccent: '#ffffff',
    warning: '#fb9888', warningSurface: '#ee9875', danger: '#ff8989'
  }
  const css = compileString(`@use 'reading'; .page {
    @include reading.tokens('example', ${Object.values(palette).map(v => JSON.stringify(v)).join(',')});
  }`, {
    loadPaths: [fileURLToPath(new URL('../../packages/mobile-core/src/styles/', import.meta.url))],
    silenceDeprecations: ['if-function']
  }).css
  const values = Object.fromEntries([...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1],m[2]]))
  const style = nativeReadingStyle({
    '--mobile-safe-top': '35px', '--mobile-page-inset-left': '20px', '--mobile-page-inset-right': '17px',
    '--mobile-multiline-content-height': '124px'
  }, false, palette)
  assert.equal(values['--mobile-group-radius'], 'var(--example-card-radius)')
  assert.equal(style['--mobile-group-radius'], values['--example-card-radius'])
  for (const role of ['workspace-ink', 'workspace-accent', 'workspace-accent-surface', 'workspace-line',
    'workspace-canvas', 'workspace-surface', 'header-content-height', 'segmented-radius', 'header-accessory-size']) {
    const key = '--mobile-' + role
    assert.ok(values[key], key)
    assert.equal(style[key], values[key], key)
  }
  assert.equal(style['--mobile-header-padding-top'], '41px')
  assert.equal(style['--mobile-header-padding-left'], '20px')
  assert.equal(style['--mobile-header-padding-right'], '17px')
  assert.equal(style['--mobile-field-grouped-textarea-height'], '124px')
  assert.equal(style['--mobile-header-accessory-background'], palette.surface)
  assert.equal(nativeReadingStyle({}, true, palette)['--mobile-header-accessory-background'], palette.accentSurface)
  assert.ok(Object.values(style).every(value => !value.includes('var(')))
})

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
