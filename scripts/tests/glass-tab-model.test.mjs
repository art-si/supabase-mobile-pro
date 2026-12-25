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
const {tabMotion,tabHit,tabHold,tabGrace}=load('glass-tab-model')
const a={x:40,y:24,w:72,h:40}
const b={x:120,y:24,w:80,h:40}
const c={x:198,y:24,w:68,h:40}
const advance=(motion,n)=>{for(let i=0;i<n;i++)motion.step(1/60,false)}

test('first native drag follows the finger while the canvas is missing, late or unusable',()=>{
  const raw=readFileSync(new URL('../../packages/mobile-core/src/native-glass-tabs.ts',import.meta.url),'utf8')
  const {outputText}=ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  for (const mode of ['live','loading','resizing','failed']) {
    const api={}, changes=[]
    let render, mount, sync, now=1, selected=0
    const ref=value=>({value})
    const vue={ref,shallowRef:ref,inject:()=>null,computed:fn=>({get value(){return fn()}}),
      getCurrentInstance:()=>({uid:5}),onMounted:f=>{mount=f},onBeforeUnmount(){},watch:(source,f)=>{if(!Array.isArray(source))sync=f}}
    const imports={vue,'./system-insets':{},'./glass-binding':{bindGlass:()=>1},
      './native-glass-tab-ink':{tabInkLayer:()=>({layout(){}})},
      './frame-scheduler':{createFrameScheduler:f=>{render=f;return {cancel(){},schedule(){}}}},
      './native-glass-tracks':{
        trackLight:()=>({release(){},touch(){},step(){}}),
        openTrackCanvas:(_id,_owner,ready)=>{if(mode!=='loading')ready({canvas:{},clearRect(){}})},
        paintTabs:()=>{if(mode==='failed')throw Error('canvas unavailable');return false}
      }}
    const uni={getElementById:id=>({getBoundingClientRect:()=>({
      left: id.endsWith('-1') ? 100 : 0, top:0, width:id==='glass-tabs-5'?200:100,height:44
    })})}
    Function('exports','require','uni','Date',outputText)(api,id=>imports[id]??load(id),uni,{now:()=>now})
    const tabs=api.useNativeGlassTabs(()=>true,()=>selected,()=>2,()=>false,
      i=>{changes.push(i);selected=i;sync(i)},()=>({label:'Tab',size:14}),mode!=='live')
    const tick=n=>{for(let i=0;i<n;i++){now+=16;render()}}
    const touch=x=>({touches:[{clientX:x,clientY:20,identifier:7}]})
    mount()
    tabs.down(touch(50))
    tick(10)
    assert.ok(parseFloat(tabs.liveStyle.height)>44)
    tabs.move(touch(145))
    tick(22)
    assert.ok(parseFloat(tabs.liveStyle.left)>80)
    assert.deepEqual(changes,[])
    tabs.end({touches:[]})
    tabs.tap(0)
    assert.deepEqual(changes,[1])
    tick(140)
    assert.equal(tabs.liveStyle,undefined)
    tabs.down(touch(150))
    tabs.move({touches:[{clientX:149,clientY:75,identifier:7}]})
    tabs.end({touches:[]})
    tick(140)
    assert.deepEqual(changes,[1])
    assert.equal(tabs.liveStyle,undefined)
  }
})

test('touch hits clamp to the rail and honor unequal widths and orientation',()=>{
  assert.deepEqual(tabHit([a,b,c],-99,false),{index:0,box:a})
  assert.deepEqual(tabHit([a,b,c],900,false),{index:2,box:c})
  assert.deepEqual(tabHit([a,b,c],96,false),{index:1,box:{...b,x:96}})
  const d={...a,y:68}
  assert.deepEqual(tabHit([a,d],50,true),{index:1,box:{...d,y:50}})
})

