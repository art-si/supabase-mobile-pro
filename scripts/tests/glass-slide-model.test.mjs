import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

function load(name) {
  const source=readFileSync(new URL('../../packages/mobile-core/src/'+name+'.ts',import.meta.url),'utf8')
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const api={}
  Function('exports','require',outputText)(api,load)
  return api
}
const {slideMotion}=load('glass-slide-model')

function controller(h=96, width=256) {
  const model=slideMotion()
  return (n,offset=0,held=false,busy=false,done=false,still=false)=>{
    let frame
    for(let i=0;i<n;i++)frame=model.step(.016,h,width-h,offset,held,busy,done,still)
    return frame
  }
}

test('slide at the reference 74px hold has the expected cap, tail and release',()=>{
  const run=controller()
  const warm=run(20,0,true)
  assert.ok(warm.lift>.98)
  const lead=run(5,74,true)
  assert.ok(lead.at>50 && lead.at<74 && lead.a<lead.b)
  assert.ok(lead.sx>1 && lead.sy<1)
  const held=run(120,74,true)
  assert.equal(held.at,74)
  assert.equal(held.at+4,78)
  assert.equal(held.a+88,162)
  assert.equal(held.fill,1)
  const returning=run(6)
  assert.ok(returning.at>0 && returning.at<74 && returning.a>returning.b)
  const rest=run(160)
  assert.equal(rest.moving,false)
  assert.equal(rest.at,0)
  assert.equal(rest.fill,0)
})
test('a full drag is reversible until the business operation changes state',()=>{
  const run=controller(52,298)
  const end=run(110,290,true)
  assert.deepEqual([end.p,end.c,end.spin,end.mark],[1,0,0,0])
  assert.equal(run(140).at,0)
  const pending=run(155,0,false,true)
  assert.deepEqual([pending.p,pending.c,pending.spin,pending.tint],[1,1,1,0])
  const failed=run(240)
  assert.deepEqual([failed.at,failed.c,failed.spin,failed.tint],[0,0,0,0])
  const saved=run(260,0,false,false,true)
  assert.deepEqual([saved.at,saved.c,saved.spin,saved.mark,saved.tint],[246,1,0,1,1])
  assert.equal(run(240).at,0)
})
test('reduced motion snaps, never starts shimmer springs, and interrupted motion stays bounded',()=>{
  const run=controller()
  run(8,130,true)
  const still=run(1,80,true,false,false,true)
  assert.deepEqual([still.moving,still.at,still.a,still.b,still.lift,still.grow],[false,80,80,80,0,1])
  for(let i=0;i<300;i++){
    const f=run(1,i%3?400:-60,i%5!==0,i%5===0)
    assert.ok(Object.values(f).every(v=>typeof v==='boolean'||Number.isFinite(v)))
    assert.ok(f.sx>0 && f.sy>0 && f.c>=0 && f.c<=1 && f.fill<=1 && f.fill>=0)
  }
})
