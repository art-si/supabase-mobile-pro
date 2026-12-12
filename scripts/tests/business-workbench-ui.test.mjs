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

test('driver, shipper and safety use the same workbench glass controls and login geometry', () => {
  const workspace = compileString(
    "@use 'workbench'; @include workbench.interactions();",
    { loadPaths, quietDeps: true, silenceDeprecations: ['if-function'] }
  ).css
  const loginMetrics = css => css.match(/ \.login-page\.login-page--workbench \{([^}]+)\}/)?.[1]
  assert.match(loginMetrics(workspace), /padding-top: calc\(clamp\(24px, 8svh, 88px\)/)
  for (const [prefix, root] of [['tms','.driver-page'], ['tms','.shipper-page'], ['smis','.page-shell']]) {
    const css = cssFor(`'${prefix}', '${root}'`)
    assert.equal(loginMetrics(css),loginMetrics(workspace))
    assert.ok(css.includes(`${root}.mobile-workspace .login-form__workbench-submit.mobile-action {`))
    assert.ok(css.includes('--mobile-glass-slide-duration: var(--'+prefix+'-apple-duration-standard)'))
    assert.match(css, /\.mobile-segmented--single-row:has[^{}]*\{[^}]*grid-template-columns|\.mobile-segmented--single-row:has[^{}]*\{[^}]*grid-auto-columns/)
  }
})