test('an unselected press waits, grows in place, and withdraws without a slide',()=>{
  assert.equal(tabHold,100)
  assert.equal(tabGrace,80)
  const motion=tabMotion()
  motion.sync(a,false)
  assert.ok(motion.start(true))
  advance(motion,5)
  assert.equal(motion.lens(),undefined)
  motion.move(b)
  advance(motion,5)
  assert.equal(motion.lens().x,b.x)
  assert.ok(motion.lens().growth>0 && motion.lens().growth<1)
  advance(motion,90)
  assert.equal(motion.lens().hy,27)
  motion.release(true)
  advance(motion,6)
  assert.equal(motion.lens().x,b.x)
  assert.ok(motion.lens().leaving)
  advance(motion,120)
  assert.equal(motion.active,false)
  motion.start(false)
  assert.equal(motion.lens().x,a.x)
})

test('drag, settle and reverse without a jump, then release all motion',()=>{
  const motion=tabMotion()
  motion.sync(a,false)
  assert.equal(motion.start(false),false)
  motion.move(c)
  advance(motion,36)
  assert.equal(motion.lens().x,c.x)
  motion.release(false)
  motion.sync(c,true)
  advance(motion,90)
  assert.equal(motion.active,false)
  motion.sync(a,true)
  advance(motion,6)
  const halfway=motion.lens().x
  assert.ok(halfway>a.x && halfway<c.x)
  motion.sync(c,true)
  assert.equal(motion.lens().x,halfway)
  advance(motion,100)
  assert.equal(motion.active,false)
})

test('cancel then immediately press again and disable mid-gesture',()=>{
  const motion=tabMotion()
  motion.sync(a,false)
  motion.start(true)
  motion.move(b)
  advance(motion,9)
  motion.release(true)
  assert.equal(motion.start(false),false)
  assert.equal(motion.lens().x,a.x)
  motion.move(c)
  motion.sync(b,false)
  assert.equal(motion.lens(),undefined)
  assert.equal(motion.step(1/60,false),false)
})

test('an arriving slide lights once, spreads, then gives the row back to its native highlight',()=>{
  for (const vertical of [false,true]){
    const motion=tabMotion()
    motion.sync(a,false)
    motion.sync(vertical ? {...a,y:80} : b,true)
    const phases=[]
    for(let i=0;i<120;i++){
      motion.step(1/60,vertical)
      const view=motion.lens()
      if(view)phases.push(view)
    }
    const landing=phases.findIndex(p=>p.glow>0)
    assert.ok(landing>0 && phases[landing-1].traveling)
    assert.equal(phases[landing].traveling,false)
    assert.ok(phases[landing+2].glow>1.4 && phases[landing+2].glow<=3.55*.45)
    assert.ok(phases[landing+16].glow<phases[landing+2].glow)
    assert.ok(phases[landing+16].spread>phases[landing+2].spread)
    assert.equal(motion.lens(),undefined)
    motion.sync(a,false)
    motion.start(false)
    advance(motion,8)
    assert.equal(motion.lens().glow,0)
  }
})

test('a cancelled long press has no landing flash and an interrupted slide leaves no glow',()=>{
  const motion=tabMotion()
  motion.sync(a,false)
  motion.start(true)
  motion.move(c)
  advance(motion,24)
  motion.release(true)
  for(let i=0;i<30;i++){
    motion.step(1/60,false)
    assert.equal(motion.lens()?.glow ?? 0,0)
  }
  motion.sync(b,true)
  advance(motion,18)
  assert.ok(motion.lens().glow>0)
  motion.stop()
  motion.start(false)
  assert.equal(motion.lens().glow,0)
})

test('adaptive rows use the available container, current text size and dictionary labels',()=>{
  const {fitsTabRow}=load('glass-tab-model')
  const report=[{label:'举报指引'},{label:'我的上报记录'}]
  const water=['全部','自然水域','水库','钓场','其他'].map(label=>({label}))
  assert.equal(fitsTabRow(288,14,report),true)
  assert.equal(fitsTabRow(0,14,report),false)
  assert.equal(fitsTabRow(208,16,report),false)
  assert.equal(fitsTabRow(390,14,water),true)
  assert.equal(fitsTabRow(320,14,water),false)
  assert.equal(fitsTabRow(390,19,water),false)
  assert.equal(fitsTabRow(390,14,[...water,{label:'新增'}]),false)
  assert.equal(fitsTabRow(390,14,[water[0]]),false)
  assert.equal(fitsTabRow(240,14,[{...report[1],icon:'eye'},report[0]]),false)
})
