import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const source = readFileSync(new URL('../../packages/mobile-core/src/glass-search-model.ts',import.meta.url),'utf8')
const js = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
const api={}
new Function('exports',js.outputText)(api)
const {searchScore,searchCompletion}=api

test('ranks prefix, word start, substring, keyword and description matches',()=>{
 const scores=[
   {label:'Notebook'}, {label:'My notes'}, {label:'Footnotes'},
   {label:'Reminder',keywords:['Note']}, {label:'Files',description:'note folder'}, {label:'Home'},
 ].map(item=>searchScore(item,' nOtE '))
 assert.deepEqual(scores,[5,4,3,2,1,0])
 assert.equal(searchScore({label:'Calendar'},'  '),0)
})
test('completion supplies only the remaining letters and preserves original case',()=>{
 assert.equal(searchCompletion('cal','Calendar'),'endar')
 assert.equal(searchCompletion('CAFE','Café Noir'),' Noir')
 assert.equal(searchCompletion('杭','杭州东站'),'州东站')
 assert.equal(searchCompletion('东','杭州东站'),'')
 for(const text of ['', 'Calendar', 'Calendar!'])assert.equal(searchCompletion(text,'Calendar'),'')
 assert.equal(searchCompletion('a'.repeat(32),'a'.repeat(34)),'')
})

test('empty active scope lists all items, local matches win and server-ranked results survive',()=>{
 const local={id:'1',label:'杭州'}
 const group={id:'city',items:[local,{id:'2',label:'南京'}]}
 const remote=[{id:'1',label:'杭州城区'},{id:'3',label:'西湖'}]
 assert.deepEqual(api.layerMatches(group,undefined,'').map(r=>r.label),['杭州','南京'])
 assert.deepEqual(api.layerMatches(group,remote,'杭').map(r=>r.label),['杭州','西湖'])
 const hits=api.searchRows([group,{id:'station',items:[{id:'1',label:'杭州东站'}]}],{},'杭','')
 assert.equal(hits.length,2)
 assert.notEqual(hits[0].id,hits[1].id)
 assert.equal(hits[1].itemId,'1')
 assert.deepEqual(api.searchRows([group],{},'杭','station'),[])
})

test('cancelled requests cannot publish rows or decrement the next search pending count',async()=>{
 const states=[],rows=[]
 let resolve,signal
 const files={id:'files',search:(_,s)=>{signal=s;return new Promise(done=>{resolve=done})}}
 const others={id:'people',search:()=>{throw Error('offline')}}
 const publish=(key,items)=>rows.push([key,items])
 const busy=n=>states.push(n)
 const stop=api.requestLayers([others,files],'old','files',publish,busy)
 await Promise.resolve()
 stop()
 assert.ok(signal.aborted)
 api.requestLayers([others,{id:'files',search:async()=>['new']}],'new','',publish,busy)
 resolve(['stale'])
 await new Promise(done=>setImmediate(done))
 assert.deepEqual(rows,[['files',['new']]])
 assert.deepEqual(states,[1,2,1,0])
})

test('clearing a list suppresses old suggestions during rapid retype until new data',()=>{
 const {advanceClearedSearchList: advance}=api
 const old=[{id:'A',label:'旧结果'}]
 const late=[{id:'A2',label:'迟到结果'}]
 const next=[{id:'B',label:'新结果'}]
 assert.equal(advance(undefined,old,false),undefined,'initial empty-query consumers are unaffected')
 const cleared={previous:old}
 assert.equal(advance(cleared,old,true),cleared,'typing cannot reopen the old array')
 const afterLate=advance(cleared,late,false)
 assert.equal(afterLate.previous,late,'a late list delivered without input is hidden')
 assert.equal(advance(afterLate,late,true),afterLate)
 assert.equal(advance(afterLate,next,true),undefined,'new query may open fresh results')
})

test('empty active scope can be selected again after clear without showing arriving old rows',()=>{
 const {advanceClearedSearchList: advance}=api
 const old=api.searchRows([{id:'water',items:[{id:'old',label:'旧范围'}]}],{},'','water')
 const fresh=api.searchRows([{id:'places',items:[{id:'new',label:'新范围'}]}],{},'','places')
 const late=[{id:'late',label:'旧范围迟到'}]
 assert.equal(advance(undefined,old,true),undefined)
 const cleared=advance({previous:old},late,false)
 assert.equal(advance(cleared,late,true),cleared)
 assert.equal(advance(cleared,fresh,true),undefined)
 assert.equal(fresh[0].label,'新范围')
})
