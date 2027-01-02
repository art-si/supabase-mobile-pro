import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { nativeMapProvider, prepareAndroidAmapKey, prepareHarmonyAmapKey, prepareNativeMapProvider, prepareNativeMapRuntimeProvider, verifyAmapPlugin, withoutTencentMapModule } from '../mobile-x-native-map.mjs'

test('native provider selection keeps H5 and WeChat on their own engine', () => {
  for (const platform of ['app-harmony', 'app-android', 'app-ios']) {
    assert.equal(nativeMapProvider({}, platform), 'tencent')
    assert.equal(nativeMapProvider({ nativeMap: 'amap' }, platform), 'amap')
  }
  for (const platform of ['web', 'mp-weixin']) assert.equal(nativeMapProvider({ nativeMap: 'amap' }, platform), undefined)
  assert.throws(() => nativeMapProvider({ nativeMap: 'unknown' }, 'app-harmony'), /Unsupported/)
  const harmonyFirst = { nativeMap: { 'app-harmony': 'amap' } }
  assert.equal(nativeMapProvider(harmonyFirst, 'app-harmony'), 'amap')
  assert.equal(nativeMapProvider(harmonyFirst, 'app-android'), 'tencent')
  assert.equal(nativeMapProvider(harmonyFirst, 'app-ios'), 'tencent')
  assert.throws(() => nativeMapProvider({ nativeMap: { 'mp-weixin': 'amap' } }, 'app-harmony'), /Unsupported native map target/)
})

test('switching one native platform removes its Tencent module without changing other apps or modules', () => {
  const modules = { 'uni-map': { tencent: {} }, 'uni-location': { system: {} } }
  const native = { distribute: { modules } }
  const original = { 'app-harmony': native, 'app-android': native }
  const staged = withoutTencentMapModule(original, 'app-harmony')
  assert.deepEqual(staged['app-harmony'].distribute.modules, { 'uni-location': { system: {} } })
  assert.deepEqual(staged['app-android'].distribute.modules, modules)
  assert.deepEqual(original['app-harmony'].distribute.modules['uni-map'], { tencent: {} })
})

test('the shared native map stages the real AMap component and context together', () => {
  const source = coreSource('components/MobileNativeMap.vue')
  assert.equal(prepareNativeMapProvider(source, 'tencent'), source)
  const amap = prepareNativeMapProvider(source, 'amap')
  assert.match(amap, /<amap\s/)
  const runtime = coreSource('native-map.ts')
  assert.equal(prepareNativeMapRuntimeProvider(runtime, 'tencent'), runtime)
  assert.ok(prepareNativeMapRuntimeProvider(runtime, 'amap').includes("configuredNativeMapProvider = 'amap' as NativeMapProvider"))
  assert.ok(amap.includes('v-if="canMount"'))
  assert.match(amap, /:polylines="polylines"/)
  assert.match(amap, /uni\.createAmapContext\(props\.mapId, scope\)/)
  assert.doesNotMatch(amap, /<map\s|uni\.createMapContext\(/)
  assert.match(amap, /createNativeMapLoadDeadline/)
  assert.throws(() => prepareNativeMapProvider('<map />', 'amap'), /no longer matches/)
})

test('Android map icons use Fresco asset URIs only for resources inside the APK', () => {
  const src = readFileSync(new URL('../../packages/mobile-core/native/map-projection/app-android/register.uts', import.meta.url), 'utf8')
  const body = src.match(/^function mobileMapIconPath\([^]*?^}/m)[0]
  const path = runInNewContext(ts.transpileModule(body, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  }).outputText + '\nmobileMapIconPath', { UTSAndroid: {
    convert2AbsFullPath: src => src.startsWith('/static/') ? 'file:///android_asset/apps/sample/www' + src : src
  } })
  assert.equal(path('/static/map/icon.png'), 'asset:///apps/sample/www/static/map/icon.png')
  for (const prefix of ['/android_asset/', 'file:/android_asset/', 'file://android_asset/', 'file:///android_asset/'])
    assert.equal(path(prefix + 'apps/icon.png'), 'asset:///apps/icon.png')
  for (const value of ['https://example.test/icon.png', '/storage/emulated/0/icon.png',
    'content://photo/icon', 'file:///data/app/icon.png', 'file:///android_asset_other/icon.png',
    'https://example.test/android_asset/icon.png', 'file:/a/android_asset/icon.png'])
    assert.equal(path(value), value)
})

