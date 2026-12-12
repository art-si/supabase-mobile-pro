import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

const source=readFileSync(new URL('../../packages/mobile-core/src/mobile-tree.ts',import.meta.url),'utf8')
const {buildMobileTree,filterMobileTree,mobileTreeAncestors}=await import('data:text/javascript;base64,'+
  Buffer.from(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext}}).outputText).toString('base64'))
const nodes=[
  {id:'root',label:'集团'},
  {id:'a',parentId:'root',label:'财务部',keywords:'FIN'},
  {id:'deep',parentId:'a',label:'应付组'},
  {id:'b',parentId:'root',label:'物流部',keywords:'LOG'},
  {id:'other',label:'独立租户'},
]
const ids=rows=>rows.map(row=>row.id)
test('selectable parent stays visible while children follow independent disclosure',()=>{
  const tree=buildMobileTree(nodes)
  assert.deepEqual(ids(filterMobileTree(tree,new Set())),['root','other'])
  assert.deepEqual(ids(filterMobileTree(tree,new Set(['root']))),['root','a','b','other'])
  assert.deepEqual(ids(filterMobileTree(tree,new Set(['root','a']))),['root','a','deep','b','other'])
  assert.deepEqual(mobileTreeAncestors(tree,'deep'),['a','root'])
})
test('search keeps the matching path, does not expose unrelated siblings, and does not mutate expansion',()=>{
  const tree=buildMobileTree(nodes), expanded=new Set(['root'])
  const rows=filterMobileTree(tree,expanded,'应付')
  assert.deepEqual(ids(rows),['root','a','deep'])
  assert.deepEqual(ids(rows.filter(row=>row.match)),['deep'])
  assert.deepEqual(ids(filterMobileTree(tree,expanded,'fin')),['root','a'])
  assert.deepEqual(ids(filterMobileTree(tree,expanded)),['root','a','b','other'])
})
test('malformed cycles and duplicates do not hang or create duplicate targets',()=>{
  const tree=buildMobileTree([...nodes,{id:'a',label:'替代'},{id:'x',parentId:'y',label:'x'},{id:'y',parentId:'x',label:'y'},{id:'z',parentId:'z',label:'z'}])
  assert.equal(tree.rows.length,5)
  assert.equal(tree.byId.get('a').label,'财务部')
})
