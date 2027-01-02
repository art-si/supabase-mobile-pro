import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'

const { preprocess } = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
const android = { APP: true, APP_ANDROID: true, VUE3_VAPOR: true }
const ios = { APP: true, APP_IOS: true, VUE3_VAPOR: true }
const wx = { MP_WEIXIN: true }

function load(name, platform, uni, dependencies = {}, browser) {
  const source = preprocess(coreSource(name + '.ts'), platform, { type: 'js' })
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  const exports = {}
  function dependency(id) {
    if (id === './location-error') return load('location-error', platform, uni)
    if (id === './runtime-failure') return load('runtime-failure', platform, uni)
    assert.ok(Object.hasOwn(dependencies, id), 'Unexpected import ' + id)
    return dependencies[id]
  }
  Function('exports', 'require', 'uni', 'window', 'getCurrentPages', outputText)(exports, dependency, uni, browser, uni?.pages)
  return exports
}

test('Android gated root mounts its overlay once, keeping tab state and nested navigation history', () => {
  function gate(depth, initial = false) {
    let accept, mounted
    const routes = Array.from({ length: depth }, () => 'pages/home/index')
    const calls = []
    const ready = { value: initial }
    const vue = {
      onMounted(callback) { mounted = callback },
      ref: value => ({ value }),
      watch(input, callback, options) {
        assert.equal(input, ready)
        assert.deepEqual(options, { once: true, flush: 'post' })
        accept = callback
      }
    }
    const uni = {
      pages: () => routes.map(route => ({ route })),
      reLaunch: options => calls.push(['root', options]),
      redirectTo: options => calls.push(['nested', options])
    }
    const { useNativeEntryOverlay } = load('use-native-entry-overlay', android, uni, { vue })
    const visible = useNativeEntryOverlay(ready, () => '/pages/home/index?tab=spots')
    mounted?.()
    return { calls, visible, routes, open() { ready.value = true; accept?.(true) } }
  }
  for (const [depth, method] of [[1, 'root'], [2, 'nested']]) {
    const { calls, visible, open } = gate(depth)
    assert.equal(visible.value, false)
    assert.equal(calls.length, 0)
    open()
    assert.equal(calls.length, 1)
    assert.equal(calls[0][0], method)
    assert.equal(calls[0][1].url, '/pages/home/index?tab=spots')
    assert.equal(visible.value, false)
    calls[0][1].fail()
    assert.equal(visible.value, true)
  }
  const alreadyAccepted = gate(1, true)
  assert.equal(alreadyAccepted.visible.value, true)
  assert.equal(alreadyAccepted.calls.length, 0)
  const background = gate(1)
  background.routes.push('pages/settings/index')
  background.open()
  assert.equal(background.calls.length, 0)
})

test('system location requests supported options and converts each coordinate exactly once', async () => {
  const coordinates = load('coordinates', android, {})
  const point = { longitude: 114.1745, latitude: 30.6121, accuracy: 8, address: 'fixture' }
  for (const [platform, expectedType, geocode] of [[android, 'wgs84', false], [ios, 'wgs84', true], [wx, 'gcj02', true]]) {
    let prompted = 0
    const uni = {
      getAppAuthorizeSetting: () => ({ locationAuthorized: 'authorized', locationAccuracy: 'full' }),
      authorize: ({ success }) => { prompted++; success() },
      getLocation(options) {
        assert.equal(options.type, expectedType)
        assert.equal(options.geocode, geocode)
        options.success(point)
      }
    }
    const location = load('location', platform, uni, { './coordinates': coordinates })
    const fix = await location.captureNativeGcj02({ requirePrecise: true })
    const expected = expectedType === 'wgs84' ? coordinates.wgs84ToGcj02(point.longitude, point.latitude) : [point.longitude, point.latitude]
    assert.deepEqual([fix.longitude, fix.latitude], expected)
    assert.equal(fix.accuracyM, 8)
    assert.equal(fix.address, 'fixture')
    assert.equal(prompted, platform === wx ? 1 : 0)
  }
})

