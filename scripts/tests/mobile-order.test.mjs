import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

function moduleURL(name,tree='') {
  const source=readFileSync(new URL('../../packages/mobile-core/src/'+name+'.ts',import.meta.url),'utf8')
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext}}).outputText
  return 'data:text/javascript;base64,'+Buffer.from(js.replace('./mobile-tree',tree)).toString('base64')
}
const {indexOrder,orderUpdates,moveOrder,dragDestination}=await import(moduleURL('mobile-order',moduleURL('mobile-tree')))
const source=[
  {id:'a',label:'系统',container:true},
  {id:'a1',label:'菜单',parentId:'a',container:true},
  {id:'btn',label:'权限',parentId:'a1'},
  {id:'a2',label:'组织',parentId:'a'},
  {id:'b',label:'数据',container:true},
  {id:'b1',label:'字典',parentId:'b'},
]
const ids=rows=>rows.map(n=>n.id)
test('a branch carries every child in either direction without changing source or the route',()=>{
  const moved=moveOrder(source,['a1'],'a2','after')
  assert.deepEqual(ids(moved),['a','a2','a1','btn','b','b1'])
  assert.deepEqual(ids(moveOrder(moved,['a1'],'a2','before')),ids(source))
  assert.deepEqual(orderUpdates(moveOrder(source,['a1'],'b','inside')).slice(-2),[
    {id:'a1',parentId:'b',sort:2},{id:'btn',parentId:'a1',sort:1}
  ])
  assert.deepEqual(ids(moveOrder(source,['a1'],'a','before')),['a1','btn','a','a2','b','b1'])
  assert.equal(source[1].parentId,'a')
})
test('malformed or cyclic proposals fail closed',()=>{
  for(const data of [[source[2]],[source[0],source[0]],[{...source[0],parentId:'a'}],
    [{...source[0],parentId:'b'},{...source[4],parentId:'a'}]])assert.throws(()=>indexOrder(data))
  for(const action of [[['a'],'btn','after'],[['a1'],'a1','before'],[['a1'],'b1','inside'],
    [['a','b'],'a1','before'],[['unknown'],'b','after']])assert.throws(()=>moveOrder(source,...action))
})
test('multi-select moves types in tree order and enforces scope and required directories',()=>{
  const scoped=source.map(row=>({...row,batchable:!row.container,requiresParent:!row.container,group:'system'}))
  const updated=moveOrder(scoped,['a2','btn'],'b','inside')
  assert.deepEqual(ids(updated),['a','a1','b','b1','btn','a2'])
  assert.throws(()=>moveOrder(scoped,['a2'],'a','after'))
  scoped[4].group='another'
  assert.throws(()=>moveOrder(scoped,['a2'],'b','inside'))
})
test('grip movement distinguishes taps, insert edges and the center drop zone',()=>{
  assert.equal(dragDestination(0,5,60,source),undefined)
  assert.deepEqual(dragDestination(0,60,60,source),{target:'a1',position:'inside'})
  assert.deepEqual(dragDestination(0,40,60,source),{target:'a1',position:'before'})
  assert.deepEqual(dragDestination(0,80,60,source),{target:'a1',position:'after'})
  assert.deepEqual(dragDestination(3,-60,60,source),{target:'btn',position:'before'})
  assert.equal(dragDestination(0,500,60,source),undefined)
})
