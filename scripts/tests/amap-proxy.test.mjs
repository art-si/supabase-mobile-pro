import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const source = readFileSync(new URL('../../packages/mobile-server/amap-js.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
})
const exports = {}
Function('exports', outputText)(exports)
const makeHandler = options => exports.createAmapJsHandler({
  key: 'public-test-key', securityCode: 'server-test-code', allowedOrigins: ['https://localhost'],
  reserve: () => true, ...options
})
const request = (path, origin = 'https://localhost') => new Request('https://maps.example.org/_AMapService' + path, {
  headers: { Origin: origin, 'Sec-Fetch-Site': 'cross-site' }
})

test('cross-site WebView access is opt-in and restricted to the configured origin', async () => {
  const deniedByDefault = await makeHandler()(request('/health'))
  assert.equal(deniedByDefault.status, 403)
  assert.equal(deniedByDefault.headers.get('access-control-allow-origin'), null)
  const handler = makeHandler({ allowCrossSite: true })
  const health = await handler(request('/health'))
  assert.equal(health.status, 204)
  assert.equal(health.headers.get('access-control-allow-origin'), 'https://localhost')
  assert.equal(health.headers.get('cross-origin-resource-policy'), 'cross-origin')
  const deniedOrigin = await handler(request('/health', 'https://untrusted.example'))
  assert.equal(deniedOrigin.status, 403)
  assert.equal(deniedOrigin.headers.get('access-control-allow-origin'), null)
})

test('allowed requests stay limited to map routes, use the budget, and hide the server code', async () => {
  let upstream
  let reservations = 0
  const handler = makeHandler({ allowCrossSite: true, reserve: () => { reservations++; return true },
    fetcher: async url => { upstream = url; return new Response('{}', { headers: { 'content-type': 'application/json' } }) } })
  const response = await handler(request('/v4/map/styles?key=public-test-key'))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://localhost')
  assert.equal(upstream.hostname, 'webapi.amap.com')
  assert.equal(upstream.searchParams.get('jscode'), 'server-test-code')
  assert.equal(await response.text(), '{}')
  assert.equal(reservations, 1)
  assert.equal((await handler(request('/other?key=public-test-key'))).status, 404)
  assert.equal((await handler(request('/v4/map/styles?key=another-key'))).status, 400)
  assert.equal(reservations, 1)
})