test('Android first-run denial is passive until a location action, then persists real decisions', async () => {
  const storage = new Map()
  let code = 1505600
  let permission = 'denied'
  let calls = 0
  const uni = {
    getAppAuthorizeSetting: () => ({ locationAuthorized: permission }),
    getStorageSync: key => storage.get(key) ?? '',
    setStorageSync: (key, value) => storage.set(key, value),
    getLocation: options => { calls++; options.fail({ errCode: code, errMsg: 'getLocation:fail' }) }
  }
  const open = () => load('location', android, uni, { './coordinates': {} })
  const first = open()
  assert.equal(first.nativeLocationPermission(), 'prompt')
  assert.equal(calls, 0)
  assert.equal(storage.size, 0)
  await assert.rejects(first.captureNativeGcj02(), /超时/)
  assert.equal(first.nativeLocationPermission(), 'prompt')
  code = 1505004
  await assert.rejects(first.captureNativeGcj02(), /定位权限/)
  assert.equal(first.nativeLocationPermission(), 'denied')
  assert.equal(open().nativeLocationPermission(), 'denied')
  assert.deepEqual([...storage.values()], ['1'])
  permission = 'authorized'
  assert.equal(first.nativeLocationPermission(), 'granted')
  permission = 'not determined'
  assert.equal(first.nativeLocationPermission(), 'prompt')
  assert.equal(calls, 2)
})

test('native precise check-in rejects reduced permission and propagates platform errors', async () => {
  const coordinates = load('coordinates', android, {})
  let response = (options) => options.success({ longitude: 114, latitude: 30, accuracy: 1000 })
  let permission = 'not determined'
  const uni = {
    getAppAuthorizeSetting: () => ({ locationAuthorized: permission, locationAccuracy: 'reduced' }),
    getLocation: (options) => response(options)
  }
  const location = load('location', android, uni, { './coordinates': coordinates })
  for (const [os, expected] of [['not determined', 'prompt'], ['authorized', 'granted'], ['denied', 'denied']]) {
    permission = os
    assert.equal(location.nativeLocationPermission(), expected)
  }
  assert.equal((await location.captureNativeGcj02()).accuracyM, 1000)
  await assert.rejects(location.captureNativeGcj02({ requirePrecise: true }), /精确位置/)
  response = (options) => options.success({ longitude: NaN, latitude: 30, accuracy: 4 })
  await assert.rejects(location.captureNativeGcj02(), /有效坐标/)
  for (const [errCode, message] of [[1505004, /定位权限/], [1505800, /精确位置/], [1505600, /超时/]]) {
    response = (options) => options.fail({ errCode, errMsg: 'getLocation:fail' })
    await assert.rejects(location.captureNativeGcj02(), message)
  }
})

test('Capacitor shares location mechanics while the host chooses approximate or precise permission', async () => {
  const coordinates = load('coordinates', android, {})
  const location = load('location', android, {}, { './coordinates': coordinates })
  let permission = { location: 'denied', coarseLocation: 'granted' }
  const calls = []
  const plugin = {
    checkPermissions: async () => permission,
    requestPermissions: async () => { calls.push('request'); return permission },
    getCurrentPosition: async options => {
      calls.push(options)
      return { coords: { longitude: 114, latitude: 30, accuracy: 120 } }
    }
  }
  const fix = await location.captureCapacitorGcj02(plugin)
  assert.deepEqual([fix.longitude, fix.latitude], coordinates.wgs84ToGcj02(114, 30))
  assert.equal(calls[0].enableHighAccuracy, false)
  assert.equal(calls[0].timeout, 12000)
  assert.equal(calls[0].maximumAge, 0)
  calls.length = 0
  await assert.rejects(location.captureCapacitorGcj02(plugin, { requirePrecise: true }), location.LocationPermissionError)
  assert.equal(calls.length, 0)
  permission = { location: 'prompt', coarseLocation: 'granted' }
  plugin.requestPermissions = async () => { calls.push('request'); return { ...permission, location: 'granted' } }
  await location.captureCapacitorGcj02(plugin, { requirePrecise: true, timeout: 15000, maximumAge: 5000 })
  assert.equal(calls[0], 'request')
  assert.equal(calls[1].enableHighAccuracy, true)
  assert.equal(calls[1].timeout, 15000)
  assert.equal(calls[1].maximumAge, 5000)
})

