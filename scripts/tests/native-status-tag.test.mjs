import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { parse } from '@vue/compiler-sfc'
import { compileString } from 'sass'
import { computed, ref } from 'vue'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const source = coreSource('components/MobileStatusTag.vue')
const { descriptor } = parse(source)
const styles = compileString(descriptor.styles[0].content).css

for (const platform of ['APP_HARMONY', 'APP_ANDROID', 'APP_IOS']) test(platform + ' status lighting follows the glass and appearance preferences without painting over the label', () => {
  const flags = { APP: true, VUE3_VAPOR: true, [platform]: true }
  const script = preprocess(descriptor.scriptSetup.content, flags, { type: 'js' })
  const gate = script.slice(script.indexOf('const lightRim ='), script.indexOf('defineOptions'))
  const glass = ref(true), palette = ref({ '--mobile-glass-track': '#c6c5c9' })
  const enabled = Function('computed', 'glass', 'palette', gate + '\nreturn lightRim')(computed, glass, palette)
  assert.equal(enabled.value, true)
  glass.value = false
  assert.equal(enabled.value, false)
  glass.value = true
  palette.value = { '--mobile-glass-track': '#34353b' }
  assert.equal(enabled.value, false)
  const template = preprocess(descriptor.template.content, flags, { type: 'html' })
  assert.match(template, /v-if="lightRim" class="status-tag__rim" aria-hidden="true"[\s\S]*v-if="!hideDot"[\s\S]*\{\{ label \}\}/)
  const css = preprocess(styles, flags, { type: 'css' })
  assert.match(css, /\.status-tag\s*\{[^}]*min-height: 24px;[^}]*padding: 0 8px;/)
  assert.match(css, /\.status-tag__rim\s*\{[^}]*position: absolute;[^}]*overflow: hidden;[^}]*pointer-events: none;/)
  assert.match(css, /\.status-tag__shine\s*\{[^}]*top: 0;[^}]*height: 2px;[^}]*linear-gradient/)
  assert.match(css, /\.status-tag__shade\s*\{[^}]*bottom: 0;[^}]*height: 3px;[^}]*linear-gradient/)
})

test('the status lighting layer stays out of other renderers', () => {
  for (const flags of [{ H5: true }, { MP_WEIXIN: true }, { APP: true, APP_ANDROID: true, VUE3_VAPOR: false }]) {
    assert.doesNotMatch(preprocess(descriptor.template.content, flags, { type: 'html' }), /status-tag__rim/)
    assert.doesNotMatch(preprocess(styles, flags, { type: 'css' }), /status-tag__(?:rim|shine|shade)/)
    assert.doesNotMatch(preprocess(descriptor.scriptSetup.content, flags, { type: 'js' }), /useControlGlass/)
  }
})
