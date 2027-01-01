import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { glassScript } from './glass-platform.mjs'

const load = path => coreSource(path)
const component = load('components/MobileWorkspace.vue')
const start = component.indexOf("if (classes.includes('workspace-hub')) {")
const source = component.slice(start, component.indexOf("const trackTitle =", start))
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } })
const update = Function('styles', 'classes', 'props', 'display', 'dark', outputText)

test('the workbench warning illustration uses a resolved color in both modes', () => {
  const empty = load('components/MobileEmptyState.vue')
  for (const dark of [false, true]) {
    const styles = { '--mobile-workspace-muted': '#b9c7da' }
    update(styles, ['workspace-hub','lookup-page'], {}, { settings: { scale: 100 } }, dark)
    assert.equal(styles['--mobile-empty-alert-ink'], dark ? '#ff9daa' : '#b42338')
    assert.equal(styles['--mobile-disclosure-color'], dark ? '#b9c7da' : '#000000')
    assert.ok(load('styles/workbench.scss').includes('danger: ' + styles['--mobile-empty-alert-ink']))
  }
  assert.match(empty, /palette\?\.value\['--mobile-empty-alert-ink'\]/)
  assert.equal(empty.match(/backgroundColor: illustrationInk/g).length, 3)
  assert.match(empty, /borderColor: illustrationInk/)
  assert.match(empty, /:color="illustrationInk"/)
})

test('workbench query tags use the active accent and its surface without changing ordinary pages', () => {
  for (const lookup of [false, true]) {
    const styles = { '--mobile-workspace-accent': '#5145bf', '--mobile-workspace-accent-surface': '#efeef9' }
    update(styles, ['workspace-hub', lookup ? 'lookup-page' : 'mobile-workbench-directory'], {}, { settings: { scale: 100 } })
    assert.equal(styles['--mobile-status-accent-color'], lookup ? '#5145bf' : undefined)
    assert.equal(styles['--mobile-status-accent-background'], lookup ? '#efeef9' : undefined)
  }
})

test('workbench tabs keep the H5 header height and safe area when switching either way', () => {
  const styles = { '--mobile-safe-top': '39px' }
  const updateTab = active => update(styles, ['workspace-hub', active], { reserveBottomNav: true }, { settings: { scale: 100 } })
  const header = () => ['padding-top','content-height','padding-bottom'].reduce((sum, key) => sum + parseFloat(styles['--mobile-header-' + key]), 0)
  updateTab('mobile-workbench-directory')
  assert.equal(header() - 39, 72)
  updateTab('mobile-business-account')
  assert.equal(header() - 39, 72)
  assert.equal(styles['--mobile-header-title-size'], '20px')
  assert.equal(parseFloat(styles['--mobile-signout-height']) + 20, 44)
  assert.equal(styles['--mobile-account-detail-gap'], '4px')
  assert.equal(styles['--mobile-account-accessory-gap'], '12px')
  assert.equal(parseFloat(styles['--mobile-account-panel-inset']) + parseFloat(styles['--mobile-account-row-inset']), 15)
  assert.match(load('styles/workbench-controls.scss'), /\.mobile-row\.mobile-row--danger\s*\{ min-height: var\(--mobile-signout-height,/)
  updateTab('mobile-workbench-directory')
  assert.equal(header() - 39, 72)
})

test('shared workbench tabs keep the platform account section flush with its own logout margin', () => {
  const styles = { '--mobile-window-width':'393px', '--mobile-safe-top':'49px' }
  update(styles, ['mobile-business-account'], { reserveBottomNav:true }, { settings:{ scale:100 } })
  assert.equal(styles['--mobile-group-section-gap'], '0px')
  assert.equal(styles['--mobile-signout-height'], '24px')
  assert.equal(styles['--mobile-header-padding-top'], '65px')
  for (const extra of ['mobile-compact', '']) {
    const ordinary = {}
    update(ordinary, ['mobile-business-account', extra], { reserveBottomNav:true, workbenchPreset:extra ? undefined : 'blue' })
    assert.equal(ordinary['--mobile-group-section-gap'], undefined)
  }
})

test('a scroll host ID alone never activates tab layout metrics', () => {
  const styles = {}
  update(styles, ['workspace-hub', 'mobile-business-account'], { scrollBodyId: 'workspace-body' }, { settings: { scale: 100 } })
  assert.equal(styles['--mobile-account-row-inset'], undefined)
  assert.equal(styles['--mobile-header-content-height'], undefined)
})

test('the inset tab track follows the H5 two to five choice selector', () => {
  const component = load('components/MobileDirectoryTabs.vue')
  const script = component.slice(component.indexOf('const insetTrack ='), component.indexOf('const tabs ='))
  const resolve = Function('computed', 'glass', 'choices', 'props', glassScript(script, 'APP_HARMONY') + '\nreturn insetTrack')
  const match = (count, selected = 1, inline = false, glass = true) => resolve(fn => fn(), { value: glass },
    { value: Array.from({ length: count }, (_, value) => ({ value })) }, { selected, inline })
  for (const count of [2, 3, 4, 5]) assert.ok(match(count))
  assert.ok(!match(1, 0) && !match(6) && !match(3, 9) && !match(3, 1, true) && !match(3, 1, false, false))
})

test('directory labels follow the current selection when returning from a filtered list', () => {
  const component = load('components/MobileDirectoryTabs.vue')
  const tabs = component.slice(component.indexOf('const tabs = useNativeGlassTabs('), component.indexOf('const focused ='))
  const options = ['全部', '平台', '管理', '业务'].map(value => ({ value, label: value }))
  for (const target of ['APP_HARMONY', 'APP_ANDROID']) {
    const props = { selected: '全部' }
    const glass = { value: true }
    const label = Function('useNativeGlassTabs', 'choices', 'glass', 'props', glassScript(tabs, target) + '\nreturn tabs')(
      (...args) => args[5], { value: options }, glass, props)
    for (const selected of ['全部', '平台', '管理', '业务', '全部']) {
      props.selected = selected
      assert.deepEqual(options.map((_, i) => label(i).weight), options.map(o => o.value === selected ? '600' : '500'))
    }
    assert.equal(label(0).sizeToken, '--mobile-type-action')
    props.compact = true
    assert.equal(label(0).sizeToken, '--mobile-type-label')
    props.inline = true
    assert.equal(label(0).weight, undefined)
    props.inline = false
    glass.value = false
    assert.equal(label(1).weight, undefined)
  }
})
