import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { clientSource, withNativeWorkspaceSources } from '../workspace-native-clients.mjs'
import { createNativeWorkspace, sharedBuiltin } from '../../packages/mobile-core/src/utils/workspace/native-workspace.ts'

const host = fileURLToPath(new URL('../../modules/supabase-mobile-workspace/', import.meta.url))
const platform = fileURLToPath(new URL('../../modules/supabase-mobile-platform/', import.meta.url))
const policy = { mode: 'builtin', status: 'active', login: 'shared' }
const row = { code: 'platform', visible: true, available: true, appId: '', workspace: { platform: policy } }

function session(t, overrides = {}) {
  const calls = []
  const controls = { back() {}, switchApp() {}, signOut() {} }
  const client = {
    async checkAvailability() {},
    async enter(grant, returned) {
      assert.equal(grant.access, 'in memory')
      assert.equal(grant.application.code, 'platform')
      assert.equal(returned, controls)
      calls.push('enter')
    },
    leave() { calls.push('leave') },
    ...overrides.client
  }
  const original = globalThis.uni
  t.after(() => {
    if (original) globalThis.uni = original
    else delete globalThis.uni
  })
  const navigate = method => ({ url, success, fail }) => {
    calls.push([method, url])
    if (overrides.navigate) overrides.navigate(success)
    else if (overrides.fail) fail(new Error('no stack'))
    else success()
  }
  globalThis.uni = { navigateTo: navigate('push'), redirectTo: navigate('replace') }
  const check = overrides.authorize || (async item => { assert.equal(item, row); calls.push('authorize'); return { access: 'in memory', application: row } })
  return { calls, ...createNativeWorkspace({ platform: client }, check, controls) }
}

test('only an explicitly enabled shared native entry may use the workspace session', async t => {
  const test = session(t)
  assert.equal(sharedBuiltin(row), true)
  for (const entry of [{ ...row, visible: false }, { ...row, available: false }, { ...row, appId: 'mini' },
    ...[null, undefined, { login: 'separate' }, { status: 'maintenance' }, { status: 'disabled' },
      { mode: 'standalone' }, { mode: 'online' }].map(p => ({ ...row, workspace: { platform: p && { ...policy, ...p } } }))]) {
    assert.equal(sharedBuiltin(entry), false)
    await assert.rejects(test.open(entry, () => true))
  }
  for (const code of ['constructor', '__proto__', 'unknown', 'platform/../home']) {
    assert.equal(test.has(code), false)
    await assert.rejects(test.open({ ...row, code, workspace: { [code]: policy } }, () => true))
  }
  assert.deepEqual(test.calls, [])
})

test('same native client is used from a tile or an in-module switch and never exposes session data', async t => {
  const instance = session(t)
  await Promise.all([instance.open(row, () => true), instance.open(row, () => true)])
  instance.close()
  instance.close()
  await instance.open(row, () => true, true)
  const home = '/clients/platform/pages/home/index'
  assert.deepEqual(instance.calls, ['authorize', 'enter', ['push', home], 'leave', 'authorize', 'enter', ['replace', home]])
})

test('stale account, changed directory and stale outstanding request cannot navigate', async t => {
  let finish
  const instance = session(t, { authorize: () => new Promise(resolve => { finish = resolve }) })
  const denied = instance.open(row, () => true)
  finish(null)
  await assert.rejects(denied)
  const late = instance.open(row, () => true)
  instance.close()
  finish({ access: 'in memory', application: row })
  await late
  assert.deepEqual(instance.calls, [])
})

test('failed startup releases the child, including a lost route while admitting', async t => {
  const fail = session(t, { fail: true })
  await assert.rejects(fail.open(row, () => true))
  assert.equal(fail.calls.at(-1), 'leave')
  let finish, started
  const entering = new Promise(resolve => { started = resolve })
  const slow = session(t, { client: { enter: () => new Promise(resolve => { finish = resolve; started() }) } })
  const launch = slow.open(row, () => true)
  await entering
  slow.close()
  finish()
  await launch
  assert.deepEqual(slow.calls, ['authorize', 'leave'])
})

test('cancelling a slow check allows an immediate retry without losing its startup screen', async t => {
  const checks = []
  const instance = session(t, { authorize: () => new Promise(resolve => checks.push(resolve)) })
  const indicator = { value: '' }
  const open = () => instance.open(row, () => true, false, indicator)
  const old = open()
  assert.equal(indicator.value, 'platform')
  instance.cancel()
  assert.equal(indicator.value, '')
  const retry = open()
  assert.equal(checks.length, 2)
  checks[0]({ access: 'in memory', application: row })
  await old
  assert.equal(indicator.value, 'platform')
  await open()
  assert.equal(checks.length, 2)
  assert.deepEqual(instance.calls, [])
  checks[1]({ access: 'in memory', application: row })
  await retry
  assert.equal(indicator.value, '')
  instance.cancel()
  assert.deepEqual(instance.calls, ['enter', ['push', '/clients/platform/pages/home/index']])
  instance.close()
  assert.equal(instance.calls.at(-1), 'leave')
})

