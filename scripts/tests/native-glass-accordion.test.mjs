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
const {foldMotion}=load('glass-accordion-model')
const unit = 1/120
const width = f => parseFloat(f.frame.width)
const height = f => parseFloat(f.panel.height)
const run = (m,tile,seconds) => {
  let frame = m.advance(tile,0)
  for (let i=0; i<Math.round(seconds/unit); i++) frame=m.advance(tile,unit)
  return frame
}

test('pill opens at the official tempo and reverses without jumping or crawling',()=>{
  const m=foldMotion()
  const aim=open=>m.aim(false,open,true,true,open?320:140,open?160:56,false)
  aim(false)
  const initial=m.advance(false,0)
  assert.equal(width(initial),140)
  assert.equal(initial.moving,false)
  aim(true)
  const early=run(m,false,.125)
  assert.ok(width(early)>140 && width(early)<180)
  assert.equal(early.content,0)
  assert.ok(early.title<.1)
  assert.ok(early.glow>.9)
  aim(false)
  assert.equal(width(m.advance(false,0)),width(early))
  const reversed=run(m,false,.125)
  assert.equal(width(reversed),140)
  assert.equal(reversed.frame.height,'56.00px')
  const rest=run(m,false,2)
  assert.equal(rest.moving,false)
  assert.equal(rest.title,1)
  assert.equal(rest.glow,0)
  aim(true)
  const full=run(m,false,.45)
  assert.equal(width(full),320)
  assert.equal(full.frame.height,'160.00px')
  assert.ok(full.content>.9 && full.content<1)
  assert.equal(run(m,false,.1).content,1)
})

test('a tile overshoots, holds its velocity across a reversal and joins the neighbour flush',()=>{
  const m=foldMotion()
  const aim=open=>m.aim(true,open,false,false,0,100,false)
  aim(false)
  assert.equal(m.advance(true,0).frame.marginTop,'-1.00px')
  aim(true)
  const early=run(m,true,.1)
  aim(false)
  assert.equal(height(m.advance(true,0)),height(early))
  assert.ok(height(m.advance(true,unit))>height(early))
  run(m,true,2)
  aim(true)
  const peak=run(m,true,.225)
  assert.ok(height(peak)>110 && height(peak)<112)
  assert.equal(peak.turn,1)
  assert.ok(parseFloat(peak.frame.borderTopLeftRadius)>18)
  const expanded=run(m,true,2)
  assert.equal(expanded.frame.marginTop,'10.00px')
  assert.equal(expanded.frame.marginBottom,'10.00px')
  assert.equal(height(expanded),100)
  aim(false)
  const closing=run(m,true,.225)
  assert.equal(height(closing),0)
  assert.ok(parseFloat(closing.panel.marginBottom)<-10)
  const closed=run(m,true,2)
  assert.equal(closed.frame.marginTop,'-1.00px')
  assert.equal(closed.content,0)
  assert.equal(closed.turn,0)
  assert.equal(closed.moving,false)
})

test('initial state, resize and reduced motion snap all dimensions, faces and glow',()=>{
  for (const tile of [true,false]) {
    const m=foldMotion()
    m.aim(tile,true,true,false,233,160,false)
    const initial=m.advance(tile,0)
    assert.equal(initial.content,1)
    assert.equal(initial.moving,false)
    m.aim(tile,false,true,false,104,56,false)
    assert.equal(run(m,tile,.1).moving,true)
    m.aim(tile,true,true,false,221,190,true)
    const settled=m.advance(tile,0)
    assert.equal(settled.moving,false)
    assert.equal(settled.glow,0)
    assert.equal(settled.content,1)
    if (tile) assert.equal(height(settled),190)
    else assert.equal(width(settled),221)
  }
})

