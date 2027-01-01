import { coreSource } from '../mobile-core-source.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { glassScript } from './glass-platform.mjs'

function load(name) {
  const source=coreSource(name+'.ts')
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const api={}
  Function('exports','require',outputText)(api,load)
  return api
}
const {badgeInk,badgeMotion}=load('glass-badge-model')

test('compact Vapor glass badges match the H5 shadow and keep the rim out of layout',()=>{
  const source=coreSource('components/MobileGlassBadge.vue')
  const script=source.split('<script setup lang="ts">')[1].split('</script>')[0]
  assert.match(source,/var\(--lens-rim\),0 3px 8px var\(--glass-shade,#14142a12\)/)
  assert.match(source,/\.glass-badge__rim\s*\{[^}]*position:absolute;[^}]*pointer-events:none;/)
  assert.doesNotMatch(glassScript(script,'H5'),/const compactGlass/)
  for(const target of ['APP_ANDROID','APP_HARMONY']){
    const native=glassScript(script,target)
    const body=native.slice(native.indexOf('const compactGlass ='),native.indexOf('const widthPx ='))
    const read=Function('props','glass','flowing','palette','computed',body+'\nreturn compactGlass')
    const style=(props,enabled=true,flow=false,colors={})=>
      read(props,{value:enabled},{value:flow},{value:colors},f=>f())
    const compact={compact:true}
    const light=style(compact)
    assert.equal(light.shadow,'0 3px 8px rgba(20,20,42,.071)')
    const dark=style({...compact,warm:true},true,false,{'--mobile-glass-track':'#34353b','--glass-shade':'rgba(0,0,0,.36)'})
    assert.equal(dark.shadow,'0 3px 8px rgba(0,0,0,.36)')
    assert.notDeepEqual(dark.rim,light.rim)
    assert.equal(style({}),undefined)
    assert.equal(style(compact,false),undefined)
    assert.equal(style(compact,true,true),undefined)
    assert.equal(style({...compact,counter:true}),undefined)
  }
})

test('a badge loops by measured word width with the official gap, midpoint and square',()=>{
  const text=[], dots=[]
  const ctx={
    measureText:()=>({width:24}),
    fillText(...args){text.push([this.fillStyle,...args])},
    fillRect(...args){dots.push([this.fillStyle,...args])},
  }
  badgeInk(ctx,'推荐','#171717','#78350f',64,22,.5,false)
  assert.equal(ctx.textAlign,'left')
  assert.deepEqual(text[2],['#171717','推荐',24,11.5])
  assert.deepEqual(dots[2],['#78350f',16,9.5,4,4])
  assert.equal(text[2][2]-text[1][2],36)
  text.length=dots.length=0
  badgeInk(ctx,'推荐','#171717','#78350f',96,22,.8,true)
  assert.deepEqual(text,[['#171717','推荐',48,11.5]])
  assert.equal(ctx.textAlign,'center')
  assert.equal(dots.length,0)
})

test('speed, hover acceleration and independent phases agree with upstream',()=>{
  const first=badgeMotion(), second=badgeMotion()
  for(let n=0;n<75;n++) first.advance(1/60,.4,false)
  assert.ok(Math.abs(first.phase-.5)<1e-10)
  assert.equal(second.phase,0)
  second.advance(.25,.25,true)
  assert.equal(second.phase,.125)
  second.advance(.25,.25,false)
  assert.equal(second.phase,.225)
  first.advance(.5,0,true)
  assert.ok(Math.abs(first.phase-.5)<1e-10)
})

function nativeBadge({reduced=false,converge=1}={}) {
  const calls=[], pending=[], props={label:'New',paint:'#369',ink:'#fff',dotColor:'#ffd60a',tint:.35}
  let mount,hide,show,unmount,canvasRequests=0
  const imports={
    vue:{getCurrentInstance:()=>({uid:3,proxy:{}}),inject:()=>null,ref:value=>({value}),watch(){},
      onMounted:f=>{mount=f},onBeforeUnmount:f=>{unmount=f},nextTick:f=>f()},
    'uni-app':{onHide:f=>{hide=f},onShow:f=>{show=f}},
    'glass-badge-model':{badgeMotion,badgeInk},
    'glass-bridge':{updateGlassBadge(...args){calls.push(args);return calls.length>=converge ? 1 : 0}},
    'glass-binding':{bindGlass:()=>Number(!reduced)},
    'frame-scheduler':{createFrameScheduler:draw=>({
      schedule(){if(!pending.length)pending.push(draw)},
      cancel(){pending.length=0},
    })},
    'native-glass-tracks':{openTrackCanvas(){canvasRequests++}},
  }
  const api={}
  const {outputText}=ts.transpileModule(coreSource('native-glass-badge.ts'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  })
  Function('exports','require','uni',outputText)(api,name=>imports[name.split('/').pop()]||{}, {})
  const state=api.useNativeBadge(props,()=>true,()=>64)
  mount()
  return {state,calls,pending,frame:()=>pending.shift()(),hide,show,unmount,
    get canvases(){return canvasRequests}}
}

test('native badge preserves text until its strip attaches, advances the shared phase and suspends off screen',()=>{
  const host=nativeBadge({converge:2})
  host.frame()
  assert.equal(host.state.painted.value,false)
  host.frame()
  assert.equal(host.state.painted.value,true)
  assert.deepEqual(host.calls[1].slice(0,6),['glass-badge-3-strip','New',0x336699,0xffffff,0xffd60a,.35])
  assert.ok(host.calls[0][6]>0 && host.calls[1][6]>=host.calls[0][6])
  assert.equal(host.calls[1][7],false)
  assert.equal(host.canvases,0)
  assert.equal(host.pending.length,1)
  host.hide()
  assert.equal(host.pending.length,0)
  host.show()
  host.frame()
  assert.equal(host.calls.length,3)
  host.unmount()
  assert.equal(host.pending.length,0)
})

test('native badge reduction centers one label and a missing strip returns to Canvas once',()=>{
  const still=nativeBadge({reduced:true})
  still.frame()
  assert.equal(still.calls[0][6],0)
  assert.equal(still.calls[0][7],true)
  assert.equal(still.pending.length,0)
  const unavailable=nativeBadge({converge:Infinity})
  for(let n=0;n<8;n++)unavailable.frame()
  assert.equal(unavailable.canvases,1)
  assert.equal(unavailable.pending.length,0)
  assert.equal(unavailable.state.nativeStrip.value,false)
  assert.equal(unavailable.state.painted.value,false)
})
