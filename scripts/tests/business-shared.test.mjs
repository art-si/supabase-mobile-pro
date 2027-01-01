import { createRecoveryGrant, readRecoveryGrant, recoveryRedirect } from '../../packages/mobile-core/src/utils/account/recovery/browser-pkce.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectScope } from 'vue'
import { useCursorList } from '../../packages/mobile-core/src/composables/lists/cursor-list.ts'
import { runtimeFailure } from '../../packages/mobile-core/src/utils/errors/runtime-failure.ts'
import { fetchPasswordPolicy, passwordPolicyError } from '../../packages/mobile-core/src/api/auth/register-validation.ts'
import { createRecordId, isRecordId } from '../../packages/mobile-core/src/utils/data/record-id.ts'
import { isRecord, readField, readFieldText, readRecord, readScalarText, readText, recordOrEmpty } from '../../packages/mobile-core/src/utils/data/api-values.ts'
import { mediaSignature } from '../../packages/mobile-core/src/utils/media/media-signature.ts'
import { useOffsetList } from '../../packages/mobile-core/src/composables/lists/offset-list.ts'
import { consumerMatches } from './consumer-sources.mjs'
import { validCoordinates, distanceMeters } from '../../packages/mobile-core/src/utils/map/location/coordinates.ts'
import { mapLinks } from '../../packages/mobile-core/src/utils/map/links/map-links.ts'
import { readRecordPages } from '../../packages/mobile-core/src/api/transport/record-pages.ts'
import { batchSize, lookupPath, lookupTermLength, requireLookupPermission, LookupAccessDenied } from '../../packages/mobile-core/src/api/directory/lookup-query.ts'
import { createSupabaseRest } from '../../packages/mobile-core/src/api/transport/supabase-rest.ts'

test('record IDs keep all five UUID segments and never coerce other values', () => {
  const id = createRecordId()
  assert.equal(isRecordId(id), true)
  assert.equal(isRecordId(id.toUpperCase()), true)
  for (const invalid of [null, undefined, 0, {}, [id], { toString: () => id },
    ' ' + id, id + '\n', id.replace('-', ''), id.slice(1), 'z' + id.slice(1)]) {
    assert.equal(isRecordId(invalid), false)
  }
})

test('field readers preserve zero and empty overrides and reject non-scalar text', () => {
  assert.equal(isRecord({}), true)
  assert.equal(isRecord(null), false)
  assert.equal(isRecord([]), false)
  const row = { item_count: 8, itemCount: 0, short_name: ' fallback ', shortName: '' }
  assert.equal(readField(row, 'itemCount'), 0)
  assert.equal(readField(row, 'item_count'), 8)
  assert.equal(readField({ itemCount: 0 }, 'item_count'), 0)
  assert.equal(readField({ a_b_c: false, aBC: true }, 'a_b_c'), false)
  assert.equal(readField({ a_b_c: null, aBC: true }, 'a_b_c'), true)
  assert.equal(readField(undefined, 'itemCount'), undefined)
  assert.equal(readFieldText({ shortName: '' }, 'short_name'), '')
  assert.equal(readScalarText('  01  '), '01')
  assert.equal(readScalarText(0), '0')
  assert.equal(readFieldText(row, 'itemCount'), '0')
  assert.equal(readFieldText(row, 'shortName'), '')
  assert.equal(readFieldText({ ...row, shortName: null }, 'shortName'), 'fallback')
  for (const value of [undefined, null, true, [], {}, NaN, Infinity]) {
    assert.equal(readFieldText({ field: value }, 'field'), '')
    assert.equal(readScalarText(value), '')
  }
})

test('only fields returned in a record are eligible for key conversion', () => {
  const row = Object.create({ itemCount: 3, other_value: 'inherited' })
  row.item_count = 0
  assert.equal(readField(row, 'itemCount'), 0)
  assert.equal(readField(row, 'otherValue'), undefined)
  assert.equal(readField({}, 'constructor'), undefined)
  assert.equal(readField({}, 'to_string'), undefined)
  assert.equal(readField({ hasOwnProperty: false, enabled: null }, 'enabled'), null)
  const dictionary = Object.assign(Object.create(null), { itemCount: false })
  assert.equal(readField(dictionary, 'item_count'), false)
})

