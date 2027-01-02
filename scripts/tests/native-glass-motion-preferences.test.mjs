import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, ref, watch } from 'vue'

const read = path => readFileSync(new URL('../../packages/mobile-core/' + path, import.meta.url), 'utf8')
const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
function load(source, deps = {}, globals = {}) {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const api = {}
  Function('exports', 'require', ...Object.keys(globals), outputText)(api, name => deps[name], ...Object.values(globals))
  return api
}

test('Android preference-only probes need no view and real attachments can still request a retry', () => {
  const android = read('uni_modules/mobile-pro-glass/utssdk/app-android/index.uts')
  let mode = 0, reads = 0
  const { bindGlass } = load(android, {}, {
    GlassEffect: { motionMode: () => ({ toDouble: () => mode }) },
    uni: { getElementById() { reads++; return null } }
  })
  assert.equal(bindGlass('', '', false), 0)
  mode = 1
  assert.equal(bindGlass('', '', false), 1)
  assert.equal(reads, 0)
  assert.equal(bindGlass('rail', 'lens', true), -1)
  assert.ok(reads > 0)
})

test('Harmony API 23+ respects the current preference for both controls and Sweep', () => {
  const device = { sdkApiVersion: 22 }
  let reduced = true, queries = 0
  const accessibility = { isAnimationReduceEnabledSync() { queries++; return reduced } }
  const native = load(read('uni_modules/mobile-pro-harmony/utssdk/app-harmony/index.uts'), {
    '@ohos.deviceInfo': { __esModule:true, default: device },
    '@ohos.accessibility': { __esModule:true, default: accessibility }
  })
  const bridge = coreSource('glass-bridge.ts')
  const mode = api => {
    const { bindGlass, updateGlassWave } = load(bridge, { './harmony-visual-bridge': api })
    return [bindGlass('', '', false), bindGlass('track', 'lens', true), updateGlassWave('page', 360)]
  }
  assert.deepEqual(mode(native), [1, 1, -1])
  assert.equal(queries, 0)
  device.sdkApiVersion = 23
  assert.deepEqual(mode(native), [0, 0, 0])
  assert.equal(queries, 3)
  reduced = false
  assert.deepEqual(mode(native), [1, 1, -1])
  accessibility.isAnimationReduceEnabledSync = () => { throw Error('unavailable') }
  assert.deepEqual(mode(native), [1, 1, -1])
  assert.deepEqual(mode(load(coreSource('harmony-visual-bridge.ts'))), [1, 1, -1])
})

test('both native counters use the displayed em and settle without a frame under reduced motion', () => {
  const script = coreSource('components/MobileGlassCounter.vue').split('<script setup lang="ts">')[1].split('</script>')[0]
  const reel = load(coreSource('glass-counter-model.ts'))
  const sizes = [[{}, 44], [{ compact: true }, 13], [{ follow: true }, 13], [{ large: true }, 60]]
  for (const harmony of [false, true]) for (const [props, em] of sizes) {
    const flags = { APP: true, VUE3_VAPOR: true, APP_HARMONY: harmony, H5: false }
    let change, pending = 0, reduced = true
    const { columns } = load(preprocess(script, flags, { type: 'js' }) + '\nexport { columns }', {
      vue: { shallowRef: value => ({ value }), watch: (_, fn) => { change = fn } },
      '../display-settings': { useControlGlass: () => ({ value: true }) },
      '../glass-binding': { bindGlass: () => reduced ? 0 : 1 },
      '../glass-counter-model': {
        createNativeReel(value, size) {
          assert.equal(size, em)
          return reel.createNativeReel(value, size)
        }
      }
    }, { defineProps: () => ({ value: '10', ...props }), setTimeout: () => ++pending })
    change(['32', true], undefined, () => {})
    assert.equal(pending, 0)
    assert.deepEqual(columns.value.map(col => col.cells.map(cell => cell.digit)), [[3], [2]])
    reduced = false
    change(['45', true], undefined, () => {})
    assert.equal(pending, 1)
  }
})

test('reduced sheets and anchored menus settle without a timer and keep the presentation callbacks', async t => {
  const script = coreSource('components/MobileBottomSheet.vue')
  const presentation = script.slice(script.indexOf('watch(nativePresented,'), script.indexOf('onBackPress(() =>'))
  const scope = effectScope()
  t.after(() => scope.stop())
  for (const anchored of [false, true]) {
    const nativePresented = ref(false), nativeMounted = ref(false), nativeRaised = ref(false)
    const reducedMotion = ref(false), menuTransform = ref('scale(.1)')
    const events = [], releases = []
    let reduced = true, scheduled = 0
    scope.run(() => load('let menuMotion\n' + presentation, {}, {
      watch, nextTick, nativePresented, nativeMounted, nativeRaised, reducedMotion, menuTransform,
      nativeOverlayHost: { selector: '#workspace' }, sheetSurfaceId: 'surface',
      releaseGlassSheetEditor(sheet, page) { releases.push([sheet, page, nativeMounted.value]) },
      fluid: 'travel', animateSheet: computed(() => !reducedMotion.value), props: { opening: 'stretch' },
      nativeAnchor: ref(anchored ? {} : null), bottomDrawer: ref(!anchored),
      bindGlass: () => reduced ? 0 : 1, emit(name) { if (name !== 'menu-frame') events.push(name) },
      animateMenu() { scheduled++; return () => {} }, setTimeout: () => ++scheduled, clearTimeout() {}
    }))
    for (const open of [true, false]) {
      nativePresented.value = open
      await nextTick()
      await nextTick()
      assert.equal(nativeMounted.value, open)
      assert.equal(nativeRaised.value, open)
      assert.equal(menuTransform.value, '')
      assert.equal(scheduled, 0)
    }
    assert.deepEqual(events, ['after-enter', 'after-leave'])
    assert.deepEqual(releases, [['surface', 'workspace', true]])
    reduced = false
    nativePresented.value = true
    await nextTick()
    assert.equal(scheduled, anchored ? 1 : 2)
  }
})

test('direct sheet dragging still works without a release spring under reduced motion', t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const { useSheetPull } = load(preprocess(coreSource('sheet-pull.ts'), { H5: false }, { type: 'js' }), {
    vue: { computed, ref, watch, onBeforeUnmount() {} }, './glass-physics': load(coreSource('glass-physics.ts'))
  }, { setTimeout: () => assert.fail('unexpected release spring') })
  let dismissals = 0
  const pull = scope.run(() => useSheetPull(() => true, () => dismissals++, () => true))
  const touch = clientY => ({ touches: [{ clientY, clientX: 50 }] })
  for (const y of [20, 125]) {
    pull.start(touch(0))
    pull.move(touch(y))
    assert.match(pull.transform.value, /translateY/)
    pull.end()
    assert.equal(pull.transform.value, '')
  }
  assert.equal(dismissals, 1)
})
