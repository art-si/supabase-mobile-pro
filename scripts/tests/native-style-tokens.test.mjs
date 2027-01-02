import { coreSource, coreStylePaths } from '../mobile-core-source.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { compileString } from 'sass'
import ts from 'typescript'
async function loadNativeModule(name) {
  const source = coreSource(name + '.ts')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  return import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))
}
const { androidTextAdvances, resolveNativeStyleAliases, nativeWorkbenchMetrics, nativeWorkspaceLoginMetrics, nativeOperationMetrics, nativeFormMetrics, nativeReadingMetrics, nativeReadingStyle, nativeDockPalette } = await loadNativeModule('native-style-tokens')

test('every shared variable-weight label follows the reading font even without an explicit weight on the page', async () => {
  const { nativeDisplayFonts } = await loadNativeModule('native-style-tokens')
  const src = fileURLToPath(new URL('../../packages/mobile-core/src/', import.meta.url))
  const roles = new Set()
  for (const path of readdirSync(src, { recursive: true })) {
    if (!/\.(vue|scss)$/.test(path)) continue
    const css = readFileSync(src + path, 'utf8')
    for (const [, key] of css.matchAll(/font-weight:\s*var\((--mobile-[\w-]+)\s*[,)]/g)) roles.add(key)
  }
  assert.ok(roles.has('--mobile-theme-name-weight') && roles.has('--mobile-font-medium'))
  for (const proSC of [false, true]) {
    const palette = {}
    nativeDisplayFonts(palette, '衬线体', proSC ? null : [400, 500, 650, 700], proSC)
    for (const role of roles) assert.equal(palette[role + '-family'], 'serif', role)
  }
})

test('only the two supported body preferences override native weight families on a new palette', async () => {
  const { nativeDisplayFonts } = await loadNativeModule('native-style-tokens')
  for (const [font, family] of [['等宽体','monospace'],['衬线体','serif'],['系统默认',undefined],['wd-icons',undefined],[undefined,undefined]]) {
    const palette={'--mobile-font-medium':'550','--mobile-row-label-weight':'650','--other-weight':'650'}
    nativeDisplayFonts(palette, font, [400,550,650,700])
    assert.equal(palette['--mobile-display-family'],family)
    assert.equal(palette['--mobile-font-medium-family'],family ?? 'TmsSC550')
    assert.equal(palette['--mobile-row-label-weight-family'],family ?? 'TmsSC650')
    assert.equal(palette['--mobile-font-bold-family'],family)
    assert.equal(palette['--other-weight-family'],undefined)
    const system = {}
    nativeDisplayFonts(system, font, null)
    assert.deepEqual(system,family ? {'--mobile-display-family':family} : {})
  }
})

test('Harmony body preferences resolve the registered Pro SC faces, including labels with fallback-only weights', async () => {
  const { nativeDisplayFonts } = await loadNativeModule('native-style-tokens')
  for (const [preference, family] of [['系统默认',undefined],['衬线体','serif'],['等宽体','monospace'],['系统默认',undefined]]) {
    const styles = { '--mobile-font-medium':'550', '--mobile-inline-label-weight':'400',
      '--mobile-row-label-weight':'500', '--mobile-heading-weight':'600', '--mobile-auth-label-weight':'650',
      '--mobile-broken-weight':'inherit', '--unrelated-weight':'700' }
    nativeDisplayFonts(styles, preference, null, true)
    assert.equal(styles['--mobile-display-family'], family)
    assert.equal(styles['--mobile-font-medium-family'], family ?? 'ProSC500')
    assert.equal(styles['--mobile-inline-label-weight-family'], family ?? 'ProSC400')
    assert.equal(styles['--mobile-row-label-weight-family'], family ?? 'ProSC500')
    assert.equal(styles['--mobile-heading-weight-family'], family ?? 'ProSC700')
    assert.equal(styles['--mobile-auth-label-weight-family'], family ?? 'ProSC700')
    assert.equal(styles['--mobile-field-label-weight-family'], family)
    assert.equal(styles['--mobile-section-description-weight-family'], family)
    assert.equal(styles['--mobile-broken-weight-family'], undefined)
    assert.equal(styles['--unrelated-weight-family'], undefined)
  }
})

