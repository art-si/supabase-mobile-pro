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
const {REEL,reelIndex,reelRow,reelTap,reelDrag,reelRelease,stepReel}=load('glass-reel-model')

test('native wheel matches the pinned React geometry and speed parameters',()=>{
  const source=readFileSync(new URL('../../packages/mobile-core/src/vendor/liquid-glass/glass-date-reel.ts',import.meta.url),'utf8')
  const literal=source.match(/export const DATE_REEL = (\{[\s\S]*?\n\})/)[1]
  const upstream=Function('return ('+literal+')')()
  for (const [key,value] of Object.entries(REEL)) assert.deepEqual(value,upstream[key])
  for(let i=0;i<9;i++){
    const r=reelRow(0,i,60,true)
    assert.ok(Math.abs(reelTap(r.y)-(i-4))<1e-8)
    assert.ok(r.sy<=r.sx && r.sx<=1 && r.opacity>0)
  }
  assert.equal(reelRow(0,3,24,true).index,23)
  assert.equal(reelRow(0,3,24,false).opacity,0)
  assert.equal(reelIndex(60,60,true),0)
  assert.equal(reelIndex(-1,60,true),59)
})

test('a full row follows 42 pixels, years resist overscroll and flicks land cleanly',()=>{
  assert.equal(reelDrag(14,-42,24,true),15)
  assert.equal(reelDrag(0,42,24,true),-1)
  assert.ok(reelDrag(0,420,120,false)>-3)
  for(const cyclic of [false,true]) for(const v of [0,.2,12,-12,38,-38]) {
    const state={x:1.24,v}
    const {target,rate}=reelRelease(state.x,v,24,cyclic)
    assert.ok(Number.isInteger(target))
    if (!cyclic) assert.ok(target>=0 && target<24)
    if (v===12) assert.ok(rate>1 && rate<8)
    for(let i=0;i<480 && stepReel(state,target,rate,1/60);i++){}
    assert.equal(state.x,target)
    assert.equal(state.v,0)
  }
})
