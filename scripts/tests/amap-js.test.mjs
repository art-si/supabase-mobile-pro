import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

function fixture(origin, status = 204) {
  const exports = {}
  const requests = []
  const window = { location: { origin } }
  const source = readFileSync(new URL('../../packages/mobile-core/src/amap-js.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  const require = () => ({ createBrowserSdkLoader: options => async () => {
    await options.prepare()
    return options.url()
  } })
  const fetch = async (url, options) => { requests.push({ url, options }); return { status } }
  Function('exports', 'require', 'window', 'fetch', outputText)(exports, require, window, fetch)
  return { create: exports.createAmapBrowserLoader, requests, window }
}

test('the default map proxy stays on the H5 origin', async () => {
  const f = fixture('http://localhost:5175')
  await f.create('abcdefgh')()
  assert.equal(f.requests[0].url, 'http://localhost:5175/_AMapService/health')
  assert.equal(f.requests[0].options.credentials, 'same-origin')
  assert.equal(f.window._AMapSecurityConfig.serviceHost, 'http://localhost:5175/_AMapService')
})

test('Android can use an explicitly configured HTTPS proxy without sending cookies', async () => {
  const f = fixture('https://localhost')
  await f.create('abcdefgh', 'https://maps.example.org/_AMapService')()
  assert.equal(f.requests[0].url, 'https://maps.example.org/_AMapService/health')
  assert.equal(f.requests[0].options.credentials, 'omit')
  assert.equal(f.window._AMapSecurityConfig.serviceHost, 'https://maps.example.org/_AMapService')
})

test('unsafe proxy addresses and unavailable proxies do not load the SDK', async () => {
  for (const host of ['http://maps.example.org/_AMapService', 'https://user:pass@maps.example.org/_AMapService',
    'https://maps.example.org/_AMapService?key=secret', 'https://maps.example.org/other',
    'https://maps.example.org/functions/v1/map/_AMapService']) {
    const f = fixture('https://localhost')
    await assert.rejects(f.create('abcdefgh', host)(), /代理地址不可用/)
    assert.equal(f.requests.length, 0)
  }
  const f = fixture('https://localhost', 503)
  await assert.rejects(f.create('abcdefgh', 'https://maps.example.org/_AMapService')(), /代理尚未接通/)
  assert.equal(f.window._AMapSecurityConfig, undefined)
})
