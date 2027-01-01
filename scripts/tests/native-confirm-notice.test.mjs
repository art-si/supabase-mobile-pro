import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computed, ref } from 'vue'
import { glassScript } from './glass-platform.mjs'

const component = coreSource('components/MobileConfirmDialog.vue')
const script = component.slice(component.indexOf('const noticeLayout ='), component.indexOf('const localDialog =')) +
  component.slice(component.indexOf('const panelSize ='), component.indexOf('const messageId ='))

function render(platform, overrides = {}, enabled = true) {
  const props = { nativeNotice: true, showCancel: false, destructive: false, ...overrides }
  const insets = ref({
    '--mobile-window-width': '359px', '--mobile-window-height': '789px',
    '--mobile-safe-top': '39px', '--mobile-safe-bottom': '28px',
    '--mobile-type-action': '14px', '--mobile-glass-popup-fill': '#ffffff'
  })
  const setup = Function('computed', 'props', 'glass', 'insets', 'fluid', 'expanded', 'localDialog',
    glassScript(script, platform) + '\nreturn { noticeLayout, pairLayout, panelSize, label: typeof noticeLabelStyle === "undefined" ? null : noticeLabelStyle, cancel: typeof pairCancelStyle === "undefined" ? null : pairCancelStyle }')
  return { ...setup(computed, props, ref(enabled), insets, false, ref(false), ref(!!props.nativeInline)), insets }
}

test('both Vapor renderers support the H5 non-destructive single-button notice', () => {
  assert.equal(render('APP_ANDROID').noticeLayout.value, true)
  {
    const view = render('H5')
    assert.equal(view.noticeLayout.value, false)
    assert.equal(view.panelSize.value.marginTop, undefined)
  }
  for (const props of [{ nativeNotice: false }, { showCancel: true }, { destructive: true }, { alert: true }, { nativeInline: true }]) {
    const view = render('APP_HARMONY', props)
    assert.equal(view.noticeLayout.value, false)
    assert.equal(view.label.value, undefined)
    assert.equal(view.panelSize.value.marginTop, undefined)
  }
  assert.equal(render('APP_HARMONY', {}, false).noticeLayout.value, false)
})

const preview = { nativeNotice: false, nativeGlassPair: true, showCancel: true, destructive: false }
test('only an explicit Harmony glass pair uses the wide two-button preview', () => {
  const gallery = coreSource('components/MobileGlassGallery.vue')
  assert.match(gallery, /<MobileConfirmDialog\b[^>]*native-glass-pair[^>]*:destructive="false"[^>]*@confirm="announce\('通知预览'\)"/)
  for (const platform of ['H5', 'APP_ANDROID']) {
    const view = render(platform, preview)
    assert.equal(view.pairLayout.value, false)
    assert.equal(view.panelSize.value.marginTop, undefined)
  }
  for (const props of [{ nativeGlassPair: false }, { nativeNotice: true }, { showCancel: false },
    { alert: true }, { destructive: true }, { inline: true }, { nativeInline: true }]) {
    const view = render('APP_HARMONY', { ...preview, ...props })
    assert.equal(view.pairLayout.value, false)
    assert.equal(view.noticeLayout.value, false)
    assert.equal(view.panelSize.value.marginTop, undefined)
    assert.equal(view.cancel.value, undefined)
  }
  assert.equal(render('APP_HARMONY', preview, false).pairLayout.value, false)
})

