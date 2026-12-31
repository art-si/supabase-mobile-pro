import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as vue from 'vue'
import { prepareNativeTemplate } from '../mobile-x-project.mjs'

const read = path => coreSource(path)
const {preprocess} = createRequire(import.meta.url)('@dcloudio/uni-cli-shared/lib/preprocess')
function component(name) {
  const filename = name+'.vue'
  const {descriptor,errors} = parse(prepareNativeTemplate(read('components/'+filename),filename),{filename})
  assert.deepEqual(errors,[])
  return descriptor
}
function load(source,deps={},globals={}) {
  const {outputText}=ts.transpileModule(source,{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  })
  const api={}
  Function('exports','require',...Object.keys(globals),outputText)(api,name=>deps[name],...Object.values(globals))
  return api
}
const control=component('MobileGlassActionButton')
const scene=component('MobileNativeGlassAction')
const spring=load(read('glass-switch-model.ts'))
const wave=load(read('vendor/liquid-glass/glass-wave-model.ts'))
function action(t,{reduced=false,fit=true,delayed=false}={}) {
  const scope=vue.effectScope()
  let now=1000,hide,show,mount,unmount,draw,open
  const props=vue.reactive({state:'idle',caption:'Deploy to production',fit,glass:true,touched:false})
  const arcs=[],lines=[]
  const ctx={beginPath(){},stroke(){},moveTo(){},lineTo(x,y){lines.push([x,y])},arc(...a){arcs.push(a)}}
  const api=scope.run(()=>load(scene.scriptSetup.content+
    '\nexport { down, release, joined, spacer, width, spelling, pulse, painted, surface, glyph }',{
    vue:{...vue,getCurrentInstance:()=>({uid:26}),inject:()=>vue.ref({'--mobile-workspace-accent':'#123456'}),
      provide(){},onMounted(fn){mount=fn},onBeforeUnmount(fn){unmount=fn}},
    '@dcloudio/uni-app':{onPageHide(fn){hide=fn},onPageShow(fn){show=fn}},
    '../system-insets':{systemInsetsKey:Symbol()},
    '../glass-binding':{bindGlass:()=>reduced?0:1},
    '../glass-switch-model':spring,
    '../glass-growth':{glassGrowth:()=>1.06},
    '../glass-button-motion':{pressShadow:()=>''},
    '../native-glass-glyph':{strokeImage:d=>d},
    '../native-glass-tracks':{beginTrack:()=>1,openTrackCanvas(_id,_owner,ready){open=()=>ready(ctx);if(!delayed)open()}},
    '../native-glass-press':{useNativeGlassPress:()=>({pressStyle:vue.ref(),startPress(){},endPress(){},cancelPress(){}})},
    '../native-glass-wave':wave,
    '../frame-scheduler':{createFrameScheduler(render){return {schedule(){draw=render}, cancel(){draw=undefined}}}},
  },{
    defineProps:()=>props,defineEmits(){},Date:{now:()=>now},
    uni:{getElementById:id=>({getBoundingClientRect:()=>({width:id.endsWith('-label')?props.caption.length*8:262})})}
  }))
  mount()
  t.after(()=>{unmount();scope.stop()})
  return {...api,arcs,lines,props,hide,show,unmount,open:()=>open(),
    async set(state,caption){Object.assign(props,{state,caption,touched:true});await vue.nextTick()},
    advance(ms){while(ms>0){const dt=Math.min(ms,16);ms-=dt;now+=dt;const fn=draw;draw=undefined;fn?.()}return !!draw}}
}

test('both Vapor targets use the native material, preserving the common activation guard and H5 renderer',()=>{
  for (const harmony of [true,false]) {
    const flags={APP:true,APP_ANDROID:!harmony,APP_HARMONY:harmony,VUE3_VAPOR:true,H5:false}
    const template=preprocess(control.template.content,flags,{type:'html'})
    assert.match(template,/<MobileNativeGlassAction /)
    assert.doesNotMatch(template,/class="glass-action__spin"/)
    const props={label:'Save'}
    const actions=[]
    const a=load(preprocess(control.scriptSetup.content,flags,{type:'js'})+'\nexport {activate,state,caption}',{
      vue,'../display-settings':{useControlGlass:()=>vue.ref(true)}
    },{defineProps:()=>props,defineEmits:()=>name=>actions.push(name)})
    a.activate()
    for (const guard of ['disabled','pending','success']) {
      props[guard]=true
      a.activate()
      props[guard]=false
    }
    assert.deepEqual(actions,['action'])
  }
  const web=preprocess(control.template.content,{APP:false,H5:true,VUE3_VAPOR:true},{type:'html'})
  assert.doesNotMatch(web,/MobileNativeGlassAction/)
  assert.match(web,/class="glass-action__spin"/)
  assert.match(scene.template.content,/:disabled="disabled \|\| busy"/)
  assert.match(scene.template.content,/:block="!fit"/)
  assert.equal(scene.template.content.match(/<MobileGlassRim /g).length,2)
})

