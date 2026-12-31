import assert from 'node:assert/strict'
import { test } from 'node:test'
import { consumerMatches } from './consumer-sources.mjs'
import { createSessionSnapshot, createSessionTask, needsRefresh, RefreshGrantError, rotateRefresh } from '../../packages/mobile-core/src/stores/session/session-snapshot.ts'
import { refreshRejected } from '../../packages/mobile-core/src/utils/errors/supabase-errors.ts'
import { ApiRequestError } from '../../packages/mobile-core/src/api/transport/supabase-rest.ts'

test('consumer stores do not duplicate Supabase refresh rules or infer sessions from login timestamps', () => {
  const violations = consumerMatches(/grant_type=refresh_token|refresh_token_(?:not_found|already_used)|\.error_code\b|\blast_sign_in_at\b/)
  assert.deepEqual(violations, [])
})

test('Supabase error_code takes precedence over numeric HTTP code, independent of locale', () => {
  const revoked = { code: 400, error_code: 'refresh_token_not_found', msg: 'unavailable' }
  assert.equal(refreshRejected(new ApiRequestError(revoked, undefined, 400)), true)
  for (const status of [0, 408, 429, 502]) assert.equal(refreshRejected({ status, ...revoked }), false)
  for (const status of [400, 401, 403]) {
    assert.equal(refreshRejected({ status, code: 'bad_jwt' }), false)
    assert.equal(refreshRejected({ status, message: 'session_not_found' }), false)
  }
  assert.equal(needsRefresh(undefined), true)
  assert.equal(needsRefresh(Date.now() / 1000 + 3600), false)
})

test('readers share a rotation, stale completion cannot remove the new account task', async () => {
  const run = createSessionTask()
  const old = Promise.withResolvers()
  const next = Promise.withResolvers()
  const a = run(1, () => old.promise)
  assert.equal(run(1, assert.fail), a)
  const b = run(2, () => next.promise)
  old.resolve('first')
  assert.equal(await a, 'first')
  assert.equal(run(2, assert.fail), b)
  next.reject(new Error('offline'))
  await assert.rejects(b, /offline/)
  assert.equal(await run(2, async () => 'retry'), 'retry')
})

test('rotation precedes admission and never saves credentials after logout', async () => {
  const saved = []
  const exchange = async () => ({ access_token: 'access', refresh_token: 'rotated' })
  await rotateRefresh('before', exchange, () => false, value => saved.push(value))
  assert.deepEqual(saved, [])
  const grant = await rotateRefresh('before', exchange, () => true, value => saved.push(value))
  assert.equal(grant.access, 'access')
  assert.deepEqual(saved, ['rotated'])
  await assert.rejects(rotateRefresh('before', async () => ({access_token:'same',refresh_token:'same'}), () => true, assert.fail))
})

test('a new workspace login, another account or another project cannot resume a separate login', t => {
  const values = new Map()
  globalThis.window = { sessionStorage: {
    setItem: (key, value) => values.set(key, value), getItem: key => values.get(key), removeItem: key => values.delete(key)
  } }
  t.after(() => { delete globalThis.window })
  for (const [api, owner] of [['one','tab:B'], ['one','new:A'], ['two','tab:A']]) {
    createSessionSnapshot('app', 'one', 'tab:A').saveRefresh('token')
    assert.equal(createSessionSnapshot('app', 'one', 'tab:A').readRefresh(), 'token')
    assert.equal(createSessionSnapshot('app', api, owner).readRefresh(), '')
    assert.equal(values.size, 0)
  }
})

test('authentication state is independent of diagnostic text and unknown provider codes', () => {
  for (const message of ['JWT expired', 'session_not_found', '账号已注销', 'unavailable', '']) {
    const error = data => new ApiRequestError({ message, ...data }, undefined, 400)
    assert.equal(refreshRejected(error({})), false)
    assert.equal(refreshRejected(error({ error_code: 'future_failure', code: 'session_expired' })), false)
    assert.equal(refreshRejected(error({ error_code: ' ', code: 'session_expired' })), true)
    assert.equal(refreshRejected(error({ code: 400, error_code: 'session_expired' })), true)
    assert.equal(refreshRejected(error({ code: 'session_expired_extra' })), false)
  }
})

test('only a failure of the refresh exchange can be a rejected grant', async () => {
  const failure = new ApiRequestError({ code: 'session_not_found' }, undefined, 401)
  const rotate = exchange => rotateRefresh('before', exchange, () => true, assert.fail)
  await assert.rejects(rotate(async () => { throw failure }), error =>
    error instanceof RefreshGrantError && error.rejected)
  await assert.rejects(rotate(async () => { throw new ApiRequestError({}, undefined, 403) }), error =>
    error instanceof RefreshGrantError && !error.rejected)
  assert.ok(!(failure instanceof RefreshGrantError))
})
