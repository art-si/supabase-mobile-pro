import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { compileString } from 'sass'

const loadPaths = [
  fileURLToPath(new URL('../../packages/mobile-core/src/styles/', import.meta.url)),
  fileURLToPath(new URL('../../node_modules/', import.meta.url))
]

function cssFor(args) {
  return compileString(
    `@use 'business-appearance'; @include business-appearance.apply(${args});`,
    { loadPaths, quietDeps: true, silenceDeprecations: ['if-function'] }
  ).css
}

test('workbench business presentation adopts shared metrics and light/dark surfaces', () => {
  const css = cssFor("'smis', '.page-shell'")
  assert.match(css, /\.page-shell\.mobile-workspace,\s*\.login-page--workbench \{[^}]*--mobile-workspace-canvas: #f2f2f7;[^}]*--mobile-control-radius: 12px;[^}]*--mobile-touch-min: 44px;[^}]*--mobile-type-display: 26px;/)
  assert.match(css, /\.mobile-appearance-dark \.login-page--workbench\.login-page--forest \{[^}]*--mobile-workspace-canvas: #1c1c1e;[^}]*--smis-primary: #78d7bd;/)
  assert.match(css, /\.page-shell\.mobile-workspace \.bottom-nav__bar \{[^}]*backdrop-filter: blur\(16px\)/)
  assert.match(css, /prefers-reduced-transparency: reduce[^}]*\.page-shell\.mobile-workspace \.bottom-nav__bar[^}]*backdrop-filter: none;/)
  assert.match(css, /prefers-reduced-motion: no-preference/)
  assert.match(css, /var\(--smis-apple-duration-fast\)/)
})

test('business consumers opt into workbench material explicitly', () => {
  const css = cssFor("'tms'")
  assert.match(css, /\.mobile-workspace\.mobile-appearance-dark \{/)
  assert.doesNotMatch(css, /login-page--workbench|bottom-nav__bar|prefers-reduced-motion/)
})