test('missing records stay distinct from explicit empty objects and optional fallbacks are private', () => {
  const row = { enabled: false }
  assert.equal(readRecord(row), row)
  assert.equal(recordOrEmpty(row), row)
  for (const value of [undefined, null, 'text', [], 0, true]) {
    assert.equal(readRecord(value), undefined)
    assert.deepEqual(recordOrEmpty(value), {})
  }
  assert.notEqual(recordOrEmpty(null), recordOrEmpty(null))
})

test('discarding a failed sign-in revokes only its grant and explicit logout keeps the default scope', async t => {
  const urls = []
  const previous = globalThis.uni
  t.after(() => { if (previous) globalThis.uni = previous; else delete globalThis.uni })
  globalThis.uni = { request({ url, success }) { urls.push(url); success({ statusCode: 204 }) } }
  const client = createSupabaseRest('https://example.invalid', 'public')
  await client.signOut('stale', true)
  await client.signOut('current')
  assert.deepEqual(urls, ['https://example.invalid/auth/v1/logout?scope=local', 'https://example.invalid/auth/v1/logout'])
})

const spec = { table: 'orders', permission: 'orders.view', fields: [{ key: 'number' }], filter: { key: 'type', value: 'A&B' } }

test('hosted and embedded lists use the same projection, offset and literal filters', async () => {
  const url = new URL(lookupPath(spec, ' 单据 1/3 ', batchSize), 'https://example.invalid')
  assert.equal(url.searchParams.get('select'), 'id,status,number')
  assert.equal(url.searchParams.get('limit'), String(batchSize + 1))
  assert.equal(url.searchParams.get('number'), 'ilike.*单据 1/3*')
  assert.equal(url.searchParams.get('type'), 'eq.A&B')
  for (const offset of [-1, 0.5, 1, Infinity, Number.MAX_SAFE_INTEGER]) assert.throws(() => lookupPath(spec, '', offset))
  for (const term of ['a&b', 'a,b', '*', 'a'.repeat(lookupTermLength + 1), null]) assert.throws(() => lookupPath(spec, term, 0))
  await assert.rejects(requireLookupPermission(spec, async () => 'true'), LookupAccessDenied)
  await requireLookupPermission(spec, async (path, body) => path.endsWith('/current_has_permission') && body.p_permission === spec.permission)
})

test('a lower server page cap preserves every row beyond 1,000 and a stalled query fails', async () => {
  const source = Array.from({ length: 1111 }, (_, id) => ({ id }))
  const rows = await readRecordPages(async (offset, limit) => source.slice(offset, offset + Math.min(limit, 97)))
  assert.deepEqual(rows, source)
  await assert.rejects(readRecordPages(async () => [{ id: 'already-seen' }]))
  await assert.rejects(readRecordPages(async () => null))
})

test('coordinates and provider links respect bounds, privacy and the calling brand', () => {
  assert.ok(validCoordinates(180, -90))
  for (const invalid of [NaN, Infinity, -181, '0', null]) assert.equal(validCoordinates(invalid, 0), false)
  assert.equal(distanceMeters([0, 0], [0, 91]), undefined)
  const place = { label: '河岸 & #1', longitude: 114, latitude: 30, navigation: true }
  assert.equal(new URL(mapLinks('amap', place).app).searchParams.has('src'), false)
  const url = new URL(mapLinks('baidu', { ...place, source: 'test', approximate: true }, 'ios').app)
  assert.equal(url.searchParams.get('src'), 'ios.test.mobile')
  assert.equal(url.searchParams.has('destination'), false)
  assert.equal(url.searchParams.has('location'), false)
})

test('shared REST respects per-call timeouts and distinguishes public keys from user bearers', async t => {
  const requests = []
  globalThis.uni = { request(options) { requests.push(options); options.success({ statusCode: 200, data: {} }) } }
  t.after(() => { delete globalThis.uni })
  const rest = createSupabaseRest('https://example.invalid', 'sb_publishable_fixture', 30000)
  await rest.refreshToken('fixture')
  await rest.request('/rest/v1/notes', { token: 'user', timeoutMs: 65000 })
  assert.equal(requests[0].header.apikey, 'sb_publishable_fixture')
  assert.equal(requests[0].header.Authorization, undefined)
  assert.equal(requests[0].timeout, 30000)
  assert.equal(requests[1].header.Authorization, 'Bearer user')
  assert.equal(requests[1].timeout, 65000)
  await assert.rejects(rest.request('https://other.invalid/media'))
  assert.equal(requests.length, 2)
})