test('gallery preview shares the H5 panel insets, two 48px actions and a neutral cancel fill', () => {
  const { pairLayout, noticeLayout, panelSize, label, cancel, insets } = render('APP_HARMONY', preview)
  assert.equal(pairLayout.value, true)
  assert.equal(noticeLayout.value, false)
  Object.assign(insets.value, {
    '--mobile-window-width': '361px', '--mobile-window-height': '803px',
    '--mobile-safe-top': '35px', '--mobile-workspace-ink': '#17223a'
  })
  assert.equal(panelSize.value.width, '329px')
  assert.equal(panelSize.value.marginTop, '35px')
  assert.equal(panelSize.value.marginBottom, '28px')
  assert.equal(label.value.fontSize, '15px')
  assert.deepEqual(cancel.value, { backgroundColor: 'rgba(23,34,58,0.1)', borderColor: 'transparent' })
  insets.value['--mobile-workspace-ink'] = '#f5f5f7'
  insets.value['--mobile-type-action'] = '21px'
  assert.equal(cancel.value.backgroundColor, 'rgba(245,245,247,0.1)')
  assert.equal(label.value.fontSize, '21px')
  assert.match(component, /__cancel--pair\.mobile-action,\s*\.mobile-confirm__submit--notice\.mobile-action\s*\{\s*min-height: calc\(48px/)
  assert.match(component, /__cancel-label--pair \{ color: var\(--mobile-workspace-ink/)
  assert.match(component, /:style="pairCancelStyle"[\s\S]*?@click="close\('cancel'\)"/)
})

test('Android glass confirmations center in the safe area and size destructive actions as alerts', () => {
  const view = render('APP_ANDROID', { showCancel: true, destructive: true })
  view.insets.value['--mobile-window-width'] = '394px'
  assert.equal(view.noticeLayout.value, true)
  assert.equal(view.panelSize.value.width, '320px')
  assert.equal(view.panelSize.value.marginTop, '39px')
  assert.equal(view.panelSize.value.marginBottom, '28px')
  assert.equal(view.panelSize.value['--mobile-confirm-title-size'], '17px')
  assert.equal(view.panelSize.value['--mobile-confirm-message-size'], '15px')
  assert.equal(view.label.value.fontSize, '15px')
  view.insets.value['--mobile-window-width'] = '320px'
  view.insets.value['--mobile-type-body'] = '22px'
  view.insets.value['--mobile-glass-track'] = '#34353b'
  assert.equal(view.panelSize.value.width, '288px')
  assert.equal(view.panelSize.value['--mobile-confirm-message-size'], '22px')
  assert.equal(view.panelSize.value['--mobile-confirm-soft-fill'], 'rgba(255,255,255,.10)')
  assert.equal(render('APP_ANDROID', { showCancel: true }).panelSize.value.width, '327px')
  assert.equal(render('APP_ANDROID', { nativeInline: true }).noticeLayout.value, false)
  assert.equal(render('APP_ANDROID', { showCancel: true }, false).noticeLayout.value, false)
})

test('Harmony notice centers in the safe area and allows larger text, narrow windows and wider layouts', () => {
  const { noticeLayout, panelSize, label, insets } = render('APP_HARMONY')
  assert.equal(noticeLayout.value, true)
  const panel = panelSize.value
  assert.equal(panel.width, '327px')
  assert.equal(panel.maxHeight, '690px')
  assert.equal(panel.marginTop, '39px')
  assert.equal(panel.marginBottom, '28px')
  assert.equal(label.value.fontSize, '15px')
  insets.value['--mobile-window-width'] = '320px'
  insets.value['--mobile-safe-right'] = '26px'
  insets.value['--mobile-type-action'] = '21px'
  insets.value['--mobile-glass-popup-fill'] = '#29292a'
  assert.equal(panelSize.value.width, '268px')
  assert.equal(label.value.fontSize, '21px')
  assert.equal(panelSize.value.backgroundColor, undefined)
  insets.value['--mobile-window-width'] = '900px'
  assert.equal(panelSize.value.width, '448px')
})

test('the notice keeps web text insets and the native 48px action including padding and border', () => {
  const css = component.slice(component.indexOf('.mobile-confirm.mobile-confirm--notice {'))
  assert.match(css, /border-radius: 38px;\s*padding: 23px 14px 14px;/)
  assert.match(css, /padding-left: 8px;\s*padding-right: 8px;/)
  assert.match(css, /__title--notice \{ margin-bottom: 6px; line-height: 1\.3; font-weight: 600;/)
  assert.match(css, /__message--notice \{ line-height: 1\.34;/)
  assert.match(css, /__actions--notice \{ margin-top: 26px;/)
  assert.match(css, /min-height: calc\(48px - #\{2 \* \(\$button-padding \+ \$button-border\)\}\);/)
  assert.match(css, /__submit-label--notice \{ line-height: 1\.4; font-weight: 600;/)
  assert.equal(component.match(/:style="noticeLabelStyle"/g)?.length, 2)
  assert.match(component, /'mobile-confirm__button--soft': noticeLayout && destructive/)
})
