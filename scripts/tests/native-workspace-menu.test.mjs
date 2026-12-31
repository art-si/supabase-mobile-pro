import { coreSource } from '../mobile-core-source.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import {glassScript} from './glass-platform.mjs'

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')
const sheet = coreSource('components/MobileBottomSheet.vue')
const menu = coreSource('components/MobileGlassMenu.vue')
const scope = sheet.slice(sheet.indexOf('const nativeInsetHeading ='), sheet.indexOf('const nativePreferenceCloseStyle ='))
function material(platform, { enabled=true, fitted=true, glass=true, nested=false, dark=false } = {}) {
  const run = Function('computed','props','fittedMenu','glassDrawer','parentSheet','systemInsets','nativeAnchor','nativePreferenceMaterial','insetForm','preferenceDrawer',
    glassScript(scope,platform) + '\nreturn [nativeMenuTint.value, nativePreferenceContentStyle.value]')
  const ref = value => ({value})
  return run(fn => ref(fn()), {menuBackdrop:enabled}, ref(fitted), ref(glass), ref(nested),
    ref({'--mobile-glass-track':dark ? '#34353b' : '#c6c5c9'}), ref(null), ref(undefined), ref(false), ref(false))
}

test('the workbench sheet uses one tinted moving frame and transparent inner panels', () => {
  assert.match(menu, /:menu-backdrop="menuBackdrop && mode === 'sheet' && depth === 0"/)
  assert.match(sheet,/nativeMenuTint\.value \? 'backdrop-filter:blur\(12px\);'/)
  assert.deepEqual(material('APP_HARMONY'),['rgba(255,255,255,.74)',{backgroundColor:'transparent'}])
  assert.deepEqual(material('APP_HARMONY',{dark:true}),['rgba(22,24,33,.74)',{backgroundColor:'transparent'}])
})

test('a solid theme, ordinary sheet, nested layer or different platform retains its current fill', () => {
  for (const flags of [{enabled:false},{glass:false},{fitted:false},{nested:true}]) {
    assert.deepEqual(material('APP_HARMONY',flags),['',undefined])
  }
  assert.deepEqual(material('APP_ANDROID'),['',undefined])
})

test('Harmony lookup keeps the H5 gap outside the search lens and omits it with the field', () => {
  const lookup = coreSource('components/MobileLookupHome.vue')
  assert.match(lookup, /<view v-if="spec.searchable !== false" class="lookup-search">\s*<MobileSearch\b[^>]*\/>\s*<\/view>/)
  const gap = lookup.match(/\.lookup-body\s*\{[^}]*gap:\s*([^;]+);/)?.[1]
  assert.ok(gap)
  assert.equal(lookup.match(/\.lookup-search\s*\{\s*padding-bottom:\s*([^;]+);/)?.[1], gap)
  assert.equal(lookup.match(/\.lookup-block\s*\{\s*margin-bottom:\s*([^;]+);/)?.[1], gap)
})

test('only separated alphanumeric IDs get tighter tracking in Harmony lookups',()=>{
  const source = coreSource('components/MobileLookupHome.vue')
  const fn = source.slice(source.indexOf('function identifierClass'), source.indexOf('let revision = 0'))
  const forTarget = target => Function(ts.transpileModule(glassScript(fn, target), {
    compilerOptions: {target:ts.ScriptTarget.ES2022}
  }).outputText + '\nreturn identifierClass')()
  const classify = forTarget('APP_HARMONY')
  for (const id of ['HZ-20261226-3008', 'TMS-20261226-110', 'ORD_01/2']) {
    assert.equal(classify(id),'lookup-number--identifier')
    assert.equal(forTarget('APP_ANDROID')(id),'')
    assert.equal(forTarget('H5')(id),'')
  }
  for (const label of ['陈晓林','李明','浙A·A1000','装配线定期检查 1','示例-123','platform','A-B',1,null]) {
    assert.equal(classify(label),'')
  }
})