test('Harmony keeps the first location prompt distinct from a refusal, and accepts approximate access', async () => {
  const harmony = { APP: true, APP_HARMONY: true, VUE3_VAPOR: true }
  const coordinates = load('coordinates', harmony, {})
  let state = 'prompt'
  const switchRequests = []
  const fix = { longitude: 114, latitude: 30, accuracy: 120, reducedAccuracy: true }
  const fallback = { getAppAuthorizeSetting: () => ({ locationAuthorized: 'denied' }) }
  const location = load('location', harmony, fallback, {
    './coordinates': coordinates,
    '@/uni_modules/mobile-pro-location': {
      harmonyApproximateLocationState: () => state,
      getHarmonyApproximateLocation: async requestService => { switchRequests.push(requestService); return fix }
    }
  })
  for (const expected of ['prompt', 'granted', 'denied', 'unavailable']) {
    state = expected
    assert.equal(location.nativeLocationPermission(), expected)
  }
  state = 'unknown'
  assert.equal(location.nativeLocationPermission(), 'denied')
  const locationFix = await location.captureNativeGcj02()
  const [longitude, latitude] = coordinates.wgs84ToGcj02(fix.longitude, fix.latitude)
  assert.deepEqual(locationFix, { longitude, latitude, accuracyM: 120, address: null, reducedAccuracy: true })
  await location.captureNativeGcj02({ requestLocationService: true })
  assert.deepEqual(switchRequests, [false, true])
  fix.latitude = NaN
  await assert.rejects(location.captureNativeGcj02(), /有效坐标/)
})

test('Harmony precise location waits for permission and reports refusal and disabled service', async () => {
  const harmony = { APP: true, APP_HARMONY: true, VUE3_VAPOR: true }
  const coordinates = load('coordinates', harmony, {})
  const fix = { longitude: 114, latitude: 30, accuracy: 8, reducedAccuracy: false }
  let outcome = fix
  const calls = []
  const location = load('location', harmony, {}, {
    './coordinates': coordinates,
    '@/uni_modules/mobile-pro-location': {
      getHarmonyPreciseLocation: async requestService => {
        calls.push(requestService)
        if (outcome instanceof Error) throw outcome
        return outcome
      }
    }
  })
  const precise = await location.captureNativeGcj02({ requirePrecise: true })
  assert.deepEqual([precise.longitude, precise.latitude], coordinates.wgs84ToGcj02(114, 30))
  assert.equal(precise.accuracyM, 8)
  assert.deepEqual(calls, [false])
  for (const [code, message] of [
    ['LOCATION_DENIED', /定位权限/],
    ['LOCATION_PRECISE_DENIED', /精确位置/],
    ['LOCATION_SERVICE_OFF', /系统定位服务/]
  ]) {
    outcome = Object.assign(new Error('changed vendor text'), { code })
    await assert.rejects(location.captureNativeGcj02({ requirePrecise: true }), message)
  }
  outcome = { ...fix, reducedAccuracy: true }
  await assert.rejects(location.captureNativeGcj02({ requirePrecise: true }), /精确位置/)
})

test('appearance uses the native OS, Mini Program host, and browser media listeners', () => {
  let changes = 0
  const refresh = () => { changes++ }
  for (const [platform, api, browser] of [
    [android, { getDeviceInfo: () => ({ osTheme: 'dark' }), onOsThemeChange: fn => fn() }],
    [wx, { getAppBaseInfo: () => ({ hostTheme: 'dark' }), onHostThemeChange: fn => fn() }],
    [wx, { getAppBaseInfo: () => ({ theme: 'dark' }), onThemeChange: fn => fn() }],
    [{ H5: true }, {}, { matchMedia: () => ({ matches: true, addEventListener: (_, fn) => fn() }) }]
  ]) {
    const appearance = load('system-appearance', platform, api, {}, browser)
    assert.equal(appearance.systemIsDark(), true)
    appearance.watchSystemTheme(refresh)
  }
  assert.equal(changes, 4)
})

test('the same square avatar crop stays covered after dragging, zooming and rotating', () => {
  const { avatarCropFrame } = load('avatar-crop', android, {})
  const wide = avatarCropFrame(1200, 600, 768, 384, 0, 1, 900, 80)
  assert.deepEqual(wide, { x: 192, y: 0, centerX: 768, centerY: 384, width: 1536, height: 768 })
  const quarterTurn = avatarCropFrame(1200, 600, 768, 384, 90, 2, -900, 1000)
  assert.deepEqual(quarterTurn, { x: -192, y: 576, centerX: 0, centerY: 1536, width: 3072, height: 1536 })
})

