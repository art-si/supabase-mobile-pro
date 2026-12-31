import assert from 'node:assert/strict'
import test from 'node:test'
import { coreSource } from '../mobile-core-source.mjs'
import { glassScript } from './glass-platform.mjs'

const label = coreSource('components/MobileInlineLabel.vue')
const route = coreSource('components/MobileRoute.vue')
const globalStyle = coreSource('styles/global.scss')

test('the Harmony inline caption gives the implicit icon the same size as the driver caption', () => {
  const script = label.slice(label.indexOf('function effectiveIconSize'), label.indexOf('</script>'))
  const resolve = (target, props) => Function('props', glassScript(script, target) + '\nreturn effectiveIconSize()')(props)
  const caption = { caption: true, iconSize: '1em' }
  assert.equal(resolve('APP_HARMONY', caption), '13px')
  assert.equal(resolve('APP_HARMONY', { ...caption, iconSize: 18 }), 18)
  assert.equal(resolve('APP_HARMONY', { iconSize: '1em' }), '14px')
  assert.equal(resolve('APP_ANDROID', caption), '14px')
  assert.equal(resolve('H5', caption), '1em')
  assert.match(label, /\.mobile-inline-pair__label--caption\s*\{\s*font-size: 13px; line-height: 1\.55;/)
})

test('Vapor resolves text inside branded controls at the H5 button weight', () => {
  const block = globalStyle.slice(globalStyle.indexOf('.#{$prefix}-primary-action,'), globalStyle.indexOf('.mobile-action.#{$prefix}-primary-action,'))
  const web = glassScript(block, 'H5')
  const weight = web.match(/font-weight:\s*(\d+) !important/)?.[1]
  assert.equal(weight, '700')
  assert.doesNotMatch(web, /--mobile-inline-label-weight:/)
  for (const platform of ['APP_ANDROID', 'APP_HARMONY']) {
    const css = glassScript(block, platform)
    assert.equal(css.match(/--mobile-inline-label-weight:\s*(\d+);/)?.[1], weight)
    assert.match(glassScript(coreSource('styles/actions.scss'), platform), /font-weight: var\(--mobile-inline-label-weight, 600\)/)
  }
})

test('Vapor inline button labels use the same control metrics for filled and outlined actions', () => {
  const style = label.split('<style scoped>')[1].split('</style>')[0]
  const controlSize = globalStyle.match(/--#\{\$prefix\}-control-font-size: (\d+px);/)?.[1]
  assert.equal(controlSize, '15px')
  assert.equal(globalStyle.match(/--mobile-inline-control-size: ([^;]+);/)?.[1], controlSize)
  assert.match(label, /'mobile-inline-pair__label--control': control/)
  for (const target of ['APP_HARMONY', 'APP_ANDROID']) {
    const css = glassScript(style, target)
    const control = css.match(/\.mobile-inline-pair__label--control\s*\{([^}]*)\}/)?.[1]
    assert.match(control, /font-size: var\(--mobile-inline-control-size, 15px\)/)
    assert.match(control, /font-weight: 700/)
    assert.ok(css.indexOf('__label--control') > css.indexOf('__label--on-accent'))
  }
  assert.doesNotMatch(glassScript(style, 'H5'), /__label--control/)
})

test('the Harmony route arrow and city names use the web row leading for every emphasis', () => {
  const web = route.match(/\.mobile-route\s*\{[^}]*?line-height:\s*([\d.]+);/)?.[1]
  const native = route.match(/\.mobile-route__station, \.mobile-route__arrow\s*\{\s*line-height:\s*([\d.]+);/)?.[1]
  assert.ok(web)
  assert.equal(native, web)
})
