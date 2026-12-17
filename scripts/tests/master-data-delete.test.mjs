import assert from 'node:assert/strict'
import test from 'node:test'
import { readDeleteReferences } from '../../packages/mobile-core/src/master-data-delete.ts'

const source = '12345678-1234-4234-8234-000000000001'
const related = '12345678-1234-4234-8234-000000000002'
const noLink = () => undefined

test('the current server role determines the reference query for a platform row', async () => {
  for (const superuser of [false, true]) {
    const seen = []
    const refs = await readDeleteReferences(async (path, body) => {
      seen.push(path.split('?')[0].split('/').at(-1))
      if (seen.length === 1) return superuser
      assert.deepEqual(body, { p_table:'sys_param', p_ids:[source], p_constraint:null })
      return []
    }, 'sys_param', [source], noLink)
    assert.deepEqual(refs, [])
    assert.deepEqual(seen, ['current_is_super', superuser ? 'get_platform_record_delete_dependency_details' : 'get_record_delete_dependency_details'])
  }
})

test('attachment checks continue after a short page and link only to authorized destinations', async () => {
  const offsets = []
  const refs = await readDeleteReferences(async (path, body) => {
    const url = new URL(path, 'https://fixture.invalid')
    assert.equal(url.pathname, '/rest/v1/rpc/get_attachment_delete_dependency_details')
    assert.deepEqual(body, { p_resource_ids:[source] })
    offsets.push(Number(url.searchParams.get('offset')))
    if (offsets.length === 1) return [{ resource_id:source, source_table:'sys_user', record_id:related, record_no:'U-001', record_status:'正常' }]
    if (offsets.length === 2) return [{ resourceId:source, sourceTable:'orders', targetId:related, recordNo:'YD-888', recordSummary:'交接凭证', recordStatus:'运输中' }]
    return []
  }, 'attachment', [source], (table,id) => table === 'sys_user' ? '/user/' + id : undefined)
  assert.deepEqual(offsets, [0,1,2])
  assert.equal(refs[0].url, '/user/' + related)
  assert.deepEqual(refs[1], {name:'YD-888',summary:'交接凭证',status:'运输中',url:undefined})
})

test('dictionary checks retain the exact resource and the complete batch', async () => {
  for (const resource of ['dictionary','dict_type']) {
    await readDeleteReferences(async (path,body) => {
      assert.equal(path.split('?')[0], '/rest/v1/rpc/get_governed_delete_dependency_details')
      assert.deepEqual(body, {p_resource_type:resource,p_resource_ids:[source,related]})
      return []
    },resource,[source,related],noLink)
  }
})

test('duplicates, denied requests, invalid role replies and unexpected references never count as clear', async () => {
  await assert.rejects(readDeleteReferences(async () => [],'dictionary',[source,source],noLink), /重新选择/)
  await assert.rejects(readDeleteReferences(async () => {throw Error('denied')},'notes',[source],noLink), /denied/)
  await assert.rejects(readDeleteReferences(async () => 'true','notes',[source],noLink), /租户权限/)
  await assert.rejects(readDeleteReferences(async () => null,'attachment',[source],noLink), /不完整/)
  await assert.rejects(readDeleteReferences(async () => [{resource_id:related}],'attachment',[source],noLink), /不匹配/)
})
