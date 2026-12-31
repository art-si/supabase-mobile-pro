import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'

const source = coreSource('glass-search-model.ts')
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
test('description matching can be disabled without losing subtitles, aliases or remote matches',()=>{
 const items=[
   {id:'muadh',label:'Muadh ibn Jabal',description:'Teacher of Yemen'},
   {id:'calendar',label:'Calendar',keywords:['hijri']},
 ]
 const group={id:'apps',label:'Apps',items}
 const remote={apps:[{id:'docs',label:'Friday notes',description:'Documents'}]}
 assert.equal(api.searchRows([group],{},'Yemen','')[0].itemId,'muadh')
 assert.deepEqual(api.searchRows([group],{},'Yemen','',false),[])
 assert.equal(api.searchRows([group],{},'muad','',false)[0].description,'Teacher of Yemen')
 assert.equal(api.searchRows([group],{},'hijri','',false)[0].itemId,'calendar')
 assert.equal(api.searchRows([group],remote,'unrelated','',false)[0].itemId,'docs')
 assert.equal(api.searchRows([group],{},'','apps',false).length,2)
})
test('layered search opens on a space and preserves the default item order until cleared',()=>{
 const items=['Calendar','Maps','Notes'].map(label=>({id:label,label}))
 const group={id:'apps',label:'Apps',items}
 assert.deepEqual(api.searchRows([group],{},'',''),[])
 assert.deepEqual(api.searchRows([group],{},' ','',false).map(row=>[row.label,row.score]),
   items.map(({label})=>[label,1]))
 assert.deepEqual(api.searchRows([group],{},'   map  ','',false).map(row=>row.label),['Maps'])
})
test('completion supplies only the remaining letters and preserves original case',()=>{
 assert.equal(searchCompletion('cal','Calendar'),'endar')
 assert.equal(searchCompletion('CAFE','Café Noir'),' Noir')
 assert.equal(searchCompletion('杭','杭州东站'),'州东站')
 assert.equal(searchCompletion('东','杭州东站'),'')
 for(const text of ['', 'Calendar', 'Calendar!'])assert.equal(searchCompletion(text,'Calendar'),'')
 assert.equal(searchCompletion('a'.repeat(32),'a'.repeat(34)),'')
})
test('native search scopes fit at most four buttons and leave typing room',()=>{
 assert.deepEqual([0,231,232,287,288,343,344,900].map(width=>api.searchScopeCount(width,5)),[0,0,2,2,3,3,4,4])
 assert.equal(api.searchScopeCount(500,1),0)
 assert.equal(api.searchScopeCount(500,3),3)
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