test('tile labels keep the H5 line-height ratio while the arrow and tap area stay fixed',()=>{
  const vue=readFileSync(new URL('../../packages/mobile-core/src/components/MobileGlassAccordion.vue',import.meta.url),'utf8')
  const rule=selector=>vue.split(selector+' {')[1].split('}')[0]
  for (const selector of ['.glass-fold__trigger .glass-fold__title','.fold-native__label']) {
    const label=rule(selector)
    assert.match(label,/font-size:var\(--mobile-type-action,/)
    assert.match(label,/line-height:1\.45;/)
  }
  assert.match(rule('.fold-native__trigger'),/padding:10px 0; min-height:24px;/)
  assert.match(rule('.fold-native__arrow'),/margin-top:4px;/)
})

// Exercise the actual adapter with delayed native measurements. Only the
// scheduler, instance, bridge and lifecycle are replaced at the host boundary.
function nativeHarness(palette=null) {
  const source=readFileSync(new URL('../../packages/mobile-core/src/native-glass-accordion.ts',import.meta.url),'utf8')
  const api={}, pending=[], watchers=[]
  let mounted, stop, resize, reduced=false, animation
  const ref=value=>({value})
  const modules={
    vue:{
      computed:read=>({get value(){return read()}}), ref, shallowRef:ref,
      getCurrentInstance:()=>({proxy:{},uid:1}), inject:()=>palette,
      nextTick:()=>Promise.resolve(), onMounted:fn=>{mounted=fn},
      watch:(_,fn)=>watchers.push(fn), onBeforeUnmount:fn=>{stop=fn}
    },
    '@dcloudio/uni-app':{onShow(){},onHide(){},onResize:fn=>{resize=fn}},
    './frame-scheduler':{createFrameScheduler:draw=>({
      schedule(){animation=draw},cancel(){animation=undefined}
    })},
    './system-insets':{},'./native-glass-glyph':{},
    './glass-accordion-model':{foldMotion},
    './glass-binding':{bindGlass:()=>reduced?0:1}
  }
  const uni={createSelectorQuery(){
    const selectors=[]
    return {
      in(){return this},
      select(selector){return {boundingClientRect:fn=>selectors.push([selector,fn])}},
      exec(done){pending.push(width=>{
        for (const [s,fn] of selectors) {
          fn(s.includes('-head-')?{width:150,height:56}:s.includes('-body-')?{width:245,height:128}:{width,height:320})
        }
        done()
      })}
    }
  }}
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  Function('exports','require','uni',outputText)(api,k=>modules[k],uni)
  return {api,pending,watchers,mount:()=>mounted(),stop:()=>stop(),resize:()=>resize(),
    reduce:()=>{reduced=true},get animation(){return animation}}
}

test('light tiles use the saturated workspace or warning backdrop and retain press light and fallbacks',()=>{
  const palette={value:{
    '--mobile-workspace-canvas':'#F2F3F7','--mobile-workspace-surface':'#ffffff',
    '--mobile-status-warning-background':'#FAEFE7'
  }}
  const {api}=nativeHarness(palette)
  let glass=true
  const props={tiles:true,items:[{id:'normal'},{id:'caution',tone:'warning'}]}
  const model=api.useNativeAccordion(props,()=>'',()=>glass)
  // H5 fold centres from the same page, independent of either platform's shadow.
  assert.equal(model.surface(0).backgroundColor,'#fafafd')
  assert.equal(model.surface(1).backgroundColor,'#fcefe5')
  assert.equal(model.surface(0).borderColor,'rgba(0,0,0,.024)')
  model.frames.value=[{glow:1}]
  assert.equal(model.surface(0).backgroundColor,'#fefeff')
  model.frames.value=[]
  palette.value['--mobile-workspace-canvas']='#eeeeee'
  assert.equal(model.surface(0).backgroundColor,'#f8f8f8')
  props.tiles=false
  assert.equal(model.surface(0).backgroundColor,'rgba(255,255,255,0.6)')
  props.tiles=true
  delete palette.value['--mobile-workspace-canvas']
  assert.equal(model.surface(0).backgroundColor,'rgba(255,255,255,0.6)')
  palette.value['--mobile-workspace-canvas']='#101114'
  palette.value['--mobile-glass-track']='#34353b'
  assert.equal(model.surface(0).backgroundColor,'rgba(0,0,0,0.6)')
  assert.equal(model.surface(1).backgroundColor,'#FAEFE7')
  glass=false
  assert.equal(model.surface(0).backgroundColor,'#ffffff')
  assert.equal(model.surface(1).backgroundColor,'#FAEFE7')
})

test('Vapor ignores stale layouts and keeps the previous frame until measurement',async()=>{
  const host=nativeHarness()
  const {api,pending,watchers}=host
  const props={items:[{id:'a',title:'title',content:'copy'},{id:'b',disabled:true}]}
  let selection=''
  const model=api.useNativeAccordion(props,()=>selection,()=>true)
  host.mount()
  await Promise.resolve()
  pending.shift()(360)
  await Promise.resolve()
  pending.shift()(360)
  assert.equal(model.frames.value.length,2)
  assert.equal(model.surface(1).opacity,.4)
  assert.equal(model.titleLimit.value,'256px')
  selection='a'
  watchers[1]()
  await Promise.resolve()
  assert.equal(model.surface(0).height,'56.00px')
  const delayed=pending.shift()
  selection=''
  watchers[1]()
  await Promise.resolve()
  pending.shift()(360)
  delayed(280)
  assert.equal(model.titleLimit.value,'256px')
  assert.equal(model.frames.value[0].active,false)
  assert.equal(host.animation,undefined)
  selection='a'
  watchers[1]()
  await Promise.resolve()
  pending.shift()(360)
  assert.equal(typeof host.animation,'function')
  host.resize()
  await Promise.resolve()
  assert.equal(host.animation,undefined)
  pending.shift()(320)
  await Promise.resolve()
  pending.shift()(320)
  assert.equal(model.cardLimit.value,'240px')
  assert.equal(model.frames.value[0].content,1)
  host.reduce()
  selection=''
  watchers[1]()
  await Promise.resolve()
  pending.shift()(320)
  assert.equal(model.controls.value.transitionDuration,'0ms')
  assert.equal(model.frames.value[0].moving,false)
  selection='a'
  watchers[1]()
  await Promise.resolve()
  host.stop()
  delayed(390)
  pending.shift()(390)
  assert.equal(model.cardLimit.value,'240px')
  assert.equal(host.animation,undefined)
})
