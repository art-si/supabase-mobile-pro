import { coreSource } from '../mobile-core-source.mjs'
import { glassScript } from './glass-platform.mjs'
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
const {tabMotion,tabHit,tabHold,tabGrace}=load('glass-tab-model')
test('content tabs retain H5 label offsets, inner gaps and a minimum usable width',()=>{
  const {contentTabRow}=load('glass-tab-model')
  const items=['全部','自然水域','水库','河流','湖泊'].map(label=>({label}))
  const widths=contentTabRow(329,13,items)
  assert.deepEqual(widths,[57.4,83.4,57.4,57.4,57.4])
  assert.deepEqual(contentTabRow(268,13,items),[48,60,48,48,48])
  assert.equal(contentTabRow(267,13,items),undefined)
  assert.equal(contentTabRow(329,26,items),undefined)
  assert.equal(contentTabRow(0,13,items),undefined)
})
test('the tab lens uses the same registered faces as the resting labels',()=>{
  const raw=coreSource('native-glass-tab-ink.ts')
  const {outputText}=ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  for (const profile of ['system','pro','tms']) {
    const api={}, ctx={}
    Function('exports','require','__MOBILE_PRO_SC__','__MOBILE_TMS_SC__',outputText)(
      api,load,profile==='pro',profile==='tms'?[400,500,600]:null)
    api.tabCanvasFont(ctx,'600',14)
    assert.equal(ctx.font,'600 14px '+({system:'sans-serif',pro:'ProSC700',tms:'TmsSC600'})[profile])
    api.tabCanvasFont(ctx,'500',14)
    assert.equal(ctx.font,'500 14px '+({system:'sans-serif',pro:'ProSC500',tms:'TmsSC500'})[profile])
    for (const family of ['serif','monospace']) {
      api.tabCanvasFont(ctx,'500',14,true,family)
      assert.equal(ctx.font,'500 14px '+family)
    }
    api.tabCanvasFont(ctx,'600',14,false,'wd-icons')
    assert.equal(ctx.font,'600 14px '+({system:'sans-serif',pro:'ProSC700',tms:'TmsSC600'})[profile])
  }
})
const a={x:40,y:24,w:72,h:40}
const b={x:120,y:24,w:80,h:40}
const c={x:198,y:24,w:68,h:40}
const advance=(motion,n)=>{for(let i=0;i<n;i++)motion.step(1/60,false)}