test('Harmony operation forms resolve the web heading, label and picker sizes at the active scale', () => {
  for (const [body, label, action, field, picker] of [
    [12, 12, 12, 14, 15], [14, 13, 14, 14, 15], [18, 16, 18, 16, 18],
  ]) {
    const scale = { '--mobile-type-body': body + 'px', '--mobile-type-label': label + 'px', '--mobile-type-action': action + 'px' }
    const result = nativeOperationMetrics(scale, false, true)
    const shared = nativeFormMetrics(scale)
    assert.deepEqual({ ...result, ...shared }, result)
    assert.equal(shared['--mobile-field-label-size'], field + 'px')
    assert.equal(shared['--mobile-type-heading'], undefined)
    assert.equal(result['--mobile-type-heading'], body + 'px')
    assert.equal(result['--mobile-field-label-size'], field + 'px')
    assert.equal(result['--mobile-field-label-line-height'], Math.max(20, field * 1.4) + 'px')
    assert.equal(result['--mobile-auth-field-inner-gap'], '8px')
    assert.equal(result['--mobile-picker-value-size'], picker + 'px')
    assert.equal(result['--mobile-picker-inner-height'], '46px')
    assert.equal(nativeOperationMetrics({ ...scale, '--tms-control-height': '56px' }, false, true)['--mobile-picker-inner-height'], '54px')
    assert.equal(nativeOperationMetrics(scale, false)['--mobile-field-label-size'], undefined)
    assert.equal(nativeOperationMetrics(scale, true, true)['--mobile-type-heading'], undefined)
  }
})

test('Harmony operation grids preserve card tint, type scale and independent account spacing', () => {
  const palette = {
    '--mobile-window-width': '359px', '--mobile-metric-card-fill': '#f3f8f7',
    '--mobile-workspace-line': '#e5e5ea',
    '--mobile-workspace-muted': '#515a68', '--mobile-type-name': '14px'
  }
  const card = nativeOperationMetrics(palette, false)
  assert.equal(card['--mobile-metric-grid-background'], '#f3f8f7')
  assert.equal(card['--mobile-metric-edge'], 'transparent')
  assert.equal(parseFloat(card['--mobile-metric-number-size']).toFixed(3), '16.275')
  const account = nativeOperationMetrics({ ...palette, '--mobile-text-scale': '1.25' }, true)
  assert.ok(parseFloat(account['--mobile-metric-number-size']) > 20)
  assert.equal(account['--mobile-metric-grid-background'], undefined)
  assert.equal(account['--mobile-metric-edge'], palette['--mobile-workspace-line'])
  assert.equal(nativeOperationMetrics({ '--mobile-workspace-line': '#39393d' }, true)['--mobile-metric-edge'], '#39393d')
  assert.equal(nativeOperationMetrics({}, true)['--mobile-metric-edge'], '#d1d1d6')
  assert.equal(account['--mobile-account-inset'], '16px')
  assert.equal(account['--mobile-business-account-stack'], '20px')
  assert.equal(account['--mobile-stack-gap'], account['--mobile-business-account-stack'])
  assert.equal(account['--mobile-glass-card-stroke'], '1px')
  assert.equal(account['--mobile-account-detail-gap'], '4px')
  assert.equal(card['--mobile-glass-card-stroke'], undefined)
  assert.equal(account['--mobile-heading-ink'], palette['--mobile-workspace-muted'])
  assert.equal(account['--mobile-account-detail-size'], palette['--mobile-type-name'])
})

test('workspace login uses the H5 content viewport, responsive artwork and current palette', () => {
  const styles = {
    '--mobile-window-width': '359px', '--mobile-window-height': '789px',
    '--mobile-safe-top': '39px', '--mobile-safe-bottom': '28px',
    '--mobile-workspace-ink': '#172033', '--mobile-workspace-accent': '#5349c5'
  }
  const portrait = nativeWorkspaceLoginMetrics(styles, true)
  assert.equal(parseFloat(portrait['--mobile-login-top']), 39 + 722 * .08)
  assert.equal(parseFloat(portrait['--mobile-login-block-gap']), 722 * 3.5 / 100)
  assert.equal(portrait['--mobile-auth-art-width'], '162px')
  assert.equal(portrait['--mobile-auth-art-height'], '108px')
  assert.equal(portrait['--mobile-auth-title-size'], '26px')
  assert.equal(portrait['--mobile-auth-link'], '#5349c5')
  assert.equal(portrait['--mobile-auth-label-ink'], '#172033')
  assert.equal(portrait['--mobile-auth-workspace-material'], '1')
  const wide = nativeWorkspaceLoginMetrics({ ...styles, '--mobile-window-width': '414px' }, false)
  assert.equal(wide['--mobile-auth-workspace-material'], '0')
  assert.equal(wide['--mobile-auth-art-width'], '204px')
  const landscape = nativeWorkspaceLoginMetrics({
    ...styles, '--mobile-window-width': '760px', '--mobile-window-height': '420px'
  }, false)
  assert.equal(landscape['--mobile-login-top'], '51px')
  assert.equal(landscape['--mobile-auth-short-landscape'], '1')
  assert.equal(landscape['--mobile-auth-button-gap'], '4px')
  assert.equal(portrait['--mobile-auth-short-landscape'], '0')
})

