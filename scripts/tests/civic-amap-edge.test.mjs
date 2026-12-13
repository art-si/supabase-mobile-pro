import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

function compile(path) {
  return ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  }).outputText
}

function fixture(budget = true) {
  const shared = {}
  let serve
  const env = { SUPABASE_URL: 'https://db.example.org', SUPABASE_SERVICE_ROLE_KEY: 'server-only',
    CIVIC_AMAP_JS_KEY: 'public-test-key', CIVIC_AMAP_SECURITY_JS_CODE: 'security-code' }
  const requests = []
  const fakeFetch = async (url, options) => {
    requests.push({ url: String(url), options })
    if (String(url).startsWith(env.SUPABASE_URL)) return Response.json(budget)
    return new Response('{}', { headers: { 'content-type': 'application/json' } })
  }
  Function('exports', 'fetch', compile('../../packages/mobile-server/amap-js.ts'))(shared, fakeFetch)
  const deno = { env: { get: key => env[key] }, serve: fn => { serve = fn } }
  Function('exports', 'require', 'Deno', 'fetch', compile('../../modules/art-supabase-civic-guide/supabase/functions/civic-amap/index.ts'))(
    {}, () => shared, deno, fakeFetch)
  return { serve, requests }
}

test('edge route maps only Civic proxy paths and preserves WebView origin checks', async () => {
  const f = fixture()
  const req = path => new Request('https://project.example.org' + path, {
    headers: { Origin: 'https://localhost', 'Sec-Fetch-Site': 'cross-site' }
  })
  const health = await f.serve(req('/functions/v1/civic-amap/_AMapService/health'))
  assert.equal(health.status, 204)
  assert.equal(health.headers.get('access-control-allow-origin'), 'https://localhost')
  assert.equal((await f.serve(req('/civic-amap/_AMapService/health'))).status, 204)
  assert.equal((await f.serve(req('/other/_AMapService/health'))).status, 404)
  assert.equal(f.requests.length, 0)
})

test('edge map requests claim the independent budget before forwarding', async () => {
  const f = fixture()
  const request = () => new Request('https://project.example.org/functions/v1/civic-amap/_AMapService/v4/map/styles?key=public-test-key', {
    headers: { Origin: 'https://localhost', 'Sec-Fetch-Site': 'cross-site' }
  })
  assert.equal((await f.serve(request())).status, 200)
  assert.equal(f.requests.length, 2)
  assert.match(f.requests[0].url, /civic_map_claim_budget$/)
  assert.match(f.requests[1].url, /^https:\/\/webapi\.amap\.com\//)
  const blocked = fixture(false)
  assert.equal((await blocked.serve(request())).status, 429)
  assert.equal(blocked.requests.length, 1)
})
