import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, existsSync } from 'node:fs'
import ts from 'typescript'

function source(file) {
  return readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
}

function load(file) {
  const exports = {}
  const compiled = ts.transpileModule(source('packages/mobile-core/src/' + file + '.ts'), {
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.CommonJS }
  })
  Function('exports', 'require', compiled.outputText)(exports, id => load(id.slice(2)))
  return exports
}

const { readLookup, featureLookup, executeLookupAction, LookupAccessDenied } = load('lookup-query')
const host = 'modules/supabase-mobile-workspace/src/workspace-directory-queries.json'
const installed = existsSync(new URL('../../' + host, import.meta.url))
const specs = installed ? JSON.parse(source(host)).filter(item => item.features) : []
const id = '55555555-9999-4333-8666-123456789012'
const permission = '/rest/v1/rpc/current_has_permission'

test('workbench modules use their own authorized queries and stay in sync', {skip:!installed}, async () => {
  for (const spec of specs) {
    const path = 'modules/supabase-mobile-' + spec.code + '/src/module.json'
    if (existsSync(new URL('../../' + path, import.meta.url))) assert.deepEqual(spec, JSON.parse(source(path)))
    assert.equal(featureLookup(spec, '../unexpected'), undefined)
    for (const feature of spec.features) {
      assert.ok(feature.lookup)
      const query = featureLookup(spec, feature.name)
      assert.ok(query && query.permission && query.fields.length >= 2)
      assert.ok(!!query.listRpc !== !!query.table)
      for (const call of [false, true]) {
        const received = []
        const read = readLookup(query, '', 0, async (url, data) => {
          received.push([url, data])
          if (url === permission) return call
          return [{id, status:'draft', password:'not a display field'}]
        })
        if (!call) {
          await assert.rejects(read, LookupAccessDenied)
          assert.ok(received.every(([url]) => url === permission))
          continue
        }
        const page = await read
        assert.equal(page.rows[0].id, 1)
        assert.equal('password' in page.rows[0], false)
        assert.equal('allowed' in page, false)
        const [url] = received.at(-1)
        if (query.listRpc) assert.equal(url, '/rest/v1/rpc/' + query.listRpc)
        else assert.ok(url.startsWith('/rest/v1/' + query.table + '?select='))
      }
    }
  }
})

test('mutations require current view and action grants and a valid source status', {skip:!installed}, async () => {
  for (const spec of specs) for (const feature of spec.features) {
    const query = featureLookup(spec, feature.name)
    for (const action of query.actions || []) {
      const row = {id, status:action.statuses[0]}
      const writes = []
      const run = async (url, body, method) => {
        if (url === permission) return true
        writes.push({url,body,method})
        return action.rpc ? null : [{id,status:action.nextStatus}]
      }
      const denied = async (url, body) => {
        assert.equal(url,permission)
        return body.p_permission !== action.permission
      }
      await assert.rejects(executeLookupAction(query,row,action.label,denied,'说明'), LookupAccessDenied)
      await assert.rejects(executeLookupAction(query,{...row,status:'stale'},action.label,run,'说明'))
      if (action.input) await assert.rejects(executeLookupAction(query,row,action.label,run,' '))
      assert.equal(writes.length,0)
      await executeLookupAction(query,row,action.label,run,'说明')
      assert.equal(writes.length,1)
      const [{url,body,method}] = writes
      if (action.rpc) {
        assert.equal(url,'/rest/v1/rpc/'+action.rpc)
        assert.equal(body[action.idParam],id)
        if (action.input) assert.deepEqual(body.p_payload,{[action.input.key]:'说明'})
      } else {
        assert.equal(method,'PATCH')
        const params = new URL(url, 'https://example.invalid').searchParams
        assert.equal(params.get('id'),'eq.'+id)
        assert.equal(params.get('status'),'eq.'+row.status)
        if (query.filter) assert.equal(params.get(query.filter.key),'eq.'+query.filter.value)
        assert.deepEqual(body,{status:action.nextStatus})
      }
    }
  }
})

test('paging preserves the filters and record boundaries of each list API', {skip:!installed}, async () => {
  for (const [code,name,expected] of [
    ['fms','收款单',{p_kind:'receipt',p_query:{current:2,size:20,keyword:'A-22'}}],
    ['wms','库存台账',{p_kind:'ledger',p_offset:20,p_limit:21,p_material_code:'A-22'}],
    ['hr','招聘需求',{p_kind:'requisition',p_status:null,p_tenant_id:null,p_from:20,p_to:40,p_keyword:'A-22'}],
  ]) {
    const query = featureLookup(specs.find(s=>s.code===code), name)
    const page = await readLookup(query, ' A-22 ', 20, async (url, args) => {
      if (url === permission) return true
      assert.deepEqual(args, expected)
      return {records:Array.from({length:code==='fms'?20:21},()=>({id})),total:41}
    })
    assert.equal(page.rows.length,20)
    assert.equal(page.rows[0].id,21)
    assert.equal(page.more,true)
  }
})

test('nested stock details and no-op writes do not leak extra fields or show success', {skip:!installed}, async () => {
  const receipt = featureLookup(specs.find(s=>s.code==='wms'),'采购入库')
  const { rows } = await readLookup(receipt, '', 0, async url => url===permission ? true : [{
    id, lines:[{material:{materialName:'精密轴承'}, quantity:0, internalNote:'not for display'}]
  }])
  assert.match(rows[0].lines,/物料 精密轴承/)
  assert.match(rows[0].lines,/数量 0/)
  assert.doesNotMatch(rows[0].lines,/not for display/)
  for (const [query, reply] of [[receipt,{success:false}], [specs.find(s=>s.code==='scm'), []]]) {
    const action = query.actions[0]
    await assert.rejects(executeLookupAction(query, {id,status:action.statuses[0]}, action.label,
      async url=>url===permission ? true : reply), /操作未生效/)
  }
})