test('consumers delegate map provider URLs, coordinate checks and REST conversions to Pro', () => {
  const duplicates = consumerMatches(/webapi\.amap\.com\/maps|uri\.amap\.com\/navigation|function\s+(?:validCoordinates|buildQuery|toCamelKey|toSnakeKey)\s*\(/)
  assert.deepEqual(duplicates, [])
})

test('changing a filter invalidates both old rows and their summary, including late responses', async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const first = Promise.withResolvers()
  let calls = 0
  const list = scope.run(() => useOffsetList(async offset => {
    if (++calls === 1) return first.promise
    return { records: [{ id: String(offset) }], total: 2, overview: 'current' }
  }, undefined, String))
  const pending = list.reload()
  list.reset()
  await list.reload()
  await list.append()
  first.resolve({ records: [{ id: 'old' }], total: 1, overview: 'stale' })
  await pending
  assert.deepEqual(list.records.value.map(row => row.id), ['0', '1'])
  assert.equal(list.overview.value, 'current')
  assert.equal(list.hasMore.value, false)
  list.reset()
  assert.equal(list.overview.value, undefined)
})

test('a fixed-step API advances a full page and stops on empty data even with a stale count', async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const offsets = []
  const list = scope.run(() => useOffsetList(async offset => {
    offsets.push(offset)
    return { records: offset ? [] : [{ id: 'one' }], total: 90 }
  }, 20, String))
  await list.reload()
  await list.append()
  await list.append()
  assert.deepEqual(offsets, [0, 20])
  assert.equal(list.hasMore.value, false)
})

test('cursor refresh invalidates the older page, a transient append can retry and denied data is erased', async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const stale = Promise.withResolvers()
  const offline = new Error('temporary')
  const denied = new Error('access changed')
  const pages = [
    () => stale.promise,
    () => ({ items: [{ id: 1 }], next: 'second' }),
    () => { throw offline },
    () => ({ items: [{ id: 1 }, { id: 2 }], next: 'third' }),
    () => { throw denied },
  ]
  const calls = []
  const list = scope.run(() => useCursorList({
    read(cursor) { calls.push(cursor); return pages.shift()() },
    key: row => String(row.id), canRead: () => true,
    retryable: error => error === offline, explain: error => error.message
  }))
  const oldRead = list.load()
  await list.load(false, true)
  stale.resolve({ items: [{ id: 9 }], next: null })
  await oldRead
  await list.requestMore(true)
  await list.requestMore(true)
  assert.deepEqual(list.items.value, [{ id: 1 }])
  assert.equal(list.moreError.value, offline.message)
  await list.requestMore()
  assert.deepEqual(list.items.value, [{ id: 1 }, { id: 2 }])
  await list.requestMore()
  assert.deepEqual(list.items.value, [])
  assert.equal(list.next.value, null)
  assert.equal(list.error.value, denied.message)
  assert.deepEqual(calls, [null, null, 'second', 'second', 'third'])
})

test('opt-in refresh retains an authorized list offline and clears it after denial', async () => {
  const scope = effectScope()
  const offline = new Error('offline')
  const denied = new Error('denied')
  let failure
  const list = scope.run(() => useCursorList({
    read: async () => {
      if (failure) throw failure
      return { items: [{ id: 'a' }], next: 'cursor' }
    },
    key: row => row.id, canRead: () => true, retryable: cause => cause === offline,
    explain: cause => cause.message, preserveOnRefreshError: true
  }))
  try {
    await list.load()
    failure = offline
    await list.load(false, true)
    assert.deepEqual(list.items.value, [{ id: 'a' }])
    assert.equal(list.next.value, 'cursor')
    assert.equal(list.error.value, 'offline')
    failure = denied
    await list.load(false, true)
    assert.deepEqual(list.items.value, [])
    assert.equal(list.next.value, null)
  } finally { scope.stop() }
})

test('native errors prefer structured reasons even when the accompanying text changes', () => {
  assert.equal(runtimeFailure({ errCode: 1101001, errMsg: 'unrelated' }), 'cancel')
  assert.equal(runtimeFailure({ errCode: 1505600, errMsg: 'permission denied' }), 'timeout')
  assert.equal(runtimeFailure({ errCode: 1505004, errMsg: 'cancel' }), 'permission')
  assert.equal(runtimeFailure({ errMsg: 'chooseImage:fail cancel' }), 'cancel')
  assert.equal(runtimeFailure({ errMsg: 'request:fail timeout' }), 'timeout')
  assert.equal(runtimeFailure({}), 'unknown')
})

