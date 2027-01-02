import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { computed, ref, shallowRef, watch, reactive, effectScope } from 'vue'
import { glassScript } from './glass-platform.mjs'

const dialog = coreSource('components/MobileConfirmDialog.vue')
test('appearance reset prompts mount at the workspace root even at the end of long settings', () => {
  assert.match(coreSource('components/MobileAppearanceSettings.vue'), /<MobileConfirmDialog\b[^>]*v-model="confirming"[^>]*root-portal\b/)
})

function confirmation(platform, options = {}) {
  const host = { selector: '#test-page', ready: ref(false) }
  const visible = ref(false)
  const props = reactive(options)
  let sheet
  const native = platform === 'H5' ? '' : dialog.slice(dialog.indexOf('const nativePortal ='), dialog.indexOf('onBackPress('))
  const region = dialog.slice(dialog.indexOf('let usePopupLock ='), dialog.indexOf('useOverlayFocus(visible'))
  const code = ts.transpileModule(glassScript(native + region, platform), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const expose = platform === 'H5' ? 'drawerHost, pageHost, portalOrigin' : 'nativePortal, renderPortal'
  const setup = Function('ref', 'shallowRef', 'computed', 'watch', 'visible', 'props', 'nativeHost',
    'activeSheetSurface', 'elementOf', 'useOverlayScrollLock', 'emit', code + '\nreturn { presented, afterLeave, ' + expose + ' }')
  const scope = effectScope()
  const state = scope.run(() => setup(ref, shallowRef, computed, watch, visible, props, host,
    () => sheet, el => el, () => {}, () => {}))
  return { ...state, host, props, visible, setSheet(value) { sheet = value }, stop() { scope.stop() } }
}

test('a confirmation captures its active glass drawer and releases it after the exit transition', t => {
  const state = confirmation('H5', { rootPortal: true })
  t.after(state.stop)
  const drawer = {}
  state.setSheet({ closest: selector => selector === '.glass-sheet' ? drawer : null })
  state.visible.value = true
  state.setSheet(undefined)
  assert.equal(state.drawerHost.value, drawer)
  state.visible.value = false
  assert.equal(state.drawerHost.value, drawer)
  state.afterLeave()
  assert.equal(state.drawerHost.value, undefined)
  assert.equal(state.presented.value, false)
  state.visible.value = true
  state.afterLeave()
  assert.equal(state.presented.value, true)
  assert.equal(state.drawerHost.value, undefined)
})

test('opt-in H5 confirmations escape a card into their own themed workspace, preserving drawer priority and inline defaults', t => {
  const state = confirmation('H5')
  t.after(state.stop)
  const root = {}
  state.portalOrigin.value = { closest: selector => selector === '.mobile-workspace' ? root : null }
  assert.equal(state.pageHost.value, undefined)
  state.props.rootPortal = true
  assert.equal(state.pageHost.value, root)
  state.props.inline = true
  assert.equal(state.pageHost.value, undefined)
  state.props.inline = false
  state.portalOrigin.value = undefined
  assert.equal(state.pageHost.value, 'body')
  assert.match(dialog, /:to="drawerHost \|\| pageHost \|\| 'body'" :disabled="!drawerHost && !pageHost"/)
})

for (const platform of ['APP_HARMONY', 'APP_ANDROID']) {
  test(platform + ' keeps a root confirmation and its scrim together until exit and respects host readiness', t => {
    const state = confirmation(platform)
    t.after(state.stop)
    assert.equal(state.nativePortal.value, undefined)
    assert.equal(state.renderPortal.value, true)
    state.props.rootPortal = true
    state.visible.value = true
    assert.equal(state.renderPortal.value, false)
    state.host.ready.value = true
    assert.equal(state.renderPortal.value, true)
    assert.equal(state.nativePortal.value.selector, state.host.selector)
    state.visible.value = false
    assert.equal(state.renderPortal.value, true)
    state.afterLeave()
    assert.equal(state.renderPortal.value, false)
    state.props.nativeInline = true
    assert.equal(state.nativePortal.value, undefined)
    assert.equal(state.renderPortal.value, true)
    assert.match(dialog, /<Teleport v-if="renderPortal"[\s\S]*?mobile-confirm-scrim[\s\S]*?<wd-popup[\s\S]*?<\/Teleport>/)
  })
}

// uni-app H5 can replace the previous invalidation handler for a single watch.
// A retained surface then prevents the next, unrelated dialog restoring focus.
test('closing a searchable drawer releases its layer and pending focus listener together', () => {
  const source = coreSource('components/MobileBottomSheet.vue')
  const watchBody = source.slice(source.indexOf('watch(panel,'), source.indexOf('watch([visible, panel,'))
  const { outputText } = ts.transpileModule(watchBody, { compilerOptions: { target: ts.ScriptTarget.ES2022 } })
  const layers = new Set()
  let update
  let release
  class Frame extends EventTarget {
    closest() { return this }
    contains() { return false }
  }
  const register = frame => {
    layers.add(frame)
    return () => layers.delete(frame)
  }
  Function('watch', 'HTMLElement', 'panel', 'document', 'vueDrawer', 'visible', 'props', 'registerDrawerSurface',
    'nextTick', 'focusDrawerTarget', outputText)(
    (_, callback) => { update = callback }, Frame, {}, {}, { value: true }, {}, { initialFocus: 'input' },
    register, () => assert.fail('stale focus callback'), () => {})
  for (let i = 0; i < 3; i++) {
    const frame = new Frame()
    update(frame, undefined, fn => { release = fn })
    assert.equal(layers.size, 1)
    release()
    assert.equal(layers.size, 0)
    frame.isConnected = true
    frame.contains = () => true
    frame.dispatchEvent(new Event('focusin'))
  }
})
