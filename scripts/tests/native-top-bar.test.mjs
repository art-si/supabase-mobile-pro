import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const component = name => coreSource('components/' + name + '.vue')

test('pinned Vapor titles cover scrolling text with the H5 canvas while other headers show the page wash', () => {
  const script = component('MobileTopBar').split('</script>')[0]
  for (const platform of ['APP_HARMONY', 'APP_ANDROID']) {
    const source = preprocess(script, {
      APP: true, VUE3_VAPOR: true, APP_HARMONY: false, APP_ANDROID: false, H5: false, MP_WEIXIN: false, [platform]: true
    }, { type: 'js' })
    const body = source.match(/function headerInsets\(\) \{([\s\S]*?)\n\}/)?.[1]
    assert.ok(body)
    const header = Function('props', 'systemInsets', body)
    for (const canvas of ['#f2f3f7', '#25262b', '#000000', '']) {
      const value = Object.freeze({ '--mobile-header-background': 'transparent', '--mobile-safe-top': '35px',
        '--mobile-workspace-canvas': canvas, '--mobile-workspace-surface': '#36373d' })
      assert.deepEqual(header({ sticky: true }, { value }), { ...value, backgroundColor: canvas || '#36373d' })
      assert.deepEqual(header({ sticky: false }, { value }), { ...value, backgroundColor: 'transparent' })
    }
    const plain = { backgroundColor: '#abc' }
    assert.equal(header({}, { value: plain }), plain)
  }
})

test('Vapor keeps the document gesture inset out of nested top bars', () => {
  for (const platform of ['APP_HARMONY', 'APP_ANDROID']) {
    const script = component('MobileWorkspace').split('</script>')[0]
    const source = preprocess(script, {
      APP: true, VUE3_VAPOR: true, APP_HARMONY: false, APP_ANDROID: false, H5: false, MP_WEIXIN: false, [platform]: true
    }, { type: 'js' })
    const body = source.match(/const descendantStyles = computed\(\(\) => \{([\s\S]*?)\n\}\)/)?.[1]
    assert.ok(body)
    assert.match(source, /provide\(systemInsetsKey, descendantStyles\)/)
    const inherit = Function('providedStyles', body)
    const root = Object.freeze({ paddingBottom: '28px', '--mobile-safe-bottom': '28px', '--mobile-header-padding-bottom': '4px' })
    assert.deepEqual(inherit({ value: root }), { '--mobile-safe-bottom': '28px', '--mobile-header-padding-bottom': '4px' })
    assert.equal(root.paddingBottom, '28px')
    const tab = { '--mobile-header-padding-bottom': '4px' }
    assert.equal(inherit({ value: tab }), tab)
  }
})

const lookupStyle = () => {
  const workspace = component('MobileWorkspace')
  const hub = workspace.match(/^  if \(classes\.includes\('workspace-hub'\)\) \{([\s\S]*?)^  \}/m)
  assert.ok(hub)
  const lookup = hub[1].match(/^    if \(classes\.includes\('lookup-page'\)\) \{([\s\S]*?)^    \}/m)
  assert.ok(lookup)
  return lookup[1]
}

test('Harmony lookup rows use the light web disclosure ink and preserve dark muted text', () => {
  assert.match(component('MobileLookupHome'), /class="lookup-chevron" name="chevron" size="14px" tone="disclosure"/)
  assert.match(lookupStyle(), /styles\['--mobile-disclosure-color'\] = dark \? \(styles\['--mobile-workspace-muted'\].* : '#000000'/)
  const css = component('MobileIcon').match(/<style\b[^>]*>([\s\S]*?)<\/style>/)[1]
  const render = flags => preprocess(css, { APP: false, VUE3_VAPOR: false, H5: false, ...flags }, { type: 'css' })
  assert.match(render({ APP: true, VUE3_VAPOR: true }), /\.mobile-icon__glyph--disclosure \{ color: var\(--mobile-disclosure-color, var\(--mobile-workspace-muted,/)
  assert.doesNotMatch(render({ H5: true }), /--mobile-disclosure-color/)
})

test('Vapor offsets only the eyebrow of the workspace lookup header', () => {
  const bar = component('MobileTopBar')
  const lookup = component('MobileLookupHome')
  assert.match(lookup, /'lookup-page'/)
  assert.match(lookup, /<MobileTopBar\b[^>]*:eyebrow="spec\.title"/)
  assert.match(lookupStyle(), /styles\['--mobile-header-eyebrow-gap'\] = '4px'/)
  assert.match(bar, /<text v-if="eyebrow" class="top-bar__eyebrow">/)
  const style = bar.match(/<style\b[^>]*>([\s\S]*?)<\/style>/)[1]
  const css = flags => preprocess(style, {
    APP: false, VUE3_VAPOR: false, H5: false, MP_WEIXIN: false, APP_HARMONY: false, ...flags
  }, { type: 'css' })
  for (const target of ['APP_HARMONY', 'APP_ANDROID', 'APP_IOS']) {
    const native = css({ APP: true, VUE3_VAPOR: true, [target]: true })
    assert.match(native, /\.top-bar__eyebrow\s*\{\s*margin-bottom: var\(--mobile-header-eyebrow-gap, 0px\);\s*\}/)
    assert.match(native, /\.top-bar__title\s*\{\s*letter-spacing: var\(--mobile-header-title-spacing, 0px\);\s*line-height: var\(--mobile-header-title-height, 1\.25\);/)
    assert.equal(native.match(/--mobile-header-eyebrow-gap/g)?.length, 1)
  }
  for (const target of [{ H5: true }, { MP_WEIXIN: true }]) {
    assert.doesNotMatch(css(target), /--mobile-header-eyebrow-gap|--mobile-header-title-height/)
  }
})
