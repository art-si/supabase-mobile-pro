import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import ts from 'typescript'
import { shallowRef } from 'vue'

const read=file=>coreSource(file)
function load(name,deps={},env={}) {
  const {outputText}=ts.transpileModule(read(name+'.ts'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  })
  const api={}
  Function('exports','require',...Object.keys(env),outputText)(api,id=>deps[id],...Object.values(env))
  return api
}
const {contact,outlines}=load('native-glass-cohesion')
const motion=load('glass-button-motion',{
  './glass-switch-model':load('glass-switch-model'),'./glass-growth':load('glass-growth'),
})
const tolerance=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,[a,b].join(' != '))
const button=(x,y,hx)=>({x,y,hx,hy:24,rest:48,light:0})

test('the actual painted contour solves the reference smooth union, including a diagonal pull',()=>{
  const source=read('vendor/liquid-glass/engine.ts')
  const tuning=source.slice(source.indexOf('export const COHESION ='),source.indexOf('export function cohesionSoftness'))
  for (const setting of ['reach: 1.2','reachMin: 2','reachMax: 6','light: 0.07']) assert.ok(tuning.includes(setting))
  const pair=(gap,dy=0)=>contact(button(0,0,24),button(98+gap,dy,74))
  assert.equal(pair(6),undefined)
  assert.equal(pair(1,30),undefined)
  assert.equal(outlines(pair(3.5)).length,2)
  assert.equal(outlines(pair(3)).length,1)
  tolerance(pair(3.5).k,6*(1-(1/6)**2*(3-2/6)))
  tolerance(pair(2.25).join,.035)
  tolerance(pair(1).join,.07)
  for (const c of [pair(3.5),pair(2.25),pair(.5,9),pair(-1,-4)]) {
    for (const part of outlines(c)) for (const {x,y} of [...part.upper,...part.lower]) {
      const a=Math.hypot(x-c.x,y-c.y)-c.r
      const b=Math.hypot(x-c.x-c.ux*c.length,y-c.y-c.uy*c.length)-c.s
      const h=Math.max(0,Math.min(1,.5+.5*(a-b)/c.k))
      tolerance(a+(b-a)*h-c.k*h*(1-h),0)
    }
  }
})

function setup({density=1,index=0,gap=16}={}) {
  let now=100,scheduled,unmount,reduced=false,painted=false
  const reads=[],paths=[],colors=[]
  const rect=(x,y,width,height)=>({left:x+23,top:y+132,width,height})
  const boxes=[rect(70-gap,32,48,48),rect(118,32,148,48),rect(266+gap,32,48,48)]
  const api=load('native-glass-cohesion',{
    './native-glass-tracks':{beginTrack(){return density}},
  },{
    uni:{getElementById(id) {
      reads.push(id)
      return {getBoundingClientRect:()=>id==='row-joins' ? rect(0,0,384,112) : boxes[Number(id.at(-1))]}
    }},
  })
  const layer=api.pullCohesion('row',()=>density>1)
  layer.attach({
    canvas:{width:384*density,height:112*density},clearRect(){painted=false},
    createLinearGradient(){return {addColorStop(offset,color){colors.push(color)}}},
    beginPath(){paths.push([])},moveTo(x,y){paths.at(-1).push([x/density,y/density])},
    lineTo(x,y){paths.at(-1).push([x/density,y/density])},closePath(){},
    fill(){painted=true},stroke(){},
  })
  const {useNativeGlassPress}=load('native-glass-press',{
    vue:{shallowRef,watch(){},onBeforeUnmount(fn){unmount=fn}},
    './frame-scheduler':{createFrameScheduler(run){return {
      schedule(){scheduled=run},cancel(){scheduled=undefined},
    }}},
    './glass-binding':{bindGlass(){return reduced?0:1}},'./glass-button-motion':motion,
  },{Date:{now:()=>now}})
  const press=useNativeGlassPress(()=>true,()=>true,()=>index===2,undefined,layer.follow[index])
  const box=boxes[index]
  const touch=(dx=0,dy=0)=>({clientX:box.left+box.width/2+dx,clientY:box.top+24+dy,identifier:4})
  return {
    ...press,layer,reads,paths,colors,get painted(){return painted},
    start(){press.startAt(touch(),box)},move(dx,dy){press.movePress({touches:[touch(dx,dy)]})},
    ticks(count=60){ for (let i=0;i<count && scheduled;i++) {
      now+=16
      const fn=scheduled
      scheduled=undefined
      fn()
    }},
    reduce(){reduced=true},unmount(){unmount()},
  }
}

test('press springs drive both neighbouring pairs, with no repeated layout or pixel reads',()=>{
  for (const [index,dx] of [[0,220],[1,-280],[1,280],[2,-220]]) {
    const b=setup({index,density:index===2?3:1})
    b.start()
    b.ticks()
    assert.equal(b.painted,false)
    b.move(dx)
    b.ticks()
    assert.equal(b.painted,true)
    const seam=b.paths.at(-3)
    assert.ok(seam.every(([x,y])=>x>0 && x<384 && y>0 && y<112))
    assert.ok(seam.every(([x])=>(x<192)===(index===0 || index===1 && dx<0)))
    b.endPress()
    b.ticks(240)
    assert.equal(b.painted,false)
    assert.deepEqual(b.reads,['row-joins','row-slot-0','row-slot-1','row-slot-2'])
    assert.equal(b.pressStyle.value,undefined)
    b.unmount()
  }
  const distant=setup({gap:32})
  distant.start()
  distant.move(240)
  distant.ticks()
  assert.equal(distant.paths.length,0)
  distant.unmount()
})

test('cancellation, layout changes, reduced motion and teardown clear the layer without reviving stale frames',()=>{
  const b=setup()
  for (const stop of [b.cancelPress,b.layer.reset,b.unmount]) {
    b.start()
    b.move(220)
    b.ticks()
    assert.equal(b.painted,true)
    stop()
    assert.equal(b.painted,false)
    b.ticks()
    assert.equal(b.painted,false)
  }
  b.layer.dispose()
  b.layer.follow[0]({x:12,y:0,sx:1.15,sy:1,light:1},true)
  assert.equal(b.painted,false)
  const quiet=setup()
  quiet.reduce()
  quiet.start()
  quiet.move(220)
  quiet.ticks()
  assert.equal(quiet.reads.length,0)
  assert.equal(quiet.paths.length,0)
  quiet.unmount()
})
