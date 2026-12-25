import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'

const source=readFileSync(new URL('../../packages/mobile-core/src/components/MobileGlassSwitch.vue',import.meta.url),'utf8')
const modelSource=readFileSync(new URL('../../packages/mobile-core/src/glass-switch-model.ts',import.meta.url),'utf8')
const tsOptions={module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
const model={}
Function('exports',ts.transpileModule(modelSource,{compilerOptions:tsOptions}).outputText)(model)

function scriptFor(harmony){
  const flags={APP:true,'VUE3-VAPOR':true,'APP-HARMONY':harmony,H5:false,MP:false}
  const active=[true]
  return source.match(/<script setup[^>]*>([\s\S]*?)<\/script>/)[1].split('\n').filter(line=>{
    const mode=line.trim().match(/^\/\/ #(ifdef|ifndef) (.+)$/)
    if(mode){
      const value=mode[2].split('&&').every(key=>flags[key.trim()]===true)
      active.push(active.at(-1)&&(mode[1]==='ifdef'?value:!value))
      return false
    }
    if(line.trim()==='// #endif'){active.pop();return false}
    return active.at(-1)
  }).join('\n')
}

function device({harmony=true,master=true,selected=false,glassOn=false}={}){
  const mounts=[],unmounts=[],pending=[]
  const ref=value=>({value})
  const computed=fn=>({get value(){return fn()}})
  const enabled=ref(selected),glass=ref(glassOn)
  const registered=[]
  let paints=0,unbinds=0
  const modules={
    vue:{ref,computed,inject:(_,fallback)=>fallback,getCurrentInstance:()=>({uid:1,proxy:{}}),
      onMounted:fn=>mounts.push(fn),onBeforeUnmount:fn=>unmounts.push(fn),watch(){}},
    '../action-keyboard':{},'../glass-switch-model':model,'../display-settings':{useControlGlass:()=>glass},
    '../system-insets':{systemInsetsKey:Symbol()},
    '../frame-scheduler':{createFrameScheduler(fn){registered.push(fn);return {schedule(){},cancel(){}}}},
    '../glass-binding':{bindGlass(_a,_b,on){if(!on)unbinds++;return 1}},
    '../native-glass-tracks':{
      openTrackCanvas(_id,_owner,callback){pending.push(callback)},
      trackAccent:()=>null, trackLight:()=>({step:()=>false,touch(){},release(){}}),
      paintSwitch(){paints++;return true}, // The bridge can report true with no presentable pixels.
    },
  }
  const exposed={}
  const layer='typeof showCanvas !== "undefined" ? showCanvas.value : painted.value'
  const position='typeof railPosition !== "undefined" ? railPosition.value : fraction.value'
  const script=scriptFor(harmony)+'\nexport const sample=()=>({ canvasVisible:'+layer+', position:'+position+
    ', optics:optics.value, zoom:zoom.value });\nexport {toggle,startTouch,moveTouch,finishTouch};'
  const transpiled=ts.transpileModule(script,{compilerOptions:tsOptions}).outputText
  Function('exports','require','defineProps','defineModel',transpiled)(exposed,key=>modules[key],
    ()=>({master}),()=>enabled)
  return {...exposed, enabled, glass, get paints(){return paints},get unbinds(){return unbinds}, pending,
    mount(){mounts.forEach(fn=>fn())},unmount(){unmounts.forEach(fn=>fn())},
    frame(){registered.forEach(fn=>fn())}}
}

test('Harmony master has the ordinary view in off/on and reduced-motion-safe conditions',()=>{
  for(const initiallyOn of [false,true]){
    const ui=device({selected:initiallyOn,glassOn:initiallyOn})
    ui.mount()
    assert.equal(ui.pending.length,0,'no readiness-only master canvas may take visual ownership')
    assert.equal(ui.sample().canvasVisible,false)
    assert.equal(ui.sample().position,Number(initiallyOn))
    ui.toggle()
    ui.glass.value=ui.enabled.value
    assert.equal(ui.sample().position,Number(!initiallyOn),'published focusable switch and thumb agree before animation')
    ui.frame()
    assert.equal(ui.sample().canvasVisible,false)
    assert.equal(ui.sample().zoom,1)
    assert.equal(ui.paints,0)
  }
})

test('Harmony master can drag and tap after re-entry without deferred paint or dual tracks',()=>{
  const previous=device({selected:true,glassOn:true})
  previous.mount()
  previous.toggle()
  previous.unmount()
  assert.equal(previous.pending.length,0,'there can be no pre-leave master canvas callback')
  const current=device()
  current.mount()
  const t={identifier:1,clientX:20,clientY:12}
  current.startTouch({touches:[t]})
  current.moveTouch({touches:[{...t,clientX:45}]})
  current.frame()
  assert.ok(current.sample().position>.5,'ordinary rail retains finger tracking')
  current.finishTouch({touches:[],changedTouches:[{...t,clientX:45}]})
  assert.equal(current.enabled.value,true)
  assert.equal(current.sample().position,1)
  assert.equal(current.sample().canvasVisible,false)
  assert.equal(current.paints,0)
})

test('Harmony ordinary and non-Harmony master retain exclusive canvas rendering',()=>{
  for(const [harmony,master] of [[true,false],[false,true]]){
    const ui=device({harmony,master,selected:true,glassOn:true})
    ui.mount()
    assert.equal(ui.pending.length,1)
    assert.equal(ui.sample().canvasVisible,false)
    ui.pending[0]({})
    ui.frame()
    assert.equal(ui.paints,1)
    assert.equal(ui.sample().canvasVisible,true)
    ui.unmount()
    ui.pending[0]({})
    ui.frame()
    assert.equal(ui.paints,1,'disposed ordinary context cannot be reattached')
  }
})
