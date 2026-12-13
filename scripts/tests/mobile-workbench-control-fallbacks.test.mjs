import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

function read(path) {
  return readFileSync(new URL('../../packages/mobile-core/src/'+path,import.meta.url),'utf8')
}
test('segmented fallback shares the workbench theme track', () => {
  assert.match(read('styles/workbench.scss'), /--mobile-segmented-background:\s*var\(--mobile-directory-segment-track\)/)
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
