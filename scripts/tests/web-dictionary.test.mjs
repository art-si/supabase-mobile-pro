import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseWebDictionary, readWebDictionary, readWebDictionaryTable } from '../../packages/mobile-core/src/api/directory/web-dictionary.ts'

const url = path => new URL(path, 'https://dictionary.test')

test('uses Web type and entry status, deterministic ordering and actual offsets under a smaller server cap', async () => {
  const data = Array.from({length:1002}, (_, i) => ({value:i, label:'配置项'+i}))
  data[1001].label = '长标签'.repeat(70)
  const seen = []
  const actual = await readWebDictionary(async path => {
    const request = url(path)
    const q = request.searchParams
    assert.equal(request.pathname, '/rest/v1/sys_dictionary')
    assert.equal(q.get('dict_type_table.code'), 'eq.sysUserIdentityType')
    assert.equal(q.get('dict_type_table.status'), 'eq.1')
    assert.equal(q.get('status'), 'eq.1')
    assert.equal(q.get('order'), 'sort.asc,id.asc')
    assert.equal(q.get('limit'), '500')
    const offset = Number(q.get('offset'))
    seen.push(offset)
    return data.slice(offset, offset+280)
  }, 'sysUserIdentityType')
  assert.deepEqual(seen,[0,280,560,840,1002])
  assert.equal(actual.length,1002)
  assert.deepEqual(actual.at(-1),{id:'1001',name:data.at(-1).label})
})

test('treats malformed, repeating and failed pages as read failures, never a partial list', async () => {
  const first = [{value:'1',label:'启用'}]
  for (const next of [first, [null], [{value:'2'}], {value:'2',label:'错误格式'}]) {
    await assert.rejects(readWebDictionary(async path => Number(url(path).searchParams.get('offset')) ? next : first,'status'))
  }
  await assert.rejects(readWebDictionary(async path => {
    if (Number(url(path).searchParams.get('offset'))) throw new Error('503')
    return first
  }, 'status'), /503/)
})

test('keeps historical lookups outside enabled choices and safely encodes literal values', async () => {
  const old='历史 英文&/%'
  const items=await readWebDictionary(async path => {
    const q=url(path).searchParams
    assert.equal(q.get('dict_type_table.code'),'eq.status')
    assert.equal(q.get('limit'),'1')
    assert.equal(q.get('value'),'eq.'+old)
    assert.equal(q.has('status'),false)
    assert.equal(q.has('offset'),false)
    return [{value:old,label:'旧值'}]
  }, 'status', {historicalValue:old})
  assert.deepEqual(items,[{id:old,name:'旧值'}])
  assert.deepEqual(parseWebDictionary([{value:false,label:'否',tag_type:'warning',color:'#000'}]),
    [{id:'false',name:'否',tagType:'warning',color:'#000'}])
})

test('reads the authorized catalog tables using the original requested projections', async () => {
  const type = {id:'type-1',code:'status',name:'状态'}
  const item = {id:'entry-1',type_id:'type-1',value:'1',label:'启用'}
  for(const [table, select, row] of [['sys_dict_type','id,code,name',type],['sys_dictionary','id,type_id,value,label',item]]) {
    const result=await readWebDictionaryTable(async path=>{
      const u=url(path), q=u.searchParams
      assert.equal(u.pathname,'/rest/v1/'+table)
      assert.equal(q.get('select'),select)
      assert.equal(q.get('status'),'eq.1')
      assert.equal(q.get('order'),'sort.asc,id.asc')
      assert.equal(q.get('node_type'),table==='sys_dict_type'?'eq.dictionary':null)
      return Number(q.get('offset')) ? [] : [row]
    },table,select)
    assert.deepEqual(result,[row])
  }
})