test('workspace sign-in uses its 46vw backdrop while the register and recovery artwork keeps its own size', () => {
  const source = coreSource('components/MobileWorkspace.vue')
  assert.match(source, /const supportPage = classes\.includes\('mobile-auth-support'\)/)
  assert.match(source, /if \(classes\.includes\('mobile-workbench-auth'\) \|\| supportPage\)/)
  assert.match(source, /const adaptiveArt = !supportPage \|\| classes\.includes\('mobile-workbench-auth--adaptive'\)/)
  assert.match(source, /nativeWorkspaceLoginMetrics\(styles, controlGlass\.value, adaptiveArt\)/)
  const styles = { '--mobile-window-width': '361px', '--mobile-window-height': '803px', '--mobile-safe-top': '35px', '--mobile-safe-bottom': '28px' }
  const login = nativeWorkspaceLoginMetrics(styles, true, true)
  assert.equal(parseFloat(login['--mobile-auth-art-width']), 361 * .46)
  assert.equal(parseFloat(login['--mobile-auth-art-height']), 361 * .46 * 2 / 3)
  assert.equal(nativeWorkspaceLoginMetrics(styles, true)['--mobile-auth-art-width'], '204px')
})

test('adaptive login keeps the safe top, scaled title and 3:2 artwork within the H5 width cap', () => {
  for (const width of [320, 375, 1080 / 2.625, 720]) {
    const layout = nativeWorkspaceLoginMetrics({
      '--mobile-window-width': width + 'px', '--mobile-window-height': '914px',
      '--mobile-safe-top': '24px', '--mobile-type-display': '31px',
      '--mobile-workspace-accent': '#5145bf', '--mobile-workspace-ink': '#17223a'
    }, true, true)
    const artWidth = Math.min(width * .46, 244)
    assert.equal(layout['--mobile-auth-art-top'], '24px')
    assert.equal(parseFloat(layout['--mobile-auth-art-width']), artWidth)
    assert.equal(parseFloat(layout['--mobile-auth-art-height']), artWidth * 2 / 3)
    assert.equal(layout['--mobile-auth-title-size'], '31px')
    assert.equal(layout['--mobile-auth-label-ink'], '#17223a')
    assert.equal(layout['--mobile-auth-link'], '#5145bf')
    assert.equal(layout['--mobile-auth-shadow-space'], '12px')
  }
})

test('Android CJK tracking restores a physical em at fractional density and updates with scaling', () => {
  const roles = {
    '--mobile-type-action': '14px', '--book-heading-size': '15px', '--book-caption-size': '12px',
    '--mobile-type-body': '16px', '--mobile-type-label': '13px', '--book-name-size': 'var(--name)',
    '--mobile-icon-size': '14px', '--mobile-type-input': '16px'
  }
  androidTextAdvances(roles, 2.625)
  for (const [role, expected] of Object.entries({
    'mobile-type-action': '0.75', 'book-heading-size': '0.375', 'book-caption-size': '0.5',
    'mobile-type-body': '0', 'mobile-type-label': '0.125'
  })) assert.equal(roles['--' + role + '-advance'], expected)
  assert.equal(roles['--book-name-size-advance'], undefined)
  assert.equal(roles['--mobile-icon-size-advance'], undefined)
  androidTextAdvances(roles, 3)
  assert.equal(roles['--mobile-type-action-advance'], '0')
  roles['--mobile-type-action'] = '15.75px'
  androidTextAdvances(roles, 3)
  assert.equal(roles['--mobile-type-action-advance'], '0.25')
  assert.equal(roles['--mobile-type-action-advance-advance'], undefined)
})

test('dock optics share the current page, track, edge and muted label colours', () => {
  assert.deepEqual(nativeDockPalette({
    '--mobile-workspace-ink': '#141414', '--mobile-workspace-muted': '#787878',
    '--mobile-workspace-canvas': '#ebebeb', '--mobile-workspace-surface': '#ffffff'
  }, false), {page:0xebebeb, track:0xf9f9f9, fill:'#ffffff', plate:undefined, muted:'#232323', edge:'#1414141f', label:-1})
  assert.equal(nativeDockPalette({'--mobile-workspace-accent':'#0f6b5b'}, false).label, 0x0f6b5b)
  const dark = nativeDockPalette({'--mobile-workspace-canvas':'#000000', '--mobile-workspace-surface':'#383838'}, true)
  assert.equal(dark.fill, '#141414')
  assert.equal(dark.track, 0x0e0e0e)
})

