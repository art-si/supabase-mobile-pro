import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'

function load(name) {
  const source=coreSource(name+'.ts')
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const api={}
  Function('exports','require',outputText)(api,load)
  return api
}
const {REEL,reelIndex,reelIntro,reelRow,reelTap,reelDrag,reelRelease,stepReel}=load('glass-reel-model')

test('intro staggers the date columns, respects year limits and settles on the original value',()=>{
  assert.equal(reelIntro(0,1,false,0).from,0)
  assert.equal(reelIntro(0,3,false,0).from,1)
  assert.equal(reelIntro(2,3,false,0).from,0)
  for(const [order,count,target,from] of [[0,40,1,7],[1,12,0,-7],[2,31,24,16]]) {
    const intro=reelIntro(target,count,order!==0,order)
    assert.equal(intro.from,from)
    assert.ok(Math.abs(intro.wait-[.12,.19,.26][order])<1e-6)
    const state={x:from,v:0}
    for(let i=0;i<200 && stepReel(state,target,REEL.friction,1/60);i++) {
      if(order===0)assert.ok(state.x>=0 && state.x<count)
    }
    assert.deepEqual(state,{x:target,v:0})
  }
})

test('Vapor date wheels share the H5 surface, column centers and 36px band without shrinking day taps',()=>{
  const read=name=>coreSource('components/Mobile'+name+'.vue')
  assert.match(read('GlassDateReel'),/\.glass-reel \{ background-color:transparent; padding:0; \}/)
  const reel=read('NativeReel'),column=read('NativeReelColumn')
  assert.match(reel,/props.yearFirst && props.columns.length===3/)
  assert.match(reel,/:date-column="dateOnly \? i : undefined"/)
  assert.match(reel,/native-reel__band \{[^}]*height:36px;/)
  const width=Number(reel.match(/dateOnly.value \? '(\d+)px'/)[1])
  const inset=Number(reel.match(/__band--date \{ left:(\d+)px; right:\1px;/)[1])
  const taps=Array.from(column.matchAll(/\.native-drum--(?:year|month|day) \{ flex:(\d+);/g),m=>Number(m[1]))
  assert.equal(taps.reduce((a,b)=>a+b),width)
  assert.ok(taps.every(w=>w>=44))
  assert.deepEqual([taps[0]-inset,taps[1],taps[2]-inset],[56,54,36])
  assert.ok(column.includes('digit--year { left:'+inset+'px; }'))
  assert.ok(column.includes('digit--day { right:'+inset+'px; }'))
})

test('native wheel matches the pinned React geometry and speed parameters',()=>{
  const source=coreSource('vendor/liquid-glass/glass-date-reel.ts')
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