test('invalid page sizes and malformed append results cannot corrupt the previous page', async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  for (const size of [0, -1, Infinity, 1.5]) {
    assert.throws(() => scope.run(() => useOffsetList(assert.fail, size, String)), RangeError)
  }
  const pages = [
    { records: [{ id: 'first' }], total: 2 },
    { records: [{ id: 'late' }], total: NaN },
    { records: [{ id: '' }], total: 2 },
    { records: [{ id: 'last' }], total: 2 }
  ]
  const list = scope.run(() => useOffsetList(async () => pages.shift(), undefined, String))
  await list.reload()
  for (let i = 0; i < 2; i++) {
    await list.append()
    await list.append(true)
    assert.deepEqual(list.records.value, [{ id: 'first' }])
    assert.equal(list.total.value, 2)
    assert.ok(list.moreError.value)
    assert.equal(list.moreBusy.value, false)
  }
  await list.append()
  assert.equal(list.hasMore.value, false)
  assert.deepEqual(list.records.value.map(row => row.id), ['first', 'last'])
})

test('a repeated cursor from JSON stops loading, overlapping pages retain the latest row', async t => {
  const scope = effectScope()
  t.after(() => scope.stop())
  const pages = [
    { items: [{ id: 'a', status: 0 }], next: { id: 'a' } },
    { items: [{ id: 'a', status: 1 }, { id: 'b' }], next: { id: 'b' } },
    { items: [{ id: 'b' }], next: { id: 'b' } }
  ]
  const list = scope.run(() => useCursorList({
    read: async () => pages.shift(), key: row => row.id, canRead: () => true, retryable: () => false, explain: String
  }))
  await list.load()
  await list.requestMore()
  assert.deepEqual(list.items.value, [{ id: 'a', status: 1 }, { id: 'b' }])
  await list.requestMore(true)
  assert.equal(list.next.value, null)
  assert.equal(list.loading.value, false)
  assert.ok(list.error.value)
})

test('password settings come from the current environment and malformed values do not replace defaults', async () => {
  const policy = await fetchPasswordPolicy(async () => [
    { param_key: 'security.password.min_length', param_value: '11' },
    { param_key: 'security.password.require_complex', param_value: 'TRUE' },
    { param_key: 'security.password.min_length', param_value: '1e7' }
  ])
  assert.deepEqual(policy, { minLength: 11, complex: true })
  assert.ok(passwordPolicyError('a'.repeat(11), policy))
  assert.equal(passwordPolicyError('Ab1!'.repeat(3), policy), '')
  const fallback = await fetchPasswordPolicy(async () => null)
  assert.notEqual(policy, fallback)
})

test('optional API fields and media markers reject invalid, short or non-object inputs', () => {
  assert.equal(readRecord(null), undefined)
  assert.equal(readRecord([]), undefined)
  assert.equal(readText(' hello ', 3), 'hel')
  assert.equal(readText(123, 3), '')
  const matches = mediaSignature(new Uint8Array([0, 71, 73, 70]))
  assert.equal(matches(1, 'GIF'), true)
  assert.equal(matches(1, 'GIF89a'), false)
  assert.equal(matches(-1, 'GIF'), false)
})

test('recovery callbacks are scoped to the configured secure origin, path and lifetime', async t => {
  const location = new URL('https://mobile.example.test/app/')
  const storage = new Map()
  const mock = {
    window: { isSecureContext: true, location },
    localStorage: { getItem: key => storage.get(key), removeItem: key => storage.delete(key) }
  }
  for (const [name, value] of Object.entries(mock)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name])
  }
  assert.equal(recoveryRedirect(location.href, false)?.href, location.href)
  for (const href of ['https://other.example.test/app/', location.origin, location.href + '?x', location.href + '#route']) {
    assert.equal(recoveryRedirect(href, false), null)
  }
  mock.window.isSecureContext = false
  assert.equal(recoveryRedirect(location.href, false), null)
  const { verifier, state } = await createRecoveryGrant(crypto)
  const save = createdAt => storage.set('key', JSON.stringify({ verifier, state, createdAt, path: location.pathname }))
  save(Date.now())
  assert.equal(readRecoveryGrant('key', '/other/'), null)
  assert.deepEqual(readRecoveryGrant('key', location.pathname), { verifier, state })
  for (const time of [Date.now() - 3600001, Date.now() + 60000, String(Date.now())]) {
    save(time)
    assert.equal(readRecoveryGrant('key'), null)
    assert.equal(storage.has('key'), false)
  }
})