test('Vapor avatar initialization waits for the image-info callback and ignores completion after close', async () => {
  const code = preprocess(coreSource('components/MobileNativeAvatarCropper.vue').split('</script>')[0], android, { type: 'js' })
  assert.doesNotMatch(code, /createCanvasContextAsync/)
  const body = code.match(/^async function initialize\([^]*?^}/m)[0]
  const compiled = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  for (const flow of ['success', 'failed', 'closed']) {
    const calls = []
    let read
    const device = { getImageInfo(options) { read = options } }
    const { isLocalMediaFile } = load('native-media-file', android, device)
    const editor = Function('uni', 'isLocalMediaFile', 'calls', `
      const props = { src:'unifile://cache/fixture.png', maxBytes:1000000 }
      const photoSrc = { set value(path) { calls.push(path) } }
      let width, height, disposed = false
      function resize() {}
      function draw() { calls.push([width,height]) }
      function cannotRead() { calls.push('error') }
      function uploadImageSize(w,h) { calls.push([w,h]) }
      ${compiled}
      return { initialize, close: () => { disposed = true } }
    `)(device, isLocalMediaFile, calls)
    const result = editor.initialize()
    assert.equal(read.src, 'unifile://cache/fixture.png')
    assert.deepEqual(calls, [])
    if (flow === 'closed') editor.close()
    if (flow === 'failed') read.fail(new Error('bad file'))
    else read.success({ width:1728, height:576 })
    await result
    assert.deepEqual(calls, flow === 'closed' ? [] : flow === 'failed' ? ['error'] : [[1728,576], [1728,576], read.src])
  }
})

test('Android exports only the avatar layer and releases intermediate files after success, failure and dismissal', async () => {
  const code = preprocess(coreSource('components/MobileNativeAvatarCropper.vue').split('</script>')[0], android, { type: 'js' })
  const body = code.match(/^async function exportPhoto\([^]*?^}/m)[0]
  const compiled = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  for (const flow of ['success', 'large', 'compressFailed', 'closed', 'sameFile']) {
    const deleted = [], sent = [], failures = []
    const image = 'unifile://cache/avatar.png'
    const output = flow === 'sameFile' ? image : 'unifile://cache/avatar.jpg'
    const layer = { takeSnapshot({ success }) { success({ tempFilePath: image }) } }
    const device = {
      compressImage({ src, compressedWidth, compressedHeight, quality, success, fail }) {
        assert.deepEqual([src, compressedWidth, compressedHeight, quality], [image, 768, 768, 88])
        if (flow === 'compressFailed') return fail(Error('encode failed'))
        if (flow === 'closed') editor.close()
        success({ tempFilePath: output })
      },
      getFileSystemManager: () => ({
        unlink({ filePath }) { deleted.push(filePath) },
        getFileInfo({ filePath, success }) {
          assert.equal(filePath, output)
          success({ size: flow === 'large' ? 100001 : 6000 })
        }
      })
    }
    const { readLocalMediaSize } = load('native-media-file', android, device)
    const editor = Function('uni', 'readLocalMediaSize', 'emit', 'cannotSave', `
      const edge = 768, props = { maxBytes: 100000 }
      let disposed = false
      ${compiled}
      return { exportPhoto, close: () => { disposed = true } }
    `)(device, readLocalMediaSize, (event, value) => sent.push({event, ...value}), () => failures.push('failed'))
    await editor.exportPhoto(layer)
    assert.equal(failures.length, ['large', 'compressFailed'].includes(flow) ? 1 : 0)
    if (flow === 'success' || flow === 'sameFile') {
      assert.deepEqual(deleted, image === output ? [] : [image])
      assert.equal(sent.length, 1)
      assert.equal(sent[0].event, 'confirm')
      assert.equal(sent[0].tempFilePath, output)
      sent[0].dispose()
    } else assert.deepEqual(sent, [])
    assert.deepEqual(deleted, flow === 'compressFailed' || image === output ? [image] : [image, output])
  }
})

test('location recovery prefers bridge and browser codes and isolates native-only diagnostics', () => {
  const { locationFailure } = load('location-error', android, {})
  assert.equal(locationFailure({ code: 1, message: 'wait' }), 'denied')
  assert.equal(locationFailure({ code: 3, errMsg: 'auth deny' }), 'timeout')
  assert.equal(locationFailure({ code: 'unmapped', errMsg: 'auth deny' }), 'unavailable')
  assert.equal(locationFailure({ errMsg: 'getFuzzyLocation:fail auth deny' }), 'denied')
  assert.equal(locationFailure(new Error('LOCATION_SERVICE_OFF')), 'unavailable')
})
