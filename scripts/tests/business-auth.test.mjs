import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import * as sessions from '../../packages/mobile-core/src/stores/session/session-snapshot.ts'
import * as rest from '../../packages/mobile-core/src/api/transport/supabase-rest.ts'
import * as errors from '../../packages/mobile-core/src/utils/errors/user-facing-error.ts'

const source = coreSource('business-auth.ts')
const script = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText

function grant(id, expires_at = Date.now() / 1000 + 600) {
  return { user: { id }, access_token: 'access-' + id, refresh_token: 'refresh-' + id, expires_at }
}

function client(refresh, workspace = {}, overrides = {}) {
  const values = new Map()
  const redirects = []
  const dependencies = {
    vue, './session-snapshot': sessions, './supabase-rest': rest, './user-facing-error.ts': errors,
    './workspace-account': { workspaceAccount: () => false, leaveWorkspace: () => false, ...workspace },
    './login-navigation': { redirectToLogin: () => redirects.push('login') }
  }
  const uni = {
    getStorageSync: key => values.get(key),
    setStorageSync: (key, data) => values.set(key, data),
    removeStorageSync: key => values.delete(key)
  }
  const exports = {}
  Function('require', 'exports', 'uni', script)(key => dependencies[key], exports, uni)
  const auth = exports.useBusinessAuth({
    app: 'fixture', api: 'example', storageKey: 'session', refresh,
    verify: async () => () => {}, clear() {}, revoke: async () => {}, password: async id => grant(id),
    ...overrides
  })
  values.set('session', JSON.stringify(grant('A', 1)))
  auth.hydrate()
  return { auth, values, redirects }
}

test('a saved workspace grant cannot admit a different user even when refresh succeeds', async t => {
  const storage = new Map()
  globalThis.window = { sessionStorage: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key)
  } }
  t.after(() => { delete globalThis.window })
  sessions.createSessionSnapshot('session:workspace', 'example', 'tab:A').saveRefresh('old')
  const { auth } = client(async () => grant('B'), {
    workspaceAccount: () => true,
    requestWorkspaceSession: async (_, scope) => { scope('tab'); return { ...grant('A'), refresh_token: '' } }
  })
  await assert.rejects(auth.enterFromWorkspace(), /账号已切换/)
  assert.equal(auth.user.value, null)
  assert.equal(storage.size, 0)
  await auth.enterFromWorkspace()
  assert.equal(auth.user.value.id, 'A')
})

test('simultaneous requests share refresh and cannot replay under a different login', async () => {
  let calls = 0
  const delayed = Promise.withResolvers()
  const { auth } = client(() => { calls++; return delayed.promise })
  const results = Promise.allSettled([auth.withFreshAccess(assert.fail), auth.withFreshAccess(assert.fail)])
  assert.equal(calls, 1)
  await auth.login('B', 'fixture')
  delayed.resolve(grant('A'))
  assert.ok((await results).every(item => item.status === 'rejected'))
  assert.equal(auth.user.value.id, 'B')
})

test('a read during sign-in cannot refresh the previous account into the new revision', async () => {
  const delayed = Promise.withResolvers()
  let refreshes = 0
  const { auth, values } = client(async () => { refreshes++; return grant('A') }, {}, {
    password: () => delayed.promise
  })
  const next = auth.login('B', 'fixture')
  await assert.rejects(auth.withFreshAccess(assert.fail), /切换账号/)
  await assert.rejects(auth.refreshSession(), /切换账号/)
  await assert.rejects(auth.enterFromWorkspace(), /切换账号/)
  assert.equal(await auth.ensureValidSession(), false)
  delayed.resolve(grant('B'))
  await next
  assert.equal(refreshes, 0)
  assert.equal(await auth.withFreshAccess(async token => token), 'access-B')
  assert.equal(JSON.parse(values.get('session')).user.id, 'B')
})

test('a stale login only revokes its own grant, even for two attempts by the same user', async () => {
  const first = Promise.withResolvers(), revoked = []
  const { auth } = client(assert.fail, {}, {
    password: async (id, attempt) => attempt === 'first' ? first.promise : grant(id),
    revoke: async (access, local) => { revoked.push([access, local]) }
  })
  const previous = auth.login('B', 'first')
  await auth.login('B', 'second')
  first.resolve({ ...grant('B'), access_token: 'previous' })
  await assert.rejects(previous, /登录状态已变更/)
  assert.deepEqual(revoked, [['previous', true]])
  assert.equal(auth.token.value, 'access-B')
})

test('a failed password attempt leaves the original account usable', async () => {
  const { auth } = client(async () => grant('A'), {}, { password: async () => { throw Error('denied') } })
  await assert.rejects(auth.login('B', 'fixture'), /denied/)
  assert.equal(await auth.withFreshAccess(async token => token), 'access-A')
})

test('a late logout response does not redirect a newer login in progress', async () => {
  const revoke = Promise.withResolvers(), login = Promise.withResolvers()
  const { auth, redirects } = client(assert.fail, {}, { revoke: () => revoke.promise, password: () => login.promise })
  const previous = auth.logout()
  const next = auth.login('B', 'fixture')
  revoke.resolve()
  await previous
  assert.deepEqual(redirects, [])
  login.resolve(grant('B'))
  await next
  assert.equal(auth.user.value.id, 'B')
})

test('only revoked refresh grants clear storage and redirect, even for concurrent requests', async () => {
  for (const status of [400, 429, 503]) {
    const { auth, values, redirects } = client(async () => {
      throw new rest.ApiRequestError({ error_code: 'session_not_found' }, undefined, status)
    })
    await Promise.all([auth.ensureValidSession(), auth.ensureValidSession()])
    assert.equal(values.has('session'), status !== 400)
    assert.equal(redirects.length, status === 400 ? 1 : 0)
  }
})

test('expired access retries once, one-use operations and business denials never replay', async () => {
  let refreshes = 0, calls = 0
  const { auth } = client(async () => { refreshes++; return grant('A') })
  await auth.login('A', 'fixture')
  const expired = new rest.ApiRequestError({ message: 'untranslated' }, undefined, 401)
  const denied = new rest.ApiRequestError({ code: '42501', message: 'JWT expired' }, undefined, 403)
  await assert.rejects(auth.withFreshAccess(async () => { throw denied }), denied)
  await assert.rejects(auth.withFreshAccess(async () => { throw expired }, false), expired)
  assert.equal(refreshes, 0)
  await assert.rejects(auth.withFreshAccess(async () => { calls++; throw expired }), expired)
  assert.equal(calls, 2)
  assert.equal(refreshes, 1)
  assert.equal(auth.isLoggedIn.value, true)
})

test('Huawei goes through the same business checks and revokes only a denied grant', async () => {
  const calls = []
  const { auth, values } = client(assert.fail, {}, {
    async verify(access) {
      if (access === 'access-denied') throw Error('no business profile')
      return () => calls.push(access)
    },
    async revoke(access, local) { calls.push([access, local]) },
  })
  await auth.loginWithHuawei(grant('allowed'))
  assert.equal(JSON.parse(values.get('session')).user.id, 'allowed')
  await assert.rejects(auth.loginWithHuawei(grant('denied')), /no business profile/)
  assert.equal(auth.isLoggedIn.value, false)
  assert.deepEqual(calls, ['access-allowed', ['access-denied', true]])
})
