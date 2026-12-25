// Exercise the real APP component and canvas in Chrome. No device or backend is used.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { parse, compileScript } from '@vue/compiler-sfc'
import ts from 'typescript'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'

const require=createRequire(import.meta.url)
const core=resolve(import.meta.dirname,'../packages/mobile-core/src')
const harmony=process.argv.includes('--harmony')
const scale=harmony?2:1
const out=resolve(import.meta.dirname,'../artifacts/glass-controls/slide-flow',scale+'x')
mkdirSync(out,{recursive:true})
function native(file) {
  const stack=[true]
  return readFileSync(resolve(core,file),'utf8').split(/\r?\n/).filter(line=>{
    const directive=line.match(/(?:\/\/|<!--|\/\*)\s*#(ifndef|ifdef|endif)\s*([A-Z0-9-]*)/)
    if(!directive)return stack.at(-1)
    const [,op,target]=directive
    const enabled=target==='APP'||target==='APP-HARMONY'&&harmony
    if(op==='endif') stack.pop()
    else stack.push(stack.at(-1) && (op==='ifdef'?enabled:!enabled))
    return false
  }).join('\n')
}
const compile=code=>ts.transpileModule(code,{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022
}}).outputText
const files={}
for(const name of ['native-glass-slide','native-slide-paint','glass-slide-model','native-glass-tracks','glass-track-raster',
  'glass-track-optics','glass-slider-model','glass-switch-model','frame-scheduler',
  'vendor/liquid-glass/controls/glass/physics','vendor/liquid-glass/controls/glass/tokens']) {
  files[name.split('/').pop()]=compile(native(name+'.ts'))
}
const filename='components/MobileSlideConfirm.vue'
const {descriptor}=parse(native(filename),{filename})
files.slide=compile(compileScript(descriptor,{id:'slide',inlineTemplate:true,
  templateOptions:{compilerOptions:{isCustomElement:tag=>['view','text'].includes(tag)}}}).content)
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const results=[]
async function check(theme) {
  const p=await browser.newPage({hasTouch:true,viewport:{width:380,height:420},deviceScaleFactor:scale,colorScheme:theme})
  const errors=[]
  p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  try {
    const instant=new Date('2026-01-01T12:00:00Z')
    await p.clock.install({time:instant})
    await p.clock.pauseAt(new Date(+instant+1500))
    await p.addScriptTag({path:require.resolve('vue/dist/vue.global.prod.js')})
    const color=theme==='dark'?'#121315':'#f1f1f3'
    await p.addStyleTag({content:descriptor.styles[0].content+' body{margin:0;background:'+color+'}view{display:block;box-sizing:border-box}main{width:256px;margin:72px auto} .slide-confirm__track{display:flex}'})
    await p.evaluate(({files,scale,color,theme})=>{
      const vue=window.Vue,systemInsetsKey=Symbol()
      const host=window.host={hide:[],show:[],enabled:vue.ref(true),missing:false,writes:0,calls:0,
        props:vue.reactive({trackId:'trial',label:'Send',idleLabel:'Send',busy:false,done:false,disabled:false,
          size:'xl',pendingLabel:'Sending',successLabel:'Sent',fill:true,direct:false})}
      const mocks={vue,'system-insets':{systemInsetsKey},
        'uni-app':{onHide:f=>host.hide.push(f),onShow:f=>host.show.push(f)},
        'glass-binding':{bindGlass:()=>host.reduced?0:1},
        'display-settings':{useControlGlass:()=>host.enabled},
        'action-keyboard':{preventActionKey:()=>{},activateActionKey:()=>{}},
        'MobileConfirmDialog.vue':{__esModule:true,default:{props:['modelValue'],render(){return this.modelValue?vue.h('div','Dialog'):null}}},
        'MobileCheckMark.vue':{__esModule:true,default:{render(){return null}}},
        'MobileIcon.vue':{__esModule:true,default:{render(){return null}}},
      }
      function load(name){
        const id=name.split('/').pop()
        if(mocks[id])return mocks[id]
        if(!files[id])throw Error('Unknown module '+id)
        const api={}
        Function('exports','require',files[id])(api,load)
        return mocks[id]=api
      }
      window.uni={getElementById:id=>document.getElementById(id),createCanvasContextAsync({id,success,fail}){
        if(host.missing)return fail()
        const c=document.getElementById(id)
        const size=()=>{
          if(c.width!==c.offsetWidth*scale)c.width=c.offsetWidth*scale
          if(c.height!==c.offsetHeight*scale)c.height=c.offsetHeight*scale
        }
        size()
        if(scale===2)new MutationObserver(size).observe(c,{attributes:true,attributeFilter:['style']})
        const ctx=c.getContext('2d',{willReadFrequently:true})
        const put=ctx.putImageData.bind(ctx)
        ctx.putImageData=(...args)=>{host.writes++;return put(...args)}
        success(c)
      }}
      const colors=host.colors=vue.ref({'--mobile-workspace-surface':color,'--mobile-workspace-accent':'#3291ff',
        '--mobile-glass-track':theme==='dark'?'#34353b':'#c6c5c9','--mobile-window-height':'420px'})
      host.app=vue.createApp({render:()=>vue.h(load('slide').default,{...host.props,onConfirm(){host.calls++;host.props.busy=true}})})
      host.app.provide(systemInsetsKey,colors)
      host.app.mount(document.body.appendChild(document.createElement('main')))
      host.touch=(type,distance,id)=>{
        const target=document.querySelector('#trial'),r=target.getBoundingClientRect()
        const point={clientX:r.left+r.height/2+distance,clientY:r.top+r.height/2,identifier:id}
        const event=new Event('touch'+type,{bubbles:true})
        Object.assign(event,{touches:type==='end'||type==='cancel'?[]:type==='multi'?[point,point]:[point],changedTouches:[point]})
        target.dispatchEvent(event)
      }
    },{files,scale,color,theme})
    const advance=t=>p.clock.runFor(t)
    const touch=(type,x=0,id=2)=>p.evaluate(a=>host.touch(...a),[type,x,id])
    const writes=()=>p.evaluate(()=>host.writes)
    const calls=()=>p.evaluate(()=>host.calls)
    const props=patch=>p.evaluate(value=>Object.assign(host.props,value),patch)
    const canvas=p.locator('#trial canvas')
    const shot=async name=>{
      assert.equal(await canvas.evaluate(c=>getComputedStyle(c).opacity),'1',name+' canvas invisible')
      const stats=await canvas.evaluate(c=>{
        const ctx=c.getContext('2d')
        const data=ctx.getImageData(0,0,c.width,c.height).data
        let count=0,blue=0,white=0
        for(let i=0;i<data.length;i+=4) {
          if(data[i+3]>128)count++
          if(data[i+3]>128 && data[i+2]>data[i]+65)blue++
          if(data[i+3]>128 && data[i]>228 && data[i+1]>228 && data[i+2]>228)white++
        }
        return {count,blue,white}
      })
      assert.ok(stats.count>450*scale*scale,name+JSON.stringify(stats))
      results.push({name,theme,scale,...stats})
      await p.screenshot({path:resolve(out,theme+'-'+name+'.png'),clip:{x:0,y:0,width:380,height:240}})
      return stats
    }
    await advance(250)
    assert.ok(await writes()>0)
    const rest=await shot('rest')
    assert.equal(rest.blue,0)
    await touch('start')
    await advance(250)
    await shot('pressed')
    await touch('move',74)
    await advance(80)
    await shot('stretch')
    await advance(560)
    const held=await shot('held')
    assert.ok(held.blue>6000*scale*scale)
    assert.equal(await calls(),0)
    await touch('cancel')
    await advance(128)
    await shot('return')
    await advance(1450)
    await touch('start')
    await touch('move',160)
    await p.evaluate(()=>{
      const el=document.querySelector('#trial'),multi=new Event('touchmove',{bubbles:true})
      Object.assign(multi,{touches:[{identifier:2,clientX:350},{identifier:7,clientX:352}]})
      el.dispatchEvent(multi)
    })
    await touch('end',160)
    await advance(1100)
    assert.equal(await calls(),0)
    assert.equal((await shot('cancel')).blue,0)
    await touch('start')
    await touch('move',160)
    await advance(480)
    assert.equal(await calls(),0)
    await touch('end',160,9)
    await advance(1100)
    assert.equal(await calls(),0)
    await touch('start')
    await touch('move',160)
    await advance(480)
    await shot('end')
    assert.equal(await calls(),0)
    await touch('end',160)
    await advance(760)
    assert.equal(await calls(),1)
    await shot('pending')
    await touch('start')
    await touch('end',160)
    assert.equal(await calls(),1)
    await props({done:true,busy:false})
    await advance(1100)
    await shot('success')
    await props({done:false})
    await advance(2000)
    assert.equal((await shot('reopen')).blue,0)
    await props({size:'default',idleLabel:'滑动确认签收',pendingLabel:'正在签收',successLabel:'已签收'})
    await advance(300)
    await shot('signature')
    await touch('start')
    await touch('move',87)
    await advance(610)
    await shot('signature-held')
    await touch('cancel')
    await advance(1200)
    await props({disabled:true})
    await touch('start')
    await touch('end',204)
    assert.equal(await calls(),1)
    await props({disabled:false})
    await p.evaluate(()=>{host.reduced=true;host.show.forEach(f=>f())})
    await advance(90)
    const paused=await writes()
    await advance(500)
    assert.equal(await writes(),paused)
    await touch('start')
    await touch('move',100)
    await advance(48)
    await shot('reduced')
    const arrow=await canvas.evaluate(c=>{
      const {x,y}=c.getBoundingClientRect(),host=document.querySelector('#trial').getBoundingClientRect()
      const d=c.width/c.offsetWidth
      const data=c.getContext('2d').getImageData((host.left-x+126-8)*d,(host.top-y+26-8)*d,16*d,16*d).data
      let ink=0
      for(let i=0;i<data.length;i+=4)if(data[i+3]>200 && data[i]<80)ink++
      return ink
    })
    assert.ok(arrow>8*scale*scale,'reduced motion needs a visible chevron '+arrow)
    await touch('cancel')
    await advance(90)
    await p.evaluate(()=>{host.reduced=false;host.show.forEach(f=>f())})
    await touch('start')
    await touch('move',204)
    await p.evaluate(()=>host.hide.forEach(f=>f()))
    const hidden=await writes()
    await advance(500)
    assert.equal(await writes(),hidden)
    await p.evaluate(()=>host.show.forEach(f=>f()))
    await touch('end',204)
    assert.equal(await calls(),1)
    await props({direct:true})
    await touch('start')
    await touch('move',204)
    assert.equal(await calls(),2)
    await touch('end',204)
    assert.equal(await calls(),2)
    await props({busy:false,direct:false})
    await p.evaluate(()=>host.enabled.value=false)
    assert.equal(await canvas.count(),0)
    await p.evaluate(()=>{host.missing=true;host.enabled.value=true})
    await advance(100)
    assert.equal(await p.locator('.slide-confirm__thumb').count(),1)
    await advance(550)
    await p.locator('#trial').evaluate(el=>el.click())
    assert.equal(await p.getByText('Dialog').count(),1)
    assert.equal(await calls(),2)
    await p.evaluate(()=>host.app.unmount())
    const end=await writes()
    await advance(400)
    assert.equal(await writes(),end)
    assert.deepEqual(errors,[])
    console.log('PASS',theme,scale,'rest, press, drag, cancel, changed pointer, release, pending, success, reopen, reduced, hide, direct, fallback, unmount')
  }finally{await p.close()}
}
try{for(const theme of ['light','dark'])await check(theme)}
finally{writeFileSync(resolve(out,'results.json'),JSON.stringify(results,null,2));await browser.close()}
