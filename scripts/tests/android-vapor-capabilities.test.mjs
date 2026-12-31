import assert from 'node:assert/strict'
import { test } from 'node:test'
import { androidManifest } from '../android/manifest.mjs'
import { androidCapabilities } from '../android/vapor.mjs'

const glass = ['mobile-pro-glass']
const withLinks = [...glass, 'mobile-pro-links']
const auth = { authScheme: 'com.example.mobile' }
const bridge = 'UTSBridge.registerUTSMethod("mobile-pro-links", fun() { createAndroidPKCE(); openDeviceLink() })'
const login = 'proxy("mobile-pro-links",{name:"createAndroidPKCE"});proxy("mobile-pro-links",{name:"openDeviceLink"})'

test('ordinary screens and media labels do not pull in optional native components', () => {
  assert.deepEqual(androidCapabilities('const formats=["image","video","web-view"];uni.chooseMedia({})', {}, glass),
    { components: [], dependencies: [] })
})

test('vibration permission is only included by an exported vibration API', () => {
  assert.deepEqual(androidCapabilities('const unused = "vibrateShort"', {}, glass).components, [])
  assert.deepEqual(androidCapabilities('uni.vibrateShort({});uni.vibrateLong({})', {}, glass).components, ['vibrate'])
})

test('driver map and dial actions use the SDK modules without extra runtime permissions', () => {
  const calls = 'uni.openLocation({});uni.makePhoneCall({});uni.makePhoneCall({})'
  assert.deepEqual(androidCapabilities(calls, {}, glass),
    { components: ['makePhoneCall', 'openLocation'], dependencies: [] })
  assert.throws(() => androidCapabilities('uni.getLocation({})', {}, glass), /androidDebug\.location/)
  assert.doesNotThrow(() => androidCapabilities('uni.getLocation({})', { location: true }, glass))
})

test('workspace public web content includes WebKit and keeps host permission removals', () => {
  const service = login + ';e.resolveComponent("web-view")'
  assert.deepEqual(androidCapabilities(service, auth, withLinks, bridge),
    { components: ['web-view'], dependencies: ['androidx.webkit:webkit:1.6.0'] })
  const xml = androidManifest({ appId: '__UNI__LOCAL_TEST', ...auth })
  assert.match(xml, /android\.permission\.CAMERA" tools:node="remove"/)
  assert.match(xml, /android\.permission\.ACCESS_FINE_LOCATION" tools:node="remove"/)
  assert.doesNotMatch(xml, /android\.permission\.CALL_PHONE/)
})

test('video playback stages Media3 and HLS once for component or controller calls', () => {
  for (const service of ["e.resolveComponent('video')", 'uni.createVideoContext(id)?.pause()',
    'e.resolveComponent("video");uni.createVideoContext(id,ctx)']) {
    assert.deepEqual(androidCapabilities(service, {}, glass), {
      components: ['video'],
      dependencies: ['androidx.media3:media3-exoplayer:1.8.0', 'androidx.media3:media3-exoplayer-hls:1.8.0']
    })
  }
})

test('a callback requires a fresh client, plugin receipt and registered Android PKCE bridge', () => {
  for (const [service, plugins, binding] of [
    [login, glass, bridge],
    [login, withLinks, ''],
    [login, withLinks, 'fun createAndroidPKCE() {} UTSBridge.registerUTSMethod("mobile-pro-links", openDeviceLink)'],
    [login, withLinks, 'fun openDeviceLink() {} UTSBridge.registerUTSMethod("mobile-pro-links", createAndroidPKCE)'],
    ['proxy("mobile-pro-links",{name:"openDeviceLink"})', withLinks, bridge],
    ['proxy("mobile-pro-links",{name:"createAndroidPKCE"})', withLinks, bridge]
  ]) assert.throws(() => androidCapabilities(service, auth, plugins, binding), /mobile-pro-links/)
  assert.doesNotThrow(() => androidCapabilities(login, auth, withLinks, bridge))
  assert.doesNotThrow(() => androidCapabilities('openDeviceLink(url)', {}, withLinks))
})
