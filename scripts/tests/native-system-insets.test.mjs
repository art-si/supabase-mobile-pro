import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { computed, shallowRef } from 'vue'
import ts from 'typescript'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const source = coreSource('system-insets.ts')

function loadInsets(platform, bridge, vue) {
  const text = preprocess(source, platform, { type: 'js' })
  const { outputText } = ts.transpileModule(text, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  } })
  const exports = {}
  runInNewContext(outputText, { exports, require: id => id === './glass-bridge' ? bridge : id === 'vue' ? vue : {} })
  return exports
}

const insets = (platform, bridge) => loadInsets(platform, bridge).getSafeTop

const full = { screenHeight: 780, windowHeight: 780, statusBarHeight: 64, safeAreaInsets: { top: 64 } }
const android = { APP: true, APP_ANDROID: true, VUE3_VAPOR: true }

test('local weight faces survive a round trip through both native reading preferences', () => {
  for (const target of [android, { APP: true, VUE3_VAPOR: true, APP_HARMONY: true }]) {
    const palette = shallowRef({})
    const api = loadInsets(target, {}, { computed, inject: key => {
      assert.equal(key, api.systemInsetsKey)
      return palette
    } })
    const style = api.useNativeLabelFont()
    for (const family of [undefined, 'serif', 'monospace', undefined]) {
      palette.value = { '--mobile-display-family': family }
      for (const local of ['TmsSC650', 'ProSC500']) {
        assert.equal(({ fontFamily: local, ...style.value }).fontFamily, family || local)
      }
    }
  }
  for (const platform of [{ H5: true }, { MP_WEIXIN: true }]) {
    assert.equal(loadInsets(platform).useNativeLabelFont(), undefined)
  }
})

test('local form, button and theme weight overrides apply only to the text run', () => {
  for (const [name, labels] of [
    ['MobileField', ['mobile-field__label-text']],
    ['MobileInlineLabel', ['mobile-inline-pair__label']],
    ['MobileSectionHeading', ['mobile-section-heading__title', 'mobile-section-heading__description']],
    ['MobileThemeCards', ['theme-picker__name']]
  ]) {
    const source = coreSource('components/' + name + '.vue')
    const template = preprocess(source, android, { type: 'html' })
    for (const label of labels) assert.match(template, new RegExp('<text\\b[^>]*class="' + label + '"[^>]*:style="labelFont"'))
    assert.doesNotMatch(template, /<MobileIcon\b[^>]*:style="labelFont"/)
  }
})

test('a full-window Android page uses the real system bars and cutout, independent of title height', () => {
  let top = 24
  const measure = insets(android, { readSystemTop: () => top })
  assert.equal(measure(full), 24)
  top = 69.5
  assert.equal(measure(full), 69.5)
  assert.equal(measure({ ...full, windowHeight: 690 }), 64)
})

test('unmounted, older and non-Android hosts preserve the runtime safe area', () => {
  for (const value of [0, -1, NaN, 900]) {
    assert.equal(insets(android, { readSystemTop: () => value })(full), 64)
  }
  assert.equal(insets(android, {})(full), 64)
  for (const target of [{ H5: true }, { MP_WEIXIN: true }, { APP: true, VUE3_VAPOR: true, APP_HARMONY: true }]) {
    const measure = insets(target, { readSystemTop: () => 24 })
    assert.equal(measure(full), 64)
    assert.equal(measure({ ...full, safeAreaInsets: { top: 72 } }), 72)
  }
})
