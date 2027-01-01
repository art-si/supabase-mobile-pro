import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { decodeJsonUtf8 } from '../../packages/mobile-core/src/api/transport/json-request.ts'
import { requestSupabaseData, createSupabaseRest, keysToCamel, keysToSnake } from '../../packages/mobile-core/src/api/transport/supabase-rest.ts'

test('maps dictionary rows returned by a different JavaScript realm', () => {
  const rows = runInNewContext('[{ type_id: "vehicle", dict_type: { node_type: "dictionary" } }]')
  const mapped = keysToCamel(rows)
  assert.equal(mapped[0].typeId, 'vehicle')
  assert.equal(mapped[0].dictType.nodeType, 'dictionary')
  assert.equal(keysToSnake(mapped)[0].dict_type.node_type, 'dictionary')
  assert.equal(rows[0].type_id, 'vehicle')
})

test('converts bridged and null-prototype JSON without traversing application objects', () => {
  class UTSJSONObject { type_id = 'payment' }
  class Attachment { file_name = 'receipt' }
  const record = Object.assign(Object.create(null), { payment_method: new UTSJSONObject() })
  assert.deepEqual(keysToCamel(record), { paymentMethod: { typeId: 'payment' } })
  for (const item of [new Date(), new Uint8Array([1]), new Attachment()]) {
    assert.equal(keysToCamel(item), item)
    assert.equal(keysToSnake(item), item)
  }
})

test('maps nested RPC rows with unknown native bridge prototypes', async (t) => {
  class NativeRecord {
    constructor(fields) { Object.assign(this, fields) }
  }
  const row = new NativeRecord({
    waybill_no: 'WB-1',
    status: 'accepted',
    vehicle_info: new NativeRecord({ plate_number: 'TEST' }),
    cargo_items: [new NativeRecord({ cargo_name: 'Steel' })],
    remark: null
  })
  const previous = globalThis.uni
  t.after(() => {
    if (previous === undefined) delete globalThis.uni
    else globalThis.uni = previous
  })
  globalThis.uni = {
    request: ({ success }) => success({ statusCode: 200, data: [row] })
  }
  const client = createSupabaseRest('https://example.invalid', 'test')
  assert.deepEqual(await client.rpc('test', 'list_records'), [{
    waybillNo: 'WB-1',
    status: 'accepted',
    vehicleInfo: { plateNumber: 'TEST' },
    cargoItems: [{ cargoName: 'Steel' }],
    remark: null
  }])
  assert.equal(row.waybill_no, 'WB-1')
  assert.equal(keysToCamel(row), row)
})

test('Android RPC bytes keep a null final cursor distinct from a missing field', async t => {
  const before = globalThis.uni
  t.after(() => { if (before === undefined) delete globalThis.uni; else globalThis.uni = before })
  const responses = ['{"records":[{"name":"运单","note":null}],"next_cursor":null}', '{"records":[]}', '{"value":']
  const requests = []
  globalThis.uni = { request(options) {
    requests.push(options)
    options.success({ statusCode: 200, data: new TextEncoder().encode(responses.shift()).buffer })
  } }
  const client = createSupabaseRest('https://example.invalid', 'test')
  const last = await client.rpc('test', 'list_records', { p_kind: 'history' })
  assert.equal(requests[0].responseType, 'arraybuffer')
  assert.equal(requests[0].method, 'POST')
  assert.deepEqual(requests[0].data, { p_kind: 'history' })
  assert.deepEqual(last, { records: [{ name: '运单', note: null }], nextCursor: null })
  assert.deepEqual(await client.rpc('test', 'broken_page'), { records: [] })
  await assert.rejects(client.rpc('test', 'invalid_json'))
  await client.request('/auth/v1/user')
  assert.equal(requests.at(-1).responseType, undefined)
})

test('Android JSON functions retain null cursors, failed responses and empty bodies', async t => {
  const previous = globalThis.uni
  t.after(() => { if (previous === undefined) delete globalThis.uni; else globalThis.uni = previous })
  const send = (statusCode, body, path = '/functions/v1/example') => new Promise((resolve, reject) => {
    globalThis.uni = { request(options) {
      const json = path.startsWith('/functions/v1/')
      assert.equal(options.responseType, json ? 'arraybuffer' : undefined)
      options.success({ statusCode, data: json ? new TextEncoder().encode(body).buffer : body })
    } }
    requestSupabaseData(path, { method:'POST', url:'https://example.invalid' + path, header:{},
      data:{ action:'list', params:{ cursor:null } }, success:resolve, fail:reject })
  })
  assert.deepEqual((await send(200, '{"items":[{"id":"a","note":null}],"nextCursor":null}')).data,
    { items:[{ id:'a', note:null }], nextCursor:null })
  assert.deepEqual((await send(200, '{"items":[]}')).data, { items:[] })
  assert.equal((await send(204, '')).data, null)
  assert.equal((await send(403, 'Forbidden')).statusCode, 403)
  assert.deepEqual((await send(401, '{"code":"expired"}')).data, { code:'expired' })
  await assert.rejects(send(200, '{"items":'))
  assert.equal((await send(200, 'original', '/storage/v1/object')).data, 'original')
})

test('UTF-8 decoding preserves escaped percent signs and characters across chunk boundaries', t => {
  const value = '\ufeff' + 'x'.repeat(4095) + '中文 / 𝄞 %2F 100% 😀'
  const bytes = new TextEncoder().encode(value)
  assert.equal(decodeJsonUtf8(bytes), value.slice(1))
  const previous = globalThis.TextDecoder
  t.after(() => { globalThis.TextDecoder = previous })
  globalThis.TextDecoder = undefined
  assert.equal(decodeJsonUtf8(bytes), value.slice(1))
  assert.throws(() => decodeJsonUtf8(new Uint8Array([0xF0, 0xA0])))
})
