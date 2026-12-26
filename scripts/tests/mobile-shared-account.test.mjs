import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSessionSnapshot } from '../../packages/mobile-core/src/session-snapshot.ts'
import { accountProfilePath, maskedAccount, publicAvatar, visibleProfileName } from '../../packages/mobile-core/src/account-profile.ts'
import { createAccountAccess } from '../../packages/mobile-core/src/account-access.ts'
import { keysToCamel, keysToSnake, buildQuery, normalizeSession, createSupabaseRest, ApiRequestError } from '../../packages/mobile-core/src/supabase-rest.ts'
import { passwordPolicyError } from '../../packages/mobile-core/src/register-validation.ts'

test('tab recovery rotates, isolates projects and removes expired or corrupt entries', t => {
  const values = new Map()
  globalThis.window = { sessionStorage: {
    setItem: (k, v) => values.set(k, v), getItem: k => values.get(k), removeItem: k => values.delete(k)
  } }
  t.after(() => { delete globalThis.window })
  const load = (api = 'one') => createSessionSnapshot('session', api)
  load().saveRefresh('first')
  const restored = load()
  assert.equal(restored.readRefresh(), 'first')
  restored.saveRefresh('second')
  assert.equal(load().readRefresh(), 'second')
  assert.deepEqual(Object.keys(JSON.parse(values.get('session'))).sort(), ['api', 'refreshToken'])
  assert.equal(load('other').readRefresh(), '')
  assert.equal(values.size, 0)
  values.set('session', 'bad JSON')
  assert.equal(load().readRefresh(), '')
  assert.equal(values.size, 0)
  load().saveRefresh('valid')
  load().saveRefresh('')
  assert.equal(load().readRefresh(), '')
  window.sessionStorage.setItem = () => { throw new Error('blocked') }
  const live = load()
  live.saveRefresh('memory-only')
  assert.equal(live.readRefresh(), 'memory-only')
  assert.equal(load().readRefresh(), '')
})

test('account cards only request a single owner and hide login identifiers', () => {
  const id = '00000000-0000-4000-8000-000000000000'
  assert.equal(accountProfilePath(id), '/rest/v1/sys_user?select=user_name,nick_name,avatar&auth_user_id=eq.' + id + '&deleted_at=is.null&limit=1')
  assert.match(accountProfilePath(id, true), /avatar,user_email,user_phone&/)
  assert.throws(() => accountProfilePath(id + '&limit=2'))
  assert.equal(visibleProfileName({ displayName: 'test@example.invalid' }), '')
  assert.equal(visibleProfileName({ displayName: '山海' }), '山海')
  assert.equal(maskedAccount('test@example.invalid'), 't•••@example.invalid')
  assert.equal(maskedAccount('13800000000'), '138••••0000')
  assert.equal(publicAvatar('https://example.invalid/a.jpg'), 'https://example.invalid/a.jpg')
  for (const url of ['javascript:1', 'http://example.invalid/a', 'https://u@example.invalid/a', 'data:,a']) {
    assert.equal(publicAvatar(url), '')
  }
})

test('registration rechecks policy and recovery requests do not inherit a signed-in bearer', async () => {
  const calls = []
  const policy = { registration: true, captcha: false, maintenance: false }
  const access = createAccountAccess(async (path, data, token, method) => {
    calls.push({ path, data, token, method })
    if (path.includes('sys_param')) return [{ param_key: 'security.password.min_length', param_value: '12' }]
    if (path.includes('pkce')) return { access_token: 'temporary' }
    return { ok: true }
  }, async () => policy)
  assert.ok(passwordPolicyError('test', await access.loadPasswordRules()))
  policy.captcha = true
  await assert.rejects(access.registerPlatformAccount('a@example.invalid', 'fixture'))
  assert.equal(calls.length, 1)
  policy.captcha = false
  await access.registerPlatformAccount(' A@example.invalid ', 'fixture')
  assert.equal(calls[1].data.email, 'a@example.invalid')
  await access.requestPlatformPasswordRecovery('a@example.invalid', 'https://example.invalid/', 'challenge')
  assert.equal(calls[2].data.code_challenge_method, 's256')
  const code = await access.exchangeRecoveryCode('test', 'fixture')
  assert.ok(calls.every(call => call.token === ''))
  await access.resetPlatformPassword('fixture', code)
  assert.equal(calls.at(-1).token, 'temporary')
  assert.equal(calls.at(-1).method, 'PUT')
})

test('REST transforms keep nested arrays, false, zero and existing session expiry', () => {
  const input = { task_rows: [{ owner_id: 0, is_open: false }] }
  assert.deepEqual(keysToSnake(keysToCamel(input)), input)
  assert.equal(buildQuery({ offset: 0, enabled: false, q: 'a b', empty: '' }), '?offset=0&enabled=false&q=a%20b')
  assert.equal(normalizeSession(null), null)
  assert.equal(normalizeSession({ expires_in: 60, expires_at: 333 }).expires_at, 333)
})

test('storage keeps app-specific overwrite rules and scoped requests', async t => {
  const requests = []
  const complete = options => {
    requests.push(options)
    options.success({ statusCode: 200, data: '{}' })
  }
  globalThis.uni = { uploadFile: complete, request: complete }
  t.after(() => { delete globalThis.uni })
  const api = createSupabaseRest('https://example.invalid/', 'public')
  for (const upsert of [true, false]) {
    const result = await api.uploadFileToStorage('files', 'a/b c.jpg', 'local', 'fixture', { upsert })
    assert.equal(result.publicUrl, 'https://example.invalid/storage/v1/object/public/files/a/b%20c.jpg')
    assert.equal(requests.at(-1).url, 'https://example.invalid/storage/v1/object/files/a/b%20c.jpg')
    assert.equal(requests.at(-1).header['x-upsert'], String(upsert))
  }
  for (const path of ['../a', 'a//b', 'a/./b', '']) {
    await assert.rejects(api.uploadFileToStorage('files', path, 'local', 'fixture', { upsert: false }), ApiRequestError)
  }
  assert.equal(api.getStoragePublicUrl('files', 'a/#?%.jpg'), 'https://example.invalid/storage/v1/object/public/files/a/%23%3F%25.jpg')
  await api.removeStorageObjects('files', [], 'fixture')
  assert.equal(requests.length, 2)
  await api.removeStorageObjects('files', ['a/b.jpg'], 'fixture')
  assert.equal(requests.at(-1).method, 'DELETE')
  assert.deepEqual(requests.at(-1).data, { prefixes: ['a/b.jpg'] })
  await assert.rejects(api.request('https://other.invalid/test'), ApiRequestError)
  assert.equal(requests.length, 3)
  assert.equal(new ApiRequestError('SQLSTATE 42', '请稍后重试').message, '请稍后重试')
})
