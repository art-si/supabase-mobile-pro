import assert from 'node:assert/strict'
import test from 'node:test'
import { inspectMobileSource } from '../check-mobile-quality.mjs'

test('mobile checks distinguish configuration and SDK contracts from embedded deployment settings', () => {
  const endpoint = 'https://example.supabase.co'
  assert.deepEqual(inspectMobileSource('project.json', JSON.stringify({ endpoint })), [])
  assert.deepEqual(inspectMobileSource('map.ts', "const sdk = 'https://webapi.amap.com/maps'"), [])
  assert.deepEqual(inspectMobileSource('host.ts', '// any http://localhost:1234\nconst api = import.meta.env.VITE_API'), [])
  for (const source of [
    "const url = '" + endpoint + "'",
    "const url = 'http://localhost:5173/'",
    "const url = 'http://localhost:' + 5186",
    "const url = 'https://10.0.0.1/api'",
    "const url = origin + ':3016'",
    "const url = 'https://org.github.io/app/'"
  ]) {
    assert.equal(inspectMobileSource('app.ts', source)[0]?.rule, '写死部署地址')
  }
})

test('both Vue script blocks and the template are checked with original line numbers', () => {
  const source = [
    '<script lang="ts">export const value: any = 0</script>',
    '<script setup lang="ts">',
    'const label = reason instanceof Error ? reason.message : fallback',
    'console.debug(label)',
    '</script>',
    '<template><a href="http://127.0.0.1:5180">go</a></template>'
  ].join('\n')
  const findings = inspectMobileSource('App.vue', source)
  assert.deepEqual(findings.map(item => item.line).sort(), [1, 3, 4, 6])
  assert.equal(inspectMobileSource('errors.ts', 'const show = e => e instanceof Error ? e.message : fallback')[0]?.rule, '透出未分类异常')
})

test('diagnostics omit credentials, including those in configuration and native files', () => {
  for (const value of ['sb_secret_testkey123456', '-----BEGIN PRIVATE KEY-----', 'VITE_SUPABASE_SERVICE_ROLE_KEY', 'VITE_AMAP_SECURITY_JS_CODE']) {
    for (const file of ['app.json', 'bridge.uts', 'Host.java', 'source.ts']) {
      const findings = inspectMobileSource(file, JSON.stringify({ value }))
      assert.equal(findings.length, 1)
      assert.ok(!JSON.stringify(findings).includes(value))
    }
  }
})
