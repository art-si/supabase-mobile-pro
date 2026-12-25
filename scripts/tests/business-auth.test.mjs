import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import * as sessions from '../../packages/mobile-core/src/session-snapshot.ts'
import * as rest from '../../packages/mobile-core/src/supabase-rest.ts'

const source = readFileSync(new URL('../../packages/mobile-core/src/business-auth.ts', import.meta.url), 'utf8')
const script = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText

function grant(id, expires_at = Date.now() / 1000 + 600) {
  return { user: { id }, access_token: 'access-' + id, refresh_token: 'refresh-' + id, expires_at }
}

function client(refresh) {
  const values = new Map()
  const redirects = []
  const dependencies = {
    vue, './session-snapshot': sessions, './supabase-rest': rest,
    './workspace-account': { workspaceAccount: () => false, leaveWorkspace: () => false },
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
    verify: async () => () => {}, clear() {}, revoke: async () => {}, password: async id => grant(id)
  })
  values.set('session', JSON.stringify(grant('A', 1)))
  auth.hydrate()
  return { auth, values, redirects }
}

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