test('touch joins without activation, pending resizes and rotates, success draws the check and holds',async t=>{
  const a=action(t)
  assert.equal(a.surface.value.backgroundColor,'#123456')
  a.down({touches:[{}]})
  a.advance(80)
  assert.ok(a.joined.value>0 && a.joined.value<1)
  assert.equal(a.spacer.value,0)
  a.release(true)
  assert.equal(a.advance(3200),false)
  assert.equal(a.joined.value,0)
  await a.set('pending','Deploying')
  assert.equal(a.width.value,160)
  assert.equal(a.spelling.value,true)
  a.advance(96)
  assert.ok(a.width.value<160 && a.width.value>72)
  assert.ok(a.spacer.value>0 && a.spacer.value<1)
  a.advance(704)
  assert.equal(a.spacer.value,1)
  assert.equal(a.spelling.value,false)
  assert.ok(Math.abs(a.arcs.at(-1)[3]-2*Math.PI)<1e-8)
  await a.set('success','Deployed')
  a.advance(600)
  assert.deepEqual(a.lines.at(-1),[19.5,5.25])
  assert.ok(a.pulse.value>.9)
  assert.equal(a.advance(3000),false)
  assert.equal(a.pulse.value,0)
  assert.equal(a.joined.value,1)
  await a.set('idle','Deploy to production')
  assert.equal(a.advance(3200),false)
  assert.equal(a.joined.value,0)
  assert.equal(a.spacer.value,0)
})

test('failed and interrupted requests ignore late canvas callbacks, resume and clean up',async t=>{
  const a=action(t,{delayed:true})
  await a.set('pending','Sending')
  a.advance(112)
  await a.set('idle','Not sent, retry')
  a.open()
  assert.equal(a.painted.value,false)
  assert.equal(a.advance(3200),false)
  await a.set('pending','Sending')
  a.open()
  assert.equal(a.advance(700),true)
  a.hide()
  assert.equal(a.advance(300),false)
  a.show()
  a.open()
  assert.equal(a.advance(700),true)
  a.unmount()
  a.open()
  assert.equal(a.advance(300),false)
})

test('reduced motion keeps the pending and success glyphs with no scheduled frames',async t=>{
  const a=action(t,{reduced:true,fit:false})
  a.down({touches:[{}]})
  assert.equal(a.advance(80),false)
  await a.set('pending','正在提交')
  assert.equal(a.joined.value,1)
  assert.equal(a.spacer.value,1)
  assert.equal(a.width.value,0)
  assert.equal(a.spelling.value,false)
  assert.equal(a.arcs.at(-1)[3],0)
  assert.equal(a.advance(1500),false)
  await a.set('success','已完成')
  assert.deepEqual(a.lines.at(-1),[19.5,5.25])
  assert.equal(a.pulse.value,0)
  assert.equal(a.advance(1500),false)
})

test('native examples use the documented large spacing, colour pairs and icon slots',()=>{
  const demo=read('components/MobileNativeGlassDemo.vue')
  assert.match(demo,/id="demo-deploy" native-fit native-fill="#0a6cff"/)
  assert.match(demo,/native-fill="#155dfc"[\s\S]*?glyph="Plus" size="18px" color="#ffffff"/)
  assert.match(demo,/native-fill="#ec003f"[\s\S]*?Not sent, retry/)
  assert.match(demo,/id="glass-transition" native-fit[\s\S]*?#30d158[\s\S]*?glyph="ArrowUp02"/)
  assert.match(scene.template.content,/paddingRight:\(78-36\*spacer\)/)
  assert.match(scene.template.content,/right:60\*\(1-joined\)/)
  assert.match(scene.template.content,/right:3\*spacer/)
})
