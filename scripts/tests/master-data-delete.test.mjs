import assert from 'node:assert/strict'
import test from 'node:test'
import { readDeleteReferences } from '../../packages/mobile-core/src/api/directory/master-data-delete.ts'

const source = '12345678-1234-4234-8234-000000000001'
const related = '12345678-1234-4234-8234-000000000002'
const noLink = () => undefined
const lookup = { rpc:'get_references', body:{ p_ids:[source] } }

test('the current server role determines the reference query for a table', async () => {
  for (const superuser of [false, true]) {
    const seen = []
    const refs = await readDeleteReferences(async (path, body) => {
      seen.push(path.split('?')[0].split('/').at(-1))
      if (seen.length === 1) return superuser
      assert.deepEqual(body, { p_table:'records', p_ids:[source], p_constraint:null })
      return []
    }, 'records', [source], noLink)
    assert.deepEqual(refs, [])
    assert.deepEqual(seen, ['current_is_super', superuser ? 'get_platform_record_delete_dependency_details' : 'get_record_delete_dependency_details'])
  }
})

test('custom reference queries continue after a short page and link only to authorized destinations', async () => {
  const offsets = []
  const refs = await readDeleteReferences(async (path, body) => {
    const url = new URL(path, 'https://example.invalid')
    assert.equal(url.pathname, '/rest/v1/rpc/get_references')
    assert.deepEqual(body, lookup.body)
    offsets.push(Number(url.searchParams.get('offset')))
    if (offsets.length === 1) return [{ resource_id:source, source_table:'linked', record_id:related }]
    if (offsets.length === 2) return [{ resourceId:source, sourceTable:'unlinked', targetId:related, recordNo:'N', recordSummary:'S', recordStatus:'T' }]
    return []
  }, lookup, [source], (table,id) => table === 'linked' ? '/details/' + id : undefined)
  assert.deepEqual(offsets, [0,1,2])
  assert.equal(refs[0].url, '/details/' + related)
  assert.deepEqual(refs[1], {name:'N',summary:'S',status:'T',url:undefined})
})

test('a scoped query can require the tenant role check while keeping its own payload', async () => {
  const calls = []
  const scoped = { ...lookup, checkTenantRole: true }
  const result = await readDeleteReferences(async (path, body) => {
    calls.push(path.split('?')[0])
    if (calls.length === 1) return false
    assert.deepEqual(body, lookup.body)
    return []
  }, scoped, [source], noLink)
  assert.deepEqual(result, [])
  assert.deepEqual(calls, ['/rest/v1/rpc/current_is_super', '/rest/v1/rpc/get_references'])
  await assert.rejects(readDeleteReferences(async () => null, scoped, [source], noLink), /租户权限/)
})

test('duplicates, denied requests, invalid role replies and unexpected references never count as clear', async () => {
  await assert.rejects(readDeleteReferences(async () => [],{ rpc:'../other', body:{} },[source],noLink), /接口无效/)
  await assert.rejects(readDeleteReferences(async () => [],'records',[source,source],noLink), /重新选择/)
  await assert.rejects(readDeleteReferences(async () => {throw Error('denied')},'records',[source],noLink), /denied/)
  await assert.rejects(readDeleteReferences(async () => 'true','records',[source],noLink), /租户权限/)
  await assert.rejects(readDeleteReferences(async () => null,lookup,[source],noLink), /不完整/)
  await assert.rejects(readDeleteReferences(async () => [{resource_id:related}],lookup,[source],noLink), /不匹配/)
})