test('native equal-width glass segments share the entire track between its outer insets',()=>{
  const raw=coreSource('components/MobileSegmented.vue')
  const native=glassScript(raw.slice(0,raw.indexOf('</script>')), 'APP_ANDROID')
  const end=native.indexOf('const layout = createGlassWidthObserver(')
  assert.ok(end>native.indexOf('const trackStyle ='))
  const script=native.slice(native.indexOf('const insets = inject('),end)
  const {outputText}=ts.transpileModule(script,{compilerOptions:{target:ts.ScriptTarget.ES2022}})
  const options=[{value:'a',label:'举报指引'},{value:'b',label:'我的上报记录'}]
  const props={options,modelValue:'a'}
  const insets={value:{'--mobile-segmented-label-size':'19.5px'}}
  const computed=fn=>({get value(){return fn()}})
  const tabs={enabled:true,trackStyle:{borderRadius:'24px'},itemStyle:()=>({borderRadius:'22px'})}
  const setup=Function('props','inject','systemInsetsKey','computed','useNativeGlassTabs','glass',
    outputText+'; return {trackStyle, optionLayout, label:tabs.label, hybrid:tabs.hybrid, readingTrack}')
  const glass={value:true}
  const row=setup(props,()=>insets,{},computed,(_on,_active,_count,_vertical,_select,label,_canvas,hybrid)=>({...tabs,label,hybrid}),glass)
  assert.equal(row.hybrid(),false)
  assert.equal(row.readingTrack.value,false)
  props.surface='hybrid'
  assert.equal(row.hybrid(),true)
  assert.equal(row.readingTrack.value,true)
  insets.value['--mobile-glass-track']='#34353b'
  assert.equal(row.readingTrack.value,false)
  delete insets.value['--mobile-glass-track']
  glass.value=false
  assert.equal(row.hybrid(),false)
  assert.equal(row.readingTrack.value,false)
  glass.value=true
  assert.equal(row.trackStyle.value.padding,'4px')
  assert.equal(row.optionLayout(options[0],0).margin,'0px')
  assert.equal(row.label(0).size,19.5)
  assert.equal(row.label(0).weight,'600')
  assert.equal(row.label(1).weight,'500')
  props.modelValue='b'
  assert.equal(row.label(0).weight,'500')
  props.vertical=true
  assert.equal(row.trackStyle.value.padding,undefined)
  assert.equal(row.optionLayout(options[0],0).margin,undefined)
  assert.equal(row.label(0).sizeToken,'--mobile-type-name')
  for (const [size, height, padding, font, weight] of [
    ['lg', '40px', '0 16px', 14, '600'], ['sm', '28px', '0 12px', 12, '500']
  ]) {
    props.nativeFitSize = size
    const item = row.optionLayout(options[0],0)
    assert.equal(row.trackStyle.value.width,'auto')
    assert.equal(item.flexBasis,'auto')
    assert.equal(item.minHeight,height)
    assert.equal(item.padding,padding)
    assert.equal(row.label(0).size,font)
    assert.equal(row.label(0).weight,weight)
  }
  props.vertical=false
  props.fit=true
  props.singleRow=true
  props.surface=undefined
  props.nativeFitSize='md'
  assert.equal(row.trackStyle.value.width,'100%')
  assert.equal(row.trackStyle.value.justifyContent,'flex-start')
  assert.equal(row.trackStyle.value.backgroundColor,'rgba(0,0,0,.05)')
  insets.value['--mobile-glass-track']='#34353b'
  assert.equal(row.trackStyle.value.backgroundColor,'rgba(255,255,255,.08)')
  for (const [index, option] of options.entries()) {
    const item=row.optionLayout(option,index)
    assert.equal(item.flexGrow,0)
    assert.equal(item.flexBasis,'auto')
    assert.equal(item.minWidth,'52px')
    assert.equal(item.minHeight,'30px')
    assert.equal(item.padding,'0 13px')
    assert.equal(row.label(index).size,13)
    assert.equal(row.label(index).weight,'600')
  }
  props.surface='hybrid'
  assert.deepEqual(row.trackStyle.value,tabs.trackStyle)
  props.nativeFitSize='lg'
  assert.equal(row.trackStyle.value.width,'auto')
  props.options=[{value:'a',label:'待处理'},{value:'b',label:'已处理'}]
  assert.equal(row.readingTrack.value,false)
  delete insets.value['--mobile-glass-track']
  assert.equal(row.readingTrack.value,true)
  glass.value=false
  assert.equal(row.readingTrack.value,false)
  glass.value=true
  props.surface=undefined
  assert.equal(row.readingTrack.value,false)
  props.surface='hybrid'
  assert.equal(row.trackStyle.value.width,'160px')
  for(const [index, option] of props.options.entries()) {
    const layout=row.optionLayout(option,index)
    assert.equal(layout.flexBasis,'74px')
    assert.equal(layout.minHeight,'40px')
    assert.equal(layout.flexShrink,1)
    assert.equal(row.label(index).size,14)
    assert.equal(row.label(index).weight,'600')
  }
  props.options[1].icon='check'
  assert.equal(row.readingTrack.value,false)
  assert.equal(row.trackStyle.value.width,'auto')
  delete props.options[1].icon
  props.options[0].label='ABC'
  assert.equal(row.trackStyle.value.width,'auto')
  props.options[0].label='待处理'
  props.vertical=true
  assert.equal(row.trackStyle.value.width,'auto')
})

test('the Harmony Vue preview keeps compact tabs and a live card',()=>{
  const scene=coreSource('components/MobileHarmonyVueShowcase.vue')
  assert.match(scene,/<MobileSegmented[^>]*v-model="cardTab"[^>]*native-fit-size="md"[^>]*label="卡片信息"/)
  assert.match(scene,/<MobileGlassCard live surface="hybrid">/)
  assert.match(scene,/<MobileGlassBadge label="内容预览" flow paint="#3291ff" ink="#ffffff" :width="62"/)
})

