import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'

function read(path) {
  return coreSource(path)
}
test('Vapor assistant rim follows its host size without unsupported descendant selectors', () => {
  const mark = read('components/MobileAssistantMark.vue')
  assert.doesNotMatch(mark, /\.ai-mark--\w+\s+\.ai-mark__light/)
  for (const [size, radius] of [['small', 14], ['medium', 16]]) {
    assert.ok(mark.includes(`'ai-mark__light--${size}': size === '${size}'`))
    for (const selector of ['ai-mark', 'ai-mark__light']) {
      const rule = mark.split(`.${selector}--${size} {`)[1]?.split('}')[0]
      assert.ok(rule?.includes(`border-radius: ${radius}px`))
    }
  }
})
test('segmented fallback shares the workbench theme track', () => {
  assert.match(read('styles/workbench.scss'), /--mobile-segmented-background:\s*var\(--mobile-directory-segment-track\)/)
})
test('account colors do not form cycles with consumer aliases of the workspace theme', () => {
  const account = read('styles/workbench-controls.scss').split('@mixin account(')[1]
  for (const token of ['canvas', 'surface', 'line']) {
    const value = account.match(new RegExp('--mobile-workspace-' + token + ':([^;]+);'))?.[1]
    assert.ok(value?.includes('--mobile-workspace-account-' + token))
    assert.doesNotMatch(value, /var\(--tms-/)
  }
})
test('disabled menu rows keep their surface transparent instead of drawing the browser default', () => {
  assert.match(read('styles/workbench-material.scss'), /\.mobile-action-menu__row\.mobile-action\[aria-disabled="true"\][\s\S]*?background-color:\s*transparent/)
})
test('status tags and button groups use semantic text size at wide H5 widths', () => {
  const css=read('styles/workbench.scss')
  assert.match(css,/\.status-tag\s*\{[^}]*font-size:\s*var\(--mobile-type-caption\)/)
  assert.match(css,/\.mobile-action-group\s*\{\s*--tms-control-font-size:\s*var\(--mobile-type-action\)/)
})
test('required indicators use the active theme danger ink', () => {
  assert.match(read('components/MobileField.vue'), /\.mobile-field__required\s*\{[^}]*color:\s*var\(--tms-red-strong/)
})
test('disabled picker uses semantic surface and muted ink instead of the native light button fill', () => {
  const source = read('components/MobilePickerTrigger.vue')
  assert.match(source, /'mobile-picker-trigger--disabled': disabled/)
  const rule = source.match(/\.mobile-picker-trigger\.mobile-picker-trigger--disabled\s*\{([^}]+)\}/)?.[1]
  assert.ok(rule)
  assert.match(rule, /opacity:\s*1/)
  assert.match(rule, /color:\s*var\(--mobile-workspace-muted/)
  assert.match(rule, /background:\s*var\(--mobile-field-disabled-background,\s*var\(--mobile-workspace-canvas/)
})