test('missing, old, or platform-incomplete AMap source cannot silently compile a fallback', t => {
  const parent = resolve(tmpdir())
  const root = mkdtempSync(join(parent, 'mobile-pro-amap-'))
  t.after(() => {
    assert.ok(root.startsWith(parent + sep) && root.slice(parent.length + 1).startsWith('mobile-pro-amap-'))
    rmSync(root, { recursive: true, force: true })
  })
  assert.throws(() => verifyAmapPlugin(root, 'app-harmony'), /AMAP_NATIVE_PLUGIN_REQUIRED/)
  const metadata = join(root, 'package.json')
  writeFileSync(metadata, JSON.stringify({ id: 'uni-map-amap', version: '1.0.0' }))
  assert.throws(() => verifyAmapPlugin(root, 'app-harmony'), /AMAP_NATIVE_PLUGIN_VERSION/)
  writeFileSync(metadata, JSON.stringify({ id: 'uni-map-amap', version: '1.5.1' }))
  assert.throws(() => verifyAmapPlugin(root, 'app-harmony'), /AMAP_NATIVE_PLATFORM_REQUIRED/)
  const native = join(root, 'utssdk/app-harmony')
  mkdirSync(native, { recursive: true })
  assert.throws(() => verifyAmapPlugin(root, 'app-harmony'), /AMAP_NATIVE_PLATFORM_REQUIRED/)
  writeFileSync(join(native, 'presence-check.uts'), '// File presence fixture; never used to build or run a map.')
  assert.equal(verifyAmapPlugin(root, 'app-harmony'), root)
})

test('Android AMap replaces only staged SDK metadata, ignores commented examples and fails closed', t => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-pro-amap-'))
  const file = join(root, 'AndroidManifest.xml')
  t.after(() => {
    assert.ok(root.startsWith(join(tmpdir(), 'mobile-pro-amap-')))
    rmSync(root, { recursive: true, force: true })
  })
  const key = 'a'.repeat(32), next = 'b'.repeat(32)
  const marker = 'com.amap.api.v2.apikey'
  const example = '<meta-data android:name="' + marker + '" android:value="sample" />'
  const other = '<meta-data android:name="other" android:value="retain" />'
  const source = '<manifest><application android:label="name">' + other + '<!-- ' + example + ' --></application></manifest>'
  assert.throws(() => prepareAndroidAmapKey(file, key), /AMAP_ANDROID_CONFIG_REQUIRED/)
  writeFileSync(file, source)
  for (const invalid of [undefined, '', key + '"', 'x'.repeat(32)]) {
    assert.throws(() => prepareAndroidAmapKey(file, invalid), /AMAP_ANDROID_API_KEY_REQUIRED/)
    assert.equal(readFileSync(file, 'utf8'), source)
  }
  prepareAndroidAmapKey(file, ' ' + key + ' ')
  assert.ok(readFileSync(file, 'utf8').includes(example.replace('sample', key)))
  prepareAndroidAmapKey(file, next)
  const staged = readFileSync(file, 'utf8')
  assert.equal(staged.split(marker).length, 2)
  assert.ok(staged.includes(other) && staged.includes(example.replace('sample', next)))
  assert.ok(!staged.includes(key))
  assert.throws(() => prepareAndroidAmapKey(file), /AMAP_ANDROID_API_KEY_REQUIRED/)
  for (const malformed of ['<manifest/>', source + source, '<application/>', '<application>' + marker + '</application>']) {
    writeFileSync(file, malformed)
    assert.throws(() => prepareAndroidAmapKey(file, key), /AMAP_ANDROID_CONFIG_INVALID/)
    assert.equal(readFileSync(file, 'utf8'), malformed)
  }
})

test('Harmony AMap requires a native SDK key and only updates staged JSON5 metadata', t => {
  const parent = resolve(tmpdir())
  const root = mkdtempSync(join(parent, 'mobile-pro-amap-'))
  t.after(() => {
    assert.ok(root.startsWith(parent + sep) && root.slice(parent.length + 1).startsWith('mobile-pro-amap-'))
    rmSync(root, { recursive: true, force: true })
  })
  const file = join(root, 'module.json5')
  assert.throws(() => prepareHarmonyAmapKey(file, 'local-fixture'), /AMAP_HARMONY_CONFIG_REQUIRED/)
  writeFileSync(file, '{ module: { metadata: false } }')
  assert.throws(() => prepareHarmonyAmapKey(file, 'local-fixture'), /AMAP_HARMONY_CONFIG_INVALID/)
  const source = `{
    module: { // host configuration uses JSON5
      metadata: [{ name: 'other', value: 'retain' }],
      requestPermissions: [{ name: 'ohos.permission.INTERNET' }],
    },
  }`
  writeFileSync(file, source)
  assert.throws(() => prepareHarmonyAmapKey(file, ' '), /AMAP_HARMONY_API_KEY_REQUIRED/)
  assert.equal(readFileSync(file, 'utf8'), source)

  prepareHarmonyAmapKey(file, ' first-fixture ')
  prepareHarmonyAmapKey(file, 'second-fixture')
  const staged = readFileSync(file, 'utf8')
  assert.deepEqual(JSON.parse(staged).module, {
    metadata: [{ name: 'other', value: 'retain' }, { name: 'AMAP_API_KEY', value: 'second-fixture' }],
    requestPermissions: [{ name: 'ohos.permission.INTERNET' }]
  })
  prepareHarmonyAmapKey(file)
  assert.equal(readFileSync(file, 'utf8'), staged)
})