test('native hybrid tabs use the same track, mark and neutral ink in static and interactive groups',()=>{
  const raw=coreSource('native-glass-tabs.ts')
  const {outputText}=ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const api={},ref=value=>({value}),palette=ref({})
  const vue={ref,shallowRef:ref,inject:()=>palette,computed:fn=>({get value(){return fn()}}),
    getCurrentInstance:()=>({uid:1}),onMounted(){},onBeforeUnmount(){},watch(){}}
  const imports={vue,'./native-glass-tab-ink':{tabInkLayer(){}},'./native-glass-tracks':{trackLight(){}},
    './frame-scheduler':{createFrameScheduler(){}}}
  Function('exports','require',outputText)(api,id=>imports[id]??(id==='./glass-tab-model'?load(id):{}))
  let hybrid=true, enabled=true
  const tabs=api.useNativeGlassTabs(()=>enabled,()=>0,()=>2,()=>false,()=>{},()=>({}),true,()=>hybrid)
  for (enabled of [false,true]) for (const dark of [false,true]) {
    palette.value['--mobile-glass-track']=dark?'#34353b':'#ddd'
    assert.equal(tabs.trackStyle.backgroundColor,dark?'rgba(38,38,38,0.7)':'rgba(255,255,255,0.7)')
    assert.equal(tabs.itemStyle(true).backgroundColor,dark?'rgba(0,0,0,0.34)':'rgba(0,0,0,0.075)')
    assert.equal(tabs.itemStyle(false).backgroundColor,'transparent')
    for (const active of [false,true]) assert.equal(tabs.textStyle(active,0).color,dark?'#fff':'#171717')
  }
  hybrid=false
  assert.equal(tabs.trackStyle.backgroundColor,'#27272a')
  assert.equal(tabs.itemStyle(true).backgroundColor,'rgba(64,64,64,1)')
  enabled=false
  assert.equal(tabs.trackStyle,undefined)
  assert.equal(tabs.itemStyle(true),undefined)
})

