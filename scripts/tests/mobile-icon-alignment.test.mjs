import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import * as icons from '../../packages/mobile-core/src/icons.ts'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const file = new URL('../../packages/mobile-core/src/components/MobileIcon.vue', import.meta.url)
const source = parse(readFileSync(file, 'utf8')).descriptor.scriptSetup.content

test('Harmony registers the three opted-in text weights independently of icon fonts', () => {
  const raw = readFileSync(new URL('../native-icon-font.ts', file), 'utf8')
  for (const [harmony, optIn] of [[false, true], [true, false], [true, true]]) {
    const script = preprocess(raw, { APP: true, APP_HARMONY: harmony }, { type: 'js' })
    const { outputText } = ts.transpileModule(script, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
    })
    const exports = {}, fonts = new Map()
    const uni = { loadFontFace: face => fonts.set(face.family, face.source) }
    Function('require', 'exports', 'uni', '__MOBILE_PRO_SC__', outputText)(
      () => ({ onLaunch: callback => callback() }), exports, uni, optIn)
    exports.useNativeIconFont()
    for (const weight of [400, 500, 700]) {
      assert.equal(fonts.get('ProSC' + weight), harmony && optIn
        ? "url('/static/fonts/pro-sc-" + weight + ".ttf')" : undefined)
    }
    assert.equal(fonts.get('Mobile Pro Icons'), "url('/static/fonts/mobile-pro-icons.ttf')")
    assert.equal(fonts.get('wd-icons'), "url('/static/fonts/wd-icons.ttf')")
  }
})

function loadIcon(platform) {
  const script = preprocess(source, platform, { type: 'js' })
  const { descriptor } = parse(`<script setup lang="ts">${script}</script>`)
  const { outputText } = ts.transpileModule(compileScript(descriptor, { id: 'icon' }).content, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  const exports = {}
  Function('require', 'exports', outputText)(id => ({ vue, '../icons': icons })[id], exports)
  return props => exports.default.setup(props, { expose() {} })
}

test('native icons use the same type-relative alignment as H5 without moving the box', () => {
  const web = loadIcon({ H5: true })
  const native = loadIcon({ APP: true, VUE3_VAPOR: true })
  const props = vue.reactive({ name: 'flag', size: 20, color: '#0f6b5b' })
  const { glyphStyle, iconStyle } = native(props)
  assert.equal(web(props).glyphStyle.value.transform, 'translateX(-.029em)')
  assert.deepEqual(glyphStyle.value, { fontSize: '20px', color: props.color, transform: 'translateX(-0.58px)' })
  assert.deepEqual(iconStyle.value, { width: '20px', height: '20px', fontSize: '20px', color: props.color })
  props.size = '30px'
  assert.equal(glyphStyle.value.transform, 'translateX(-0.87px)')
  props.name = 'location'
  assert.equal(glyphStyle.value.transform, undefined)
  props.alignToLabel = true
  assert.equal(glyphStyle.value.transform, 'translateY(1.35px)')
  props.size = '30rpx'
  assert.equal(glyphStyle.value.transform, undefined)
})
