import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, onScopeDispose, reactive, ref, watch } from 'vue'
import { glassScript } from './glass-platform.mjs'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const sheet = coreSource('components/MobileBottomSheet.vue')
const picker = new URL('../../modules/supabase-mobile-tms-driver/src/components/business/layout/DriverServicePicker/index.vue', import.meta.url)
const plain = code => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
const web = { H5:true, APP:false, VUE3_VAPOR:false, MP_WEIXIN:false }
const weixin = { ...web, H5:false, MP_WEIXIN:true }
const script = s => s.slice(s.indexOf('<script setup'), s.indexOf('</script>'))
const template = flags => preprocess(sheet.slice(sheet.indexOf('<template>'), sheet.lastIndexOf('</template>')), flags, { type:'html' })

test('the H5 drawer and fallback frame both wait for a real pull, including while a search is loading', async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  t.mock.timers.enable({ apis:['setTimeout'] })
  const code = glassScript(script(sheet), 'H5')
  const pull = code.slice(code.indexOf('const nativePulled ='), code.indexOf('onScopeDispose(resetNativePull)') + 'onScopeDispose(resetNativePull)'.length)
  const frame = code.slice(code.indexOf('const frameRefreshing ='), code.indexOf('useOverlayFocus(computed'))
  const init = Function('ref', 'computed', 'watch', 'onScopeDispose', 'visible', 'props', 'emit', 'nativePullSettleMs',
    plain(pull + '\n' + frame) + '\nreturn {nativePulled, frameRefreshing, refreshFromPull, refreshFrame}')
  const visible = ref(true), props = reactive({refreshing:false, refreshable:true, busy:false}), events = []
  const controls = scope.run(() => init(ref, computed, watch, onScopeDispose, visible, props, event => {
    events.push(event)
    props.refreshing = true
  }, 350))
  const markup = template(web)
  for (const [name, action] of [['nativePulled', 'refreshFromPull'], ['frameRefreshing', 'refreshFrame']]) {
    assert.ok(markup.includes(':refresher-triggered="' + name + '"'))
    assert.ok(markup.includes('@refresherrefresh="' + action + '"'))
    props.refreshing = true
    await nextTick()
    assert.equal(controls[name].value, false)
    controls[action]()
    assert.equal(events.length, 0, 'pull during existing request must not issue a second read')
    props.refreshing = false
    await nextTick()
    t.mock.timers.tick(350)
    controls[action]()
    controls[action]()
    assert.deepEqual(events.splice(0), ['refresh'])
    // Render the active request before advancing the simulated network delay.
    await nextTick()
    t.mock.timers.tick(350)
    assert.equal(controls[name].value, true)
    props.refreshing = false
    await nextTick()
    assert.equal(controls[name].value, false)
    controls[action]()
    visible.value = false
    assert.equal(controls[name].value, false)
    visible.value = true
    events.length = 0
  }
})

test('the mini program retains its host-controlled refresh state and Vapor keeps its existing gesture gate', () => {
  const mini = preprocess(script(sheet), weixin, { type:'js' })
  assert.doesNotMatch(mini, /nativePulled|refreshFromPull/)
  assert.match(mini, /const frameRefreshing = computed\([^]*?return props\.refreshing/)
  assert.match(mini, /function refreshFrame\(\)\s*\{\s*emit\('refresh'\)/)
  assert.match(template(weixin), /:refresher-triggered="frameRefreshing"/)
  for (const target of ['APP_HARMONY', 'APP_ANDROID']) {
    const code = glassScript(script(sheet), target)
    assert.doesNotMatch(code, /frameRefreshing|refreshFrame/)
    assert.match(code, /function refreshFromPull\(\)/)
  }
})

test('driver H5 shows one loading state and a new search cancels the pull presentation', {skip:!existsSync(picker)}, async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const source = readFileSync(picker, 'utf8')
  const code = glassScript(script(source), 'H5')
  const segment = code.slice(code.indexOf('const opened ='), code.indexOf('function pick('))
  const init = Function('ref', 'computed', 'watch', 'props', 'useDriverServiceList',
    plain(segment) + '\nreturn {opened, search, find, refresh, loading, pulling}')
  const reading = ref(false)
  let calls = 0
  const state = scope.run(() => init(ref, computed, watch, {kind:'pickup'}, () => ({
    loading: reading, clear() { reading.value = false }, load() { reading.value = true; calls++ },
  })))
  state.opened.value = true
  await nextTick()
  assert.equal(state.pulling.value, false)
  assert.equal(state.loading.value, true)
  state.refresh()
  assert.equal(calls, 1)
  reading.value = false
  state.refresh()
  assert.equal(state.pulling.value, true)
  assert.equal(state.loading.value, false)
  state.search.value = '007'
  assert.equal(state.pulling.value, false)
  state.find('007')
  assert.equal(state.loading.value, true)
  assert.equal(calls, 3)
  reading.value = false
  assert.equal(state.loading.value, false)
  for (const target of ['APP_HARMONY', 'APP_ANDROID']) {
    assert.doesNotMatch(glassScript(script(source), target), /pulling\.value = requesting\.value/)
  }
})
