import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { createSupabaseRest, keysToCamel, keysToSnake } from '../../packages/mobile-core/src/api/transport/supabase-rest.ts'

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
