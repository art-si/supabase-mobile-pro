import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

// Exercise the viewer's actual touch logic, without launching a browser or
// reimplementing its thresholds. Actual H5 swipes are replayed separately.
const s=coreSource('components/MobileImageViewer.vue')
test('viewer keeps overflow from the glass controls out of dialog sizing and still pans the zoomed image', () => {
  assert.match(s, /\.mobile-image-viewer\s*\{[^}]*overflow: clip;/)
  assert.match(s, /\.mobile-image-viewer\[open\]\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\)/)
  assert.match(s, /\.mobile-image-viewer__stage--zoomed\s*\{[^}]*overflow: auto;/)
})

const handlers=s.slice(s.indexOf('function start(event: TouchEvent)'),s.indexOf('</script>'))
const js=ts.transpileModule(handlers,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
function fixture(zoom=false){
  const turns=[]
  const x=vm.createContext({touch:undefined,zoomed:{value:zoom},step:n=>turns.push(n)})
  vm.runInContext(js,x)
  const ev=(points,changed=[])=>({touches:points.map(([clientX,clientY])=>({clientX,clientY})),changedTouches:changed.map(([clientX,clientY])=>({clientX,clientY})),cancelable:true,count:0,preventDefault(){this.count++}})
  return {start:(...p)=>x.start(ev(p)),move:(...p)=>{const e=ev(p);x.move(e);return e.count},end:(...p)=>{const e=ev([],p);x.end(e);return e.count},turns}
}
test('a deliberate horizontal swipe is claimed once, in either direction',()=>{
  for(const sign of [-1,1]){
    const f=fixture();f.start([100,100]);assert.equal(f.move([100+sign*30,103]),1);assert.equal(f.end([100+sign*89,101]),1)
    assert.deepEqual(f.turns,[-sign]);assert.equal(f.end([150,100]),0)
  }
})
test('ordinary taps, vertical scroll, diagonal pan and pinch stay with the browser',()=>{
  for(const [move,end] of [[[105,101],[106,101]],[[102,147],[103,171]],[[121,122],[161,169]]]){
    const f=fixture();f.start([100,100]);assert.equal(f.move(move),0);assert.equal(f.end(end),0);assert.deepEqual(f.turns,[])
  }
  const f=fixture();f.start([100,100]);assert.equal(f.move([122,100],[15,200]),0);assert.equal(f.end([190,100]),0);assert.deepEqual(f.turns,[])
})
test('zoomed images may pan freely and the stage never turns pages',()=>{
  const f=fixture(true);f.start([100,100]);assert.equal(f.move([180,102]),0);assert.equal(f.end([210,102]),0);assert.deepEqual(f.turns,[])
  assert.match(s,/@touchcancel="touch = undefined"/)
})

