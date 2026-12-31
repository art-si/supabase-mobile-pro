import { coreSource, coreStylePaths } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { compileString } from 'sass'

const loadPaths = [
  ...coreStylePaths(),
  fileURLToPath(new URL('../../node_modules/', import.meta.url))
]

function cssFor(args) {
  return compileString(
    `@use 'business-appearance'; @include business-appearance.apply(${args});`,
    { loadPaths, quietDeps: true, silenceDeprecations: ['if-function'] }
  ).css
}

test('the shared workspace scopes glass controls to the consumer theme and honors accessibility preferences', () => {
  const css = compileString(
    "@use 'workspace'; @include workspace.apply('example', 'sample', 'example-page');",
    { loadPaths, quietDeps: true, silenceDeprecations: ['if-function'] }
  ).css
  assert.ok(css.includes('.example-page.mobile-workspace.mobile-glass-controls'))
  assert.ok(css.includes('.example-page.mobile-workspace.mobile-glass-off'))
  assert.ok(css.includes('.example-page .mobile-equal-actions'))
  assert.match(css, /--glass-accent:\s*var\(--sample-primary-rgb,/)
  assert.match(css, /\.mobile-scene-feed\.mobile-glass-controls \.bottom-nav__bar\.bottom-nav__bar--liquid\s*\{[^}]*backdrop-filter:\s*blur\(14px\)/)
  assert.doesNotMatch(css, /var\(--(?:lake|reed|paper)\)/)
  const wash = css.match(/--mobile-canvas-wash:\s*([^;]+);/)?.[1] ?? ''
  assert.match(wash, /var\(--mobile-workspace-accent\)/)
  assert.match(wash, /var\(--mobile-canvas-foot\)/)
  assert.ok(css.includes('background-image: var(--mobile-canvas-wash)'))
  assert.ok(css.includes('forced-colors: active'))
  assert.match(css, /mobile-appearance-dark \.top-bar__brand-mark:has\(\[src\*=.*app-icons/)
  assert.match(css, /\.uni-input-input:is\(:autofill, :-webkit-autofill\)\s*\{[^}]*background-clip: text/)
  assert.match(css, /\[data-glass-fill\]\s*\{\s*transition-property:\s*opacity, color, border-color;/)
  assert.ok(css.includes('.sample-primary-action'))
  assert.ok(css.includes('.sample-secondary-action'))
  assert.ok(css.includes('prefers-reduced-transparency: reduce'))
  assert.ok(css.includes('prefers-reduced-motion: no-preference'))
})

test('workbench flex tiles reserve the H5 grid gutters inside their column widths', () => {
  const css = compileString(
    "@use 'workbench-directory' as directory; @include directory.apply();",
    { loadPaths }
  ).css
  assert.match(css, /gap: var\(--mobile-space-2\) var\(--mobile-space-1\)/)
  for (const [grid, tile] of [
    ['.mobile-native-directory-grid', '.mobile-native-directory-tile'],
    ['.mobile-workbench-directory .tiles', '.mobile-workbench-directory .directory-placeholder']
  ]) {
    const padding = selector => {
      const block = css.split(selector + ' {').slice(1).map(part => part.split('}')[0])
      const value = block.map(rule => rule.match(/padding: ([\d px]+);/)?.[1]).find(Boolean)
      assert.ok(value, 'Missing flex padding for ' + selector)
      return value.split(' ').map(size => Number.parseFloat(size))
    }
    const [y, x] = padding(grid)
    const [top, side, bottom] = padding(tile)
    assert.equal(y + top, 12 + 8)
    assert.equal(y + bottom, 12 + 12)
    assert.equal(top + bottom - 8 - 12, 8)
    assert.equal(x + side, 4)
    assert.equal(side * 2, 4)
  }
})

test('Vapor directory loading uses grid cells with an icon and two lines, without descendant selectors', () => {
  const css = compileString(
    "@use 'workbench-directory' as directory; @include directory.apply();",
    { loadPaths }
  ).css
  const native = css.slice(css.indexOf('.mobile-native-directory-tabs {'))
  assert.match(native, /\.directory-skeleton,\s*\.mobile-native-directory-grid\s*\{[^}]*flex-wrap: wrap/)
  assert.match(native, /\.directory-skeleton\s*\{[^}]*border-radius: 20px/)
  assert.match(native, /\.directory-placeholder__icon\s*\{[^}]*border-radius: 12px/)
  assert.match(native, /\.directory-placeholder,\s*\.mobile-native-directory-tile\s*\{[^}]*width: 25%/)
  assert.match(native, /\.directory-placeholder__icon\s*\{[^}]*38px[^}]*margin-bottom: 8px/)
  assert.match(native, /\.directory-placeholder__title\s*\{[^}]*width: 62%[^}]*margin-bottom: 4px/)
  assert.match(native, /\.directory-placeholder__code\s*\{[^}]*width: 35%/)
  assert.match(native, /\.directory-placeholder__title,\s*\.directory-placeholder__code\s*\{[^}]*height: 8px/)
})

test('disabled module tiles use muted icons on web and WeChat and the unavailable style on Vapor', () => {
  const css = compileString(
    "@use 'workbench-directory' as directory; @include directory.apply();",
    { loadPaths }
  ).css
  assert.match(css, /\.tile\.mobile-action\.mobile-action--disabled \.tile-icon \{[^}]*\scolor: var\(--mobile-workspace-muted/)
  assert.match(css, /\.mobile-workbench-directory \.tile-icon \{[^}]*\scolor: var\(--mobile-workspace-accent\)/)
  const module = coreSource('components/MobileModuleWorkbench.vue')
  const tile = module.match(/<MobileAction\b[^>]*mobile-native-directory-tile[^>]*>/)?.[0] ?? ''
  assert.match(tile, /'mobile-workbench-entry--unavailable': !!availability\(item\)/)
  assert.match(tile, /:disabled="!!availability\(item\)"/)
  assert.match(css, /\.mobile-workbench-entry--unavailable[^{]*\{[^}]*--mobile-directory-label-color:[^}]*--mobile-workspace-muted/)
})

test('workspace detail and business pages use the shared navigation title role', () => {
  const base = compileString("@use 'workspace'; @include workspace.apply();", { loadPaths }).css
  const css = base + cssFor("'smis', '.page-shell'")
  const sizes = Array.from(css.matchAll(/--mobile-header-title-size:\s*([^;]+);/g), match => match[1])
  assert.deepEqual([...new Set(sizes)], ['var(--mobile-type-title, 20px)'])
  assert.match(css, /--mobile-header-accessory-gap: var\(--mobile-space-1, 4px\)/)
  assert.match(css, /--mobile-header-back-color: var\(--mobile-workspace-ink\)/)
})

test('workbench business presentation adopts shared metrics and light/dark surfaces', () => {
  const css = cssFor("'smis', '.page-shell'")
  assert.match(css, /\.page-shell\.mobile-workspace,\s*\.login-page--workbench \{[^}]*--mobile-workspace-canvas: #f2f2f7;[^}]*--mobile-control-radius: 12px;[^}]*--mobile-touch-min: 44px;[^}]*--mobile-type-display: 26px;/)
  assert.match(css, /\.mobile-appearance-dark \.login-page--workbench\.login-page--forest \{[^}]*--mobile-workspace-canvas: #1c1c1e;[^}]*--smis-primary: #78d7bd;/)
  assert.match(css, /\.page-shell\.mobile-workspace \.bottom-nav__bar \{[^}]*backdrop-filter: blur\(16px\)/)
  assert.match(css, /prefers-reduced-transparency: reduce[^}]*\.page-shell\.mobile-workspace \.bottom-nav__bar[^}]*backdrop-filter: none;/)
  assert.match(css, /prefers-reduced-motion: no-preference/)
  assert.match(css, /var\(--smis-apple-duration-fast\)/)
})

test('login artwork clears the status bar and keeps native and WeChat offsets', () => {
  const css = compileString(
    "@use 'workbench-auth' as auth; @include auth.login(); @include auth.native-login();",
    { loadPaths }
  ).css
  const tops = Array.from(css.matchAll(/\.login-wb-backdrop \{[^}]*?\btop: ([^;]+);/g), match => match[1])
  assert.deepEqual(tops, [
    'var(--mobile-safe-top, 0px)',
    'var(--mobile-capsule-top, 48px)',
    'var(--mobile-auth-art-top, var(--mobile-safe-top, 0px))'
  ])
})

test('native workbench login links remain readable without recoloring the submit button', () => {
  const css = compileString(
    "@use 'business-appearance'; @include business-appearance.native-workbench('tms');",
    { loadPaths, quietDeps: true, silenceDeprecations: ['if-function'] }
  ).css
  for (const [name, light, dark] of [
    ['forest', '#127464', '#78d7bd'],
    ['indigo', '#5145bf', '#a99df8'],
    ['ocean', '#0066cc', '#78b7ff']
  ]) {
    for (const [scheme, link] of [['light', light], ['dark', dark]]) {
      const rule = css.split(`.mobile-workbench-${name}-${scheme} {`)[1]?.split('}')[0]
      assert.ok(rule?.includes(`--mobile-auth-link: ${link};`), `${name} ${scheme} link`)
      assert.ok(rule.includes(`--mobile-business-button: ${light};`), `${name} ${scheme} button`)
      assert.ok(rule.includes('--mobile-control-icon-size: 24px;'), `${name} ${scheme} provider icon`)
    }
  }
})

test('business consumers opt into workbench material explicitly', () => {
  const css = cssFor("'tms'")
  assert.match(css, /\.mobile-workspace\.mobile-appearance-dark \{/)
  assert.doesNotMatch(css, /login-page--workbench|bottom-nav__bar|prefers-reduced-motion/)
})

test('the H5 workbench reserves the full travel rail, its padding and one safe area', () => {
  const css = cssFor("'smis', '.page-shell'")
  const travel = css.match(/:has\(\.bottom-nav__bar--tab-travel\)\s*\{[^}]*--mobile-travel-nav-height:\s*([^;]+)/)?.[1] ?? ''
  assert.match(travel, /max\(62px,\s*(?:calc\()?2 \* var\(--mobile-type-input, 16px\) \+ 30px/)
  assert.match(travel, /\+ var\(--mobile-space-1\) \+ var\(--mobile-space-2\)/)
  assert.doesNotMatch(travel, /safe-bottom/)
  assert.match(css, /--mobile-nav-height:\s*calc\(max\(72px,[^;]*var\(--mobile-travel-nav-height, 0px\)\) \+ var\(--mobile-safe-bottom, 0px\)\);/)
  const component = coreSource('components/MobileBottomNav.vue')
  assert.match(component, /\.bottom-nav__bar\.bottom-nav__bar--tab-travel\s*\{[^}]*height: spacing\.\$travel-rail-height;/)
})

test('two to five nav destinations and category rails use the same symmetric slider', () => {
  const css = cssFor("'smis', '.page-shell'")
  assert.match(css, /\.bottom-nav__bar \{[^}]*box-shadow: inset 0 0 0 var\(--mobile-hairline/)
  assert.match(css, /\.bottom-nav__item \{[^}]*flex: 1 1 0;/)
  assert.match(css, /\.bottom-nav__content:not\(\.bottom-nav__content--only\)/)
  for (const count of [2, 3, 4, 5]) {
    assert.ok(css.includes(`:nth-child(${count}).bottom-nav__item--active`))
  }
  assert.match(css, /inset: var\(--mobile-space-1\) auto var\(--mobile-space-1\) var\(--mobile-space-1\)/)
  assert.match(css, /prefers-reduced-motion: no-preference/)
})

test('workbench buttons, portal close controls and fallback selections keep their roles', () => {
  const css = cssFor("'smis', '.page-shell'")
  assert.ok(css.includes('--mobile-action-primary-radius: var(--mobile-control-radius)'))
  assert.ok(css.includes('--mobile-action-link-min-width: var(--mobile-touch-min)'))
  assert.match(css, /\.smis-primary-action:active,[^{]+\{\s*transform: none;/)
  assert.doesNotMatch(css, /\.mobile-business-account\.mobile-page \.mobile-confirm__(title|message)\s*\{/)
  assert.match(css, /\.mobile-segmented__option--selected,[^{}]*\{\s*outline: 2px solid currentColor;/)
  assert.match(css, /\.tabs:has\(> \.tab\[aria-pressed=true\]\):has\(> :nth-child\(2\)\)/)
  const sheet = coreSource('components/MobileBottomSheet.vue')
  for (const role of ['--mobile-sheet-close-shadow', '--mobile-sheet-close-pressed']) {
    assert.ok(css.includes(role + ':'))
    assert.ok(sheet.includes("'" + role + "'") && sheet.includes('var(' + role + ','))
  }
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
    assert.ok(css.includes(`${root}.mobile-workspace .login-page.login-page--workbench {`))
    assert.ok(css.includes('--mobile-glass-slide-duration: var(--'+prefix+'-apple-duration-standard)'))
    assert.match(css, /\.mobile-segmented--single-row:has[^{}]*\{[^}]*grid-template-columns|\.mobile-segmented--single-row:has[^{}]*\{[^}]*grid-auto-columns/)
  }
})

test('both workbench actions own their geometry on the rendered button or the Vapor view', () => {
  const component = name => coreSource('components/' + name + '.vue')
  const action = component('MobileAction')
  const submit = component('MobileLogin')
  assert.equal(action.match(/'mobile-action--auth': variant === 'auth'/g)?.length, 2)
  assert.match(action, /'mobile-action--primary': tone === 'primary' && variant !== 'link' && variant !== 'auth'/)
  assert.match(action, /@include auth.actions\(\)/)
  assert.match(submit, /class="login-form__workbench-submit" variant="auth"/)
  assert.match(submit, /v-if="!isWorkbench"\s+class="login-form__native-submit"/)
  const css = compileString(
    "@use 'workbench-auth' as auth; @include auth.actions(); @include auth.login(); @include auth.native-login();",
    { loadPaths, quietDeps: true, silenceDeprecations: ['if-function'] }
  ).css
  assert.match(css, /\.mobile-action--auth \{[^}]*min-height: 48px;[^}]*border-radius: 24px;/)
  assert.equal(css.match(/\.login-wb-field \{[^}]*border-radius: 16px;/g)?.length, 2)
  assert.doesNotMatch(css, /\.mobile-action--auth-secondary \{[^}]*border-radius:/)
  assert.match(component('MobileConfirmDialog'), /border-radius: var\(--mobile-confirm-button-radius, 22px\)/)
})