test('first native drag follows the finger while the canvas is missing, late or unusable',()=>{
  const raw=coreSource('native-glass-tabs.ts')
  const {outputText}=ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  for (const profile of ['system','pro','tms']) for (const mode of ['live','loading','resizing','failed']) {
    const proSC=profile==='pro', tms=profile==='tms'
    const selectedFace=proSC?'ProSC700':tms?'TmsSC600':undefined
    const normalFace=proSC?'ProSC500':tms?'TmsSC500':undefined
    const api={}, changes=[]
    let render, mount, sync, now=1, selected=0, animate=1, pending, accept=true, painted=false
    const ref=value=>({value})
    const palette=proSC?null:ref({'--mobile-segmented-label-size':'13px',
      '--mobile-segmented-label-size-advance':'0.125','--mobile-type-name-advance':'0.75'})
    const vue={ref,shallowRef:ref,inject:()=>palette,computed:fn=>({get value(){return fn()}}),
      getCurrentInstance:()=>({uid:5}),onMounted:f=>{mount=f},onBeforeUnmount(){},watch:(source,f)=>{if(!Array.isArray(source))sync=f}}
    const imports={vue,'./system-insets':{},'./glass-binding':{bindGlass:()=>animate},
      './native-glass-tab-ink':{tabInkLayer:()=>({layout(){}})},
      './frame-scheduler':{createFrameScheduler:f=>{render=f;return {cancel(){},schedule(){}}}},
      './native-glass-tracks':{
        trackLight:()=>({release(){},touch(){},step(){}}),
        openTrackCanvas:(_id,_owner,ready)=>{if(mode!=='loading')ready({canvas:{},clearRect(){}})},
        paintTabs:()=>{if(mode==='failed')throw Error('canvas unavailable');return painted}
      }}
    const uni={getElementById:id=>({getBoundingClientRect:()=>({
      left: id.endsWith('-1') ? 100 : 0, top:0, width:id==='glass-tabs-5'?200:100,height:44
    })})}
    Function('exports','require','uni','Date','__MOBILE_PRO_SC__','__MOBILE_TMS_SC__','setTimeout','clearTimeout',outputText)(
      api,id=>imports[id]??load(id),uni,{now:()=>now},proSC,tms?[400,500,600]:null,
      fn=>pending=fn,fn=>{if(pending===fn)pending=undefined})
    const tabs=api.useNativeGlassTabs(()=>true,()=>selected,()=>2,()=>false,
      i=>{changes.push(i);if(accept){selected=i;sync(i)}},i=>({label:'Tab',size:13,sizeToken:'--mobile-segmented-label-size',weight:i===selected?'600':'500'}),mode!=='live')
    const tick=n=>{for(let i=0;i<n;i++){now+=16;render()}}
    const touch=x=>({touches:[{clientX:x,clientY:20,identifier:7}]})
    mount()
    assert.equal(tabs.textStyle(true,0).fontSize,'13px')
    assert.equal(tabs.textStyle(true,0).letterSpacing,proSC?undefined:'0.125')
    assert.equal(tabs.textStyle(false,1).fontWeight,'500')
    assert.equal(tabs.textStyle(true,0).fontFamily,selectedFace)
    assert.equal(tabs.textStyle(false,1).fontFamily,normalFace)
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
    assert.equal(tabs.textStyle(true,1).fontWeight,'600')
    assert.equal(tabs.textStyle(false,0).fontFamily,normalFace)
    assert.equal(tabs.textStyle(true,1).fontFamily,selectedFace)
    tick(140)
    assert.equal(tabs.liveStyle,undefined)
    tabs.down(touch(150))
    tabs.move({touches:[{clientX:149,clientY:75,identifier:7}]})
    tabs.end({touches:[]})
    tick(140)
    assert.deepEqual(changes,[1])
    assert.equal(tabs.liveStyle,undefined)
    // The parent can rebuild a large form between the tap and the next frame.
    // The mark must not jump to the new tab, jump back and then travel.
    tabs.tap(0)
    assert.deepEqual(changes,[1,0])
    const mark=i=>tabs.itemStyle(selected===i,i).backgroundColor
    assert.equal(mark(0),'transparent')
    assert.equal(mark(1),'rgba(255,255,255,1)')
    tick(1)
    assert.ok(parseFloat(tabs.liveStyle.left)>50)
    tick(140)
    assert.equal(mark(0),'rgba(255,255,255,1)')
    assert.equal(mark(1),'transparent')
    animate=0
    tabs.tap(1)
    assert.equal(mark(0),'transparent')
    assert.equal(mark(1),'rgba(255,255,255,1)')
    assert.equal(tabs.liveStyle,undefined)
    animate=1
    selected=0
    tick(1)
    assert.equal(mark(1),'rgba(255,255,255,1)')
    sync(0)
    tick(140)
    assert.equal(mark(0),'rgba(255,255,255,1)')
    assert.equal(tabs.style.opacity,0)
    // The finger landed at B before the controlled owner could respond.
    // Stay over B during the grace period. Rejection rolls back only once.
    accept=false
    tabs.down(touch(50))
    tabs.move(touch(149))
    tick(25)
    const before=changes.length
    tabs.end({touches:[]})
    tick(4)
    assert.ok(parseFloat(tabs.liveStyle.left)>80)
    tabs.tap(1)
    assert.equal(changes.length,before+1)
    pending()
    tick(140)
    assert.equal(mark(0),'rgba(255,255,255,1)')
    assert.equal(mark(1),'transparent')
    assert.equal(tabs.liveStyle,undefined)
    // A fast reversal can replace the prop while a pressed lens is settling.
    // The next idle frame must agree with the owner, even on the same tab.
    tabs.down(touch(50))
    tabs.move(touch(149))
    tick(28)
    tabs.end({touches:[]})
    tabs.down(touch(50))
    tick(6)
    tabs.end({touches:[]})
    tick(140)
    assert.equal(mark(0),'rgba(255,255,255,1)')
    assert.equal(mark(1),'transparent')
    if (mode==='resizing') {
      // A recovered canvas can present a frame before the native view tree.
      // Arm the destination background before withdrawing the final frame.
      painted='overlay'
      accept=true
      for (const target of [1,0]) {
        tabs.tap(target)
        let overlapping=0
        for (let i=0;i<140;i++) {
          tick(1)
          if (tabs.style.opacity && mark(target)==='rgba(255,255,255,1)') overlapping++
        }
        assert.ok(overlapping>0)
        assert.equal(tabs.style.opacity,0)
        assert.equal(mark(target),'rgba(255,255,255,1)')
        assert.equal(mark(1-target),'transparent')
      }
    }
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
