import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import * as icons from '../../packages/mobile-core/src/assets/icons/icons.ts'
import { nativeTextProfile, textFonts, tmsFamily, tmsWeights } from '../mobile-text.mjs'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const source = parse(coreSource('components/MobileIcon.vue')).descriptor.scriptSetup.content

test('Harmony registers the three opted-in text weights independently of icon fonts', () => {
  const raw = coreSource('native-icon-font.ts')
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

test('both Vapor targets register the H5 text weights alongside the independent icon families', () => {
  const raw = coreSource('native-icon-font.ts')
  const recipe = { nativeTypography: 'tms-sc' }
  for (const target of ['android', 'harmony', 'ios', 'web', 'mp-weixin']) {
    const expected = target === 'android' || target === 'harmony'
    const profile = nativeTextProfile(recipe, target)
    const paths = textFonts(profile)
    assert.equal(paths.length, expected ? tmsWeights.length : 0)
    assert.equal(nativeTextProfile({}, target), undefined)
    const script = preprocess(raw, { APP_ANDROID: target === 'android', APP_HARMONY: target === 'harmony' }, { type: 'js' })
    const { outputText } = ts.transpileModule(script, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
    })
    const exports = {}, fonts = new Map()
    const uni = { loadFontFace: face => fonts.set(face.family, face.source) }
    Function('require', 'exports', 'uni', '__MOBILE_TMS_SC__', outputText)(
      () => ({ onLaunch: callback => callback() }), exports, uni, tmsWeights)
    exports.useNativeIconFont()
    assert.equal(fonts.size, paths.length + 2)
    for (const [i, name] of paths.entries()) {
      assert.equal(fonts.get(tmsFamily(tmsWeights[i])), "url('/static/fonts/" + name + "')")
      const ttf = readFileSync(new URL('../../packages/mobile-core/assets/fonts/' + name, import.meta.url))
      assert.equal(ttf.readUInt32BE(0), 0x10000)
    }
  }
  assert.equal(tmsFamily('300'), 'TmsSC400')
  assert.equal(tmsFamily('750'), 'TmsSC700')
  assert.equal(tmsFamily('bold'), 'TmsSC700')
  assert.equal(tmsFamily('650'), 'TmsSC650')
})

function loadIcon(platform, metrics = null) {
  const script = preprocess(source, platform, { type: 'js' })
  const { descriptor } = parse(`<script setup lang="ts">${script}</script>`)
  const { outputText } = ts.transpileModule(compileScript(descriptor, { id: 'icon' }).content, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  const exports = {}
  Function('require', 'exports', outputText)(id => ({
    vue: { ...vue, inject: () => metrics }, '../icons': icons, '../system-insets': {}
  })[id], exports)
  return props => exports.default.setup(props, { expose() {} })
}

test('native icons use the same type-relative alignment as H5 without moving the box', () => {
  const web = loadIcon({ H5: true })
  const metrics = vue.ref({ '--mobile-window-width': '375px', '--mobile-type-label': '13px' })
  const native = loadIcon({ APP: true, VUE3_VAPOR: true }, metrics)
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
  assert.equal(glyphStyle.value.transform, 'translateY(0.675px)')
  assert.equal(web(props).iconStyle.value.width, '30rpx')
  metrics.value['--mobile-window-width'] = '361px'
  props.size = '1.125rem'
  assert.equal(iconStyle.value.width, '17.328px')
  assert.equal(glyphStyle.value.fontSize, iconStyle.value.height)
  props.size = '1em'
  props.emRole = 'label'
  assert.equal(iconStyle.value.height, '13px')
  metrics.value['--mobile-type-label'] = '19.5px'
  assert.equal(iconStyle.value.width, '19.5px')
  assert.equal(glyphStyle.value.transform, 'translateY(0.877px)')
})