test('workbench glass keeps H5 label colour and composites the light and dark rail separately', () => {
  const vars = { '--mobile-workbench-rail':'1', '--mobile-workspace-muted':'#515a68',
    '--mobile-workspace-ink':'#172033', '--mobile-workspace-canvas':'#f5f5fb' }
  const light = nativeDockPalette(vars, false)
  assert.equal(light.muted, '#515a68')
  assert.equal(light.plate, '#ffffffe6')
  assert.equal(light.track, 0xfefeff)
  assert.equal(light.edge, '#3c3c432b')
  const dark = nativeDockPalette({ ...vars, '--mobile-workspace-muted':'#c1c1c8', '--mobile-workspace-canvas':'#000000' }, true)
  assert.equal(dark.muted, '#c1c1c8')
  assert.equal(dark.plate, '#2c2c2ef0')
  assert.equal(dark.track, 0x29292b)
  assert.equal(dark.edge, '#ebebf52e')
})

test('feed glass uses the same panel for the resting rail and the moving lens', () => {
  const vars = { '--mobile-scene-feed': '1', '--mobile-workspace-canvas': '#101114', '--mobile-workspace-surface': '#1c1d22' }
  const dark = nativeDockPalette(vars, true)
  assert.equal(dark.plate, '#2c2c2ec6')
  // Round only after compositing 75% of the translucent panel and 25% paper.
  assert.equal(dark.track, 0x252628)
  const light = nativeDockPalette({ ...vars, '--mobile-workspace-surface': '#ffffff', '--mobile-workspace-canvas': '#f2f3f7' }, false)
  assert.equal(light.plate, '#ffffffb3')
  assert.equal(light.track, 0xfbfbfd)
})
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
  const destructiveLink = ['mobile-action__label--link', 'mobile-action__label--danger']
  assert.deepEqual(nativeActionLabelClasses('danger', 'link'), destructiveLink)
  assert.deepEqual(nativeActionLabelClasses('', 'link', true, 'danger'), [...destructiveLink, 'mobile-action__label--disabled'])
  assert.deepEqual(nativeActionLabelClasses('', 'plain', false, 'danger'), ['mobile-action__label--danger'])
})

test('reading screens keep H5 typography, responsive card geometry and accessible controls', () => {
  const normal = nativeReadingMetrics({ '--mobile-window-width': '361px' }, false)
  const roles = coreSource('styles/typography.scss')
    .split('$reading-roles: (')[1].split(');')[0]
  for (const role of ['title', 'subtitle', 'heading', 'body', 'action', 'nav']) {
    const size = roles.match(new RegExp(role + ': [(]([0-9]+),'))[1]
    assert.equal(normal['--mobile-type-' + role], size + 'px')
  }
  assert.equal(normal['--mobile-header-title-size'], '16px')
  assert.equal(normal['--mobile-glass-sheet-title-size'], '18.4px')
  assert.equal(normal['--mobile-workspace-card-padding'], '14.44px')
  assert.equal(normal['--mobile-workspace-card-radius'], '28px')
  assert.equal(normal['--tms-control-height'], '48px')
  const large = nativeReadingMetrics({ '--mobile-text-scale': '1.5', '--mobile-window-width': '320px' }, true)
  assert.equal(large['--mobile-header-title-size'], '27px')
  assert.equal(large['--mobile-glass-sheet-title-size'], '27.6px')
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
    loadPaths: coreStylePaths(),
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
  assert.equal(nativeReadingStyle({}, true, palette)['--mobile-action-link-font-size'], '13px')
  assert.equal(style['--mobile-segmented-label-size'], '13px')
  assert.equal(nativeReadingStyle({ '--mobile-text-scale': '1.5' }, true, palette)['--mobile-segmented-label-size'], '19.5px')
  assert.ok(Object.values(style).every(value => !value.includes('var(')))
})

test('reading aliases resolve the base type scale on native hosts without a system font reader', () => {
  const roles = coreSource('styles/typography.scss')
    .split('$roles: (')[1].split(');')[0]
  for (const width of [320, 360, 366, 411]) {
    const metrics = nativeReadingMetrics({ '--mobile-window-width': width + 'px' }, true)
    for (const role of ['input', 'name', 'label', 'caption', 'value']) {
      const key = '--mobile-type-' + role
      const sizes = roles.match(new RegExp(role + ': [(]([0-9]+), ([0-9]+),'))
      assert.equal(resolveNativeStyleAliases(metrics, { '--page-size': key })['--page-size'],
        sizes[width <= 360 ? 2 : 1] + 'px', key + ' at ' + width)
    }
  }
  const large = nativeReadingMetrics({ '--mobile-text-scale': '1.5', '--mobile-type-label': '20px' }, true)
  assert.equal(large['--mobile-type-label'], '20px')
  assert.equal(large['--mobile-type-caption'], '18px')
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
