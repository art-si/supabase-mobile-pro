import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { compileString } from 'sass'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')

test('appearance values reserve room for their labels and reset action on Vapor', () => {
  const parts = ['MobileThemePicker', 'MobilePickerTrigger', 'MobileAppearanceSettings'].map(componentCss)
  const css = platform => parts.map(part => preprocess(part, platform, { type: 'css' })).join('\n')
  for (const target of ['APP_ANDROID', 'APP_HARMONY']) {
    const native = css({ APP: true, [target]: true, VUE3_VAPOR: true })
    assert.doesNotMatch(native, /max-width:\s*\d+%/)
    assert.match(native, /\.theme-picker__current\s*\{[^}]*\bwidth:\s*48%/)
    assert.match(native, /\.mobile-picker-trigger__current\s*\{[^}]*\bwidth:\s*60%/)
    assert.doesNotMatch(native, /\.theme-picker__palette\s+\.theme-picker__choice/)
    assert.match(native, /\.theme-picker__choice\.mobile-row\.mobile-action\s*\{[^}]*min-width:\s*44px/)
    assert.doesNotMatch(native, /\.mobile-appearance-settings[^{}]*\{[^}]*\bgap:/)
  }
  const web = css({ H5: true })
  assert.match(web, /max-width:\s*48%/)
  assert.match(web, /max-width:\s*60%/)
  assert.match(web, /\.theme-picker__palette\s+\.theme-picker__choice/)
})

function componentCss(name) {
  const url = new URL('../../packages/mobile-core/src/components/' + name + '.vue', import.meta.url)
  const style = readFileSync(url, 'utf8').match(/<style\b[^>]*>([\s\S]*?)<\/style>/)
  assert.ok(style, name + ' is missing its component styles')
  const loadPaths = [fileURLToPath(new URL('../../node_modules/', import.meta.url))]
  return compileString(style[1], { url, loadPaths, quietDeps: true, silenceDeprecations: ['if-function'] }).css
}

function radius(css, name) {
  const blocks = css.split('.' + name + ' {').slice(1).map(block => block.split('}')[0])
  const value = blocks.map(block => block.match(/border-radius: ([\d.]+)px/)?.[1]).find(Boolean)
  assert.ok(value, name + ' is missing a radius')
  return Number(value)
}

test('native glass login, input and textarea retain their material without painting a second focus border', () => {
  const login = componentCss('MobileLogin')
  const field = componentCss('MobileField')
  const single = radius(field, 'mobile-field__input-wrap--frost')
  const multi = radius(field, 'mobile-field__textarea-wrap--frost')
  assert.equal(single, 24)
  assert.equal(radius(login, 'login-wb-lens'), single)
  assert.ok(multi < single)
  assert.doesNotMatch(field, /\.mobile-field__focus-ring|\.mobile-field__control--focused/)
  assert.doesNotMatch(login, /\.login-form__field--focused|\.login-wb-field-focused/)
  assert.match(field, /\.mobile-field__control--error[^}]*border-color:/)
  assert.match(field, /\.mobile-field__clear\.mobile-action:focus-visible[^}]*outline:/)
  assert.match(login, /\.login-wb-lens \{[^}]*border-color: var\(--mobile-glass-field-edge, var\(--mobile-glass-panel-edge, var\(--mobile-workspace-line,[^}]*height: 48px;/)
})

test('Vapor glass uses the dark-aware shell material without overriding the primary ink', () => {
  const field = componentCss('MobileField')
  const action = componentCss('MobileAction')
  for (const frame of ['mobile-field__input-wrap--frost', 'mobile-field__textarea-wrap--frost']) {
    const rule = field.split('.' + frame + ' {')[1].split('}')[0]
    assert.match(rule, /--mobile-glass-field-fill, var\(--mobile-glass-panel-fill/)
    assert.match(rule, /--mobile-glass-field-edge, var\(--mobile-glass-panel-edge/)
  }
  const lens = action.split('.mobile-action--lens {')[1].split('}')[0]
  assert.match(lens, /box-shadow:/)
  assert.match(lens, /border-width: 0;/, 'the inner rim must not increase native button height')
  assert.doesNotMatch(lens, /(^|\n)\s*(color|background-color):/)
})

test('appearance rows share the group lens while standalone skin cards retain selection', () => {
  const loadPaths = ['../../packages/mobile-core/src/styles/', '../../node_modules/']
    .map(dir => fileURLToPath(new URL(dir, import.meta.url)))
  const css = compileString("@use 'glass-controls' as glass; @include glass.controls('.mobile-page', 'mobile');", {
    loadPaths, quietDeps: true, silenceDeprecations: ['if-function']
  }).css
  const selector = css.match(/--mobile-glass-cards:\s*([^;]+)/)?.[1] || ''
  assert.match(selector, /\.theme-picker__choice/)
  assert.match(selector, /:not\([^)]*\.mobile-group\s*>\s*\.mobile-row/)
  assert.match(css, /\.theme-picker__choice\.mobile-action:not\(\.mobile-row\)\.theme-picker__choice--selected/)
  const alpha = Number(css.match(/--mobile-glass-card-edge-alpha:\s*([\d.]+)/)?.[1])
  assert.ok(alpha > 0 && alpha <= .16, 'dark business surfaces need a subtle edge')
})

test('native multi-choice sheets give text nodes their own theme colors', () => {
  const css = componentCss('MobileMultiChoice')
  for (const [part, token] of [['name', 'ink'], ['add-label', 'accent'], ['hint', 'muted']]) {
    const rule = css.split('.mobile-multi-choice__' + part + ' {').at(-1).split('}')[0]
    assert.ok(rule.includes('color: var(--mobile-workspace-' + token + ','), part + ' must not rely on button color inheritance')
  }
})

test('editable date, comment and conversation fields do not draw an extra focus frame', () => {
  const input = componentCss('MobileDateField')
  assert.doesNotMatch(input, /\.mobile-date__frame--focus/)
  const source = readFileSync(new URL('../../packages/mobile-core/src/components/MobileDateField.vue', import.meta.url), 'utf8')
  assert.match(source, /<MobileField\b[^>]*:error="error"/)
  assert.match(source, /<template #suffix>/)
  assert.doesNotMatch(source, /<input\b|mobile-date__frame/)
  assert.match(componentCss('MobileField'), /\.mobile-field__control--error[^}]*border-color:/)
  assert.match(input, /\.mobile-date__action:focus-visible/)
  assert.doesNotMatch(componentCss('MobileCommentComposer'), /\.mobile-comment-composer__focus-ring|\.mobile-comment-composer:focus-within/)
  assert.doesNotMatch(componentCss('MobileConversation'), /\.conversation__composer(?:--focused|:focus-within)/)
  assert.doesNotMatch(componentCss('MobileAssistantComposer'), /\.composer:focus-within/)
})