test('cancelling during platform admission releases the child and cannot redirect a query later', async t => {
  let release, started
  const entering = new Promise(resolve => { started = resolve })
  const instance = session(t, { client: { enter: () => new Promise(resolve => { release = resolve; started() }) } })
  const indicator = { value: '' }
  const open = instance.open(row, () => true, true, indicator)
  await entering
  instance.cancel()
  assert.equal(indicator.value, '')
  release()
  await open
  assert.deepEqual(instance.calls, ['authorize', 'leave'])
})

test('a late cancel cannot revoke the client once the host has dispatched navigation', async t => {
  let dispatched, complete
  const started = new Promise(resolve => { dispatched = resolve })
  const instance = session(t, { navigate(success) { complete = success; dispatched() } })
  const indicator = { value: '' }
  const open = instance.open(row, () => true, false, indicator)
  await started
  instance.cancel()
  assert.equal(instance.calls.includes('leave'), false)
  complete()
  await open
  assert.equal(indicator.value, '')
  instance.close()
  assert.equal(instance.calls.at(-1), 'leave')
})

test('a refreshed entry or maintenance policy can veto a native launch before the client sees a token', async t => {
  for (const application of [undefined, { ...row, available: false }, { ...row, code: 'fms' },
    { ...row, workspace: { platform: { ...policy, login: 'separate' } } }]) {
    const instance = session(t, { authorize: async () => ({ access: 'in memory', application }) })
    await assert.rejects(instance.open(row, () => true), /directory changed/)
    assert.deepEqual(instance.calls, [])
  }
  const paused = session(t, { client: { checkAvailability: async () => { throw Error('maintenance') } } })
  await assert.rejects(paused.open(row, () => true), /maintenance/)
  assert.deepEqual(paused.calls, ['authorize'])
})

test('a public policy read and a fresh directory read overlap but both must finish before admission', async t => {
  let release
  const policy = new Promise(resolve => { release = resolve })
  let checking = false
  const instance = session(t, { client: { checkAvailability: () => { checking = true; return policy } } })
  const open = instance.open(row, () => true)
  assert.equal(checking, true)
  await Promise.resolve()
  assert.deepEqual(instance.calls, ['authorize'])
  release()
  await open
  assert.equal(instance.calls[1], 'enter')
})

test('a route prefix never rewrites a server path, a field placeholder or a different app', () => {
  const routes = new Set(['pages/detail/index', 'pages/home/index'])
  const sample = "const x='/pages/detail/index?id=user', y='pages/home/index', z='/pages/other/route', a='https://example.org/pages/home/index'"
  assert.equal(clientSource(sample, 'platform', routes), sample.replace("'/pages/detail", "'/clients/platform/pages/detail"))
})

test('Vapor embeds the real platform pages and uses the host API, without shipping another login', {
  skip: !existsSync(join(platform, 'src/utils/navigation/native-workspace-entry.ts')) || !existsSync(join(host, 'mobile-x.json')) ||
    !existsSync(join(platform, 'node_modules/@noble/hashes'))
}, () => {
  const config = JSON.parse(readFileSync(join(host, 'mobile-x.json')))
  const local = join(host, 'src')
  for (const platform of ['app-harmony', 'app-android', 'app-ios']) {
    withNativeWorkspaceSources(host, platform, { ...config, nativeWorkspaceClients: [] }, src => assert.equal(src, local))
    withNativeWorkspaceSources(host, platform, config, (src, recipe) => {
      const read = name => readFileSync(join(src, name), 'utf8')
      const paths = JSON.parse(read('pages.json')).pages.map(p => p.path)
      assert.ok(paths.includes('clients/platform/pages/home/index'))
      assert.ok(paths.includes('clients/platform/pages/detail/index'))
      assert.ok(!paths.includes('clients/platform/pages/login/index'))
      assert.equal(paths.length, new Set(paths).size)
      const api = read('clients/platform/api/auth/platform-api.ts')
      assert.match(api, /import.meta.env.VITE_WORKSPACE_API_URL/)
      assert.doesNotMatch(api, /import.meta.env.VITE_PLATFORM_API/)
      assert.match(api, /!directory.hasAuthorizedMenu/)
      assert.match(read('clients/platform/pages/home/index.vue'), /clients\/platform\/pages\/attachments\/index/)
      const adapter = read('clients/platform/utils/navigation/native-workspace-entry.ts')
      assert.match(adapter, /assertLoginAvailable\(await readLoginOptions\(\)\)/)
      assert.match(adapter, /acceptNativeWorkspaceGrant\(grant\)/)
      assert.match(api, /nativeEntry \?\? \(await applicationCatalog\(candidate, data\)\)/)
      assert.match(api, /!platformHost \|\| application.code !== 'platform' \|\| !sharedBuiltin\(application\)/)
      assert.match(read('utils/deployment/native-clients.ts'), /"platform": client0/)
      assert.equal(recipe.nativeFileClipboard, true)
      // Return a disposable generated project for the client dependency links.
      const project = join(src, 'generated')
      return project
    })
  }
  withNativeWorkspaceSources(host, 'web', config, src => assert.equal(src, local))
  assert.throws(() => withNativeWorkspaceSources(host, 'app-android',
    { ...config, nativeWorkspaceClients: ['../outside'] }, () => {}))
})
