// Exercise the actual APP && VUE3-VAPOR branch in an isolated Vue test host.
// The slider events, selector and bindGlass result are simulated. These
// images verify the template and CPU renderer, never a device compositor.
// [--switch | --checkbox | --circle] --canvas [--harmony] --compare
// --taps [--harmony] compares short switch taps and a mid-flight reversal.
// Without a component flag, test RangeSlider. The comparison requires the
// official preview (preview-glass-reference) and uses the same clock on both sides.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { parse, compileScript } from '@vue/compiler-sfc'
import ts from 'typescript'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'

const here = import.meta.dirname
const require = createRequire(import.meta.url)
const taps=process.argv.includes('--taps')
const toggle=taps || process.argv.includes('--switch')
const circle=process.argv.includes('--circle')
const check=circle || process.argv.includes('--checkbox')
const kind=toggle?'switch':circle?'checkbox-circle':check?'checkbox':'range-slider'
const pixels=taps || process.argv.includes('--canvas')
const harmony = pixels && process.argv.includes('--harmony')
const out = resolve(here, '../artifacts/glass-controls',pixels?kind+(taps?'-taps':'')+(harmony?'-harmony':'-canvas'):toggle?'switch-layout':check?kind+'-layout':'range-layout')
const core = resolve(here, '../packages/mobile-core/src')
mkdirSync(out,{recursive:true})
const read = file => {
  const code = readFileSync(resolve(core,file),'utf8')
  return harmony ? code.replace(/\/\/ #ifndef APP-HARMONY[\s\S]*?\/\/ #endif/g,'')
    : code.replace(/\/\/ #ifdef APP-HARMONY[\s\S]*?\/\/ #endif/g,'')
}
const file = check?'components/MobileCheckbox.vue':toggle?'components/MobileGlassSwitch.vue':'components/MobileGlassSlider.vue'
const source = read(file)
  .replace(/<!-- #ifndef APP && VUE3-VAPOR -->[\s\S]*?<\/template>/g,'</template>')
  .replace(/\/\* #ifndef APP \*\/[\s\S]*?\/\* #ifdef APP && VUE3-VAPOR \*\//g,'')
  .replace(/\/\/ #ifdef H5[\s\S]*?\/\/ #endif/g,'')
  .replace(/<!-- #ifdef H5 -->[\s\S]*?<!-- #endif -->/g,'')
  .replace(/\/\* #ifdef H5 \*\/[\s\S]*?\/\* #endif \*\//g,'')
  .replace(/\/\* #ifndef APP && VUE3-VAPOR \*\/[\s\S]*?\/\* #endif \*\//g,'')
const {descriptor} = parse(source,{filename:file})
const compiled = compileScript(descriptor,{ id:'native-slider-sample',inlineTemplate:true,
  templateOptions:{ compilerOptions:{isCustomElement:tag=>tag==='view'||tag==='slider'} }})
const compile = code => ts.transpileModule(code, {compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022
}}).outputText
const modules = Object.fromEntries(['glass-slider-model','glass-switch-model','frame-scheduler']
  .map(id=>[id,compile(read(id+'.ts'))]))
{
  for (const file of ['native-glass-tracks','glass-track-raster','glass-track-optics','vendor/liquid-glass/controls/glass/physics','vendor/liquid-glass/controls/glass/tokens']) {
    modules[file.split('/').pop()] = compile(read(file+'.ts'))
  }
}
modules.component=compile(compiled.content)
const browser=await chromium.launch(process.env.GLASS_CHROME?{channel:'chrome'}:{})
async function compare(p,dark) {
  const theme=dark?'dark':'light'
  const ref=await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,
    colorScheme:theme,deviceScaleFactor:harmony?2:1})
  try {
    await ref.clock.install()
    await ref.goto('http://127.0.0.1:18780/#'+(check?'checkbox':kind),{waitUntil:'domcontentloaded'})
    const lens=ref.frameLocator('#left').locator('#root canvas').nth(circle?1:0)
    await lens.waitFor({state:'visible'})
    await ref.waitForTimeout(650)
    await ref.clock.pauseAt(new Date(await ref.evaluate(()=>Date.now())+1200))
    await ref.clock.runFor(1600)
    const session=await ref.context().newCDPSession(ref)
    const rect=await lens.locator('..').boundingBox()
    const track=await p.locator(toggle?'.glass-setting__track':check?'.mobile-checkbox__native-host':'.glass-native-range').boundingBox()
    assert.ok(Math.abs(track.width-rect.width)<.2,JSON.stringify({track,rect}))
    const actions=taps ? [
      ['instant','touchStart',12,0,false],
      ['short','touchStart',-12,48,true],
      ['out','touchStart',12,32,false],
      ['reverse','touchStart',-12,16,true],
    ] : check?[['press','touchStart',0],['release','touchEnd',null]]:
      toggle?[['press','touchStart',12],['move','touchMove',-8],['release','touchEnd',null]]:
      [['press','touchStart',-.1*track.width],['move','touchMove',.3*track.width],['release','touchEnd',null]]
    const results=[]
    async function contact(phase,action,dx){
      await session.send('Input.dispatchTouchEvent',{type:action,touchPoints:action==='touchEnd'?[]:
        [{x:rect.x+rect.width/2+dx,y:rect.y+rect.height/2,id:1}]})
      await p.evaluate(({action,phase,check,toggle,x,y})=>{
        const node=document.querySelector(check?'.mobile-checkbox':toggle?'.glass-setting__rail':'slider')
        const touch=new Touch({target:node,identifier:1,clientX:x,clientY:y})
        node.dispatchEvent(new TouchEvent(action.toLowerCase(),{bubbles:true,touches:phase==='release'?[]:[touch]}))
        // System callbacks remain the only source of user values.
        if(check && phase==='release') node.click()
        if(!check && !toggle && phase!=='press')host.set(phase==='move'?'changing':'change',80)
      },{action,phase,check,toggle,x:track.x+track.width/2+(dx??0),y:track.y+track.height/2})
    }
    const advance=ms=>Promise.all([ref,p].map(page=>page.clock.runFor(ms)))
    for(const [phase,action,dx,hold,expected] of actions){
      await contact(phase,action,dx)
      if(taps){
        if(hold)await advance(hold)
        await contact('release','touchEnd',dx)
      }
      let cursor=0
      const times=taps ? (phase==='out'?[16,32,64,96]:[16,32,64,96,128,160,224,288,384,544,768,1024]) : [16,48,96,160,256,400,768]
      for(const ms of times){
        await advance(ms-cursor)
        cursor=ms
        const pair=[await lens.evaluate(c=>c.toDataURL()), await p.locator('canvas').evaluate(c=>c.toDataURL())]
        const id=theme+'-'+phase+'-'+ms
        for(const [side,url] of pair.entries())writeFileSync(resolve(out,id+'-'+side+'.png'),Buffer.from(url.split(',')[1],'base64'))
        const result=await p.evaluate(async urls=>{
          const [a,b]=await Promise.all(urls.map(async src=>{
            const i=new Image()
            i.src=src
            await i.decode()
            const c=document.createElement('canvas')
            c.width=i.width;c.height=i.height
            const ctx=c.getContext('2d')
            ctx.drawImage(i,0,0)
            return ctx.getImageData(0,0,i.width,i.height)
          }))
          if(a.width!==b.width||a.height!==b.height)throw Error('Different lens resolution')
          let sum=0, max=0, n=0, union=0, same=0
          for(let j=0;j<a.data.length;j+=4){
            const first=a.data[j+3]/255,second=b.data[j+3]/255
            if(!first&&!second)continue
            n++
            if(first>=.5||second>=.5)union++
            if(first>=.5&&second>=.5)same++
            for(let k=0;k<4;k++){
              const err=k===3 ? Math.abs(first-second)*255 : Math.abs(a.data[j+k]*first-b.data[j+k]*second)
              sum+=err;max=Math.max(max,err)
            }
          }
          return {mean:sum/(n*4),max,overlap:same/union}
        },pair)
        results.push({id,...result})
      }
      if(taps){
        assert.equal(await p.evaluate(()=>host.value.value),expected,phase)
        assert.equal(await lens.evaluate(c=>c.closest('[role=switch]').getAttribute('aria-checked')),String(expected),phase)
        if (phase!=='out') await advance(832)
      }
    }
    writeFileSync(resolve(out,theme+'-paired.json'),JSON.stringify(results,null,2))
    console.log('compare',theme,'worst mean',Math.max(...results.map(r=>r.mean)),'minimum overlap',Math.min(...results.map(r=>r.overlap)))
    assert.equal(results.length,taps?40:actions.length*7)
    // Average absolute premultiplied channel error over painted pixels,
    // plus intersection over union for pixels with >= 50% coverage.
    // A quarter-pixel rounding regression in the switch's two fills can
    // still pass the more permissive thresholds for the other controls.
    for(const frame of results) {
      const ok = toggle ? frame.mean<=.65 && frame.overlap>=.995 : frame.mean<=2 && frame.overlap>=.97
      assert.ok(ok,JSON.stringify(frame))
    }
    assert.equal(await p.evaluate(()=>host.value.value),check?circle:toggle?taps:80)
  } finally { await ref.close() }
}

async function exerciseCheck(p,dark,width) {
  const row=p.locator('.mobile-checkbox')
  const canvas=p.locator('canvas')
  const sample=()=>canvas.evaluate(c=>c.toDataURL())
  const visible=()=>canvas.evaluate(c=>getComputedStyle(c).opacity==='1')
  const initial=!circle
  await p.clock.runFor(160)
  assert.equal(await visible(),pixels)
  if (pixels && process.argv.includes('--compare')) {
    await compare(p,dark)
    await p.evaluate(v=>{host.value.value=v},initial)
    await p.clock.runFor(1600)
  }
  const box=await p.locator('.mobile-checkbox__native-host').boundingBox()
  assert.equal(box.width,22)
  const touch=(event,ids)=>row.evaluate((node,{event,ids,x,y})=>node.dispatchEvent(new TouchEvent(event,{
    bubbles:true,touches:ids.map(identifier=>new Touch({target:node,identifier,clientX:x,clientY:y}))
  })),{event,ids,x:box.x+11,y:box.y+11})
  const before=await sample()
  await touch('touchstart',[1])
  await p.clock.runFor(1024)
  const held=await sample()
  assert.equal(held!==before,pixels)
  await touch('touchstart',[2,1])
  await touch('touchend',[1])
  await p.clock.runFor(640)
  assert.ok(await sample()===held)
  await touch('touchcancel',[])
  await p.clock.runFor(1600)
  assert.equal(await p.evaluate(()=>host.value.value),initial)
  const afterCancel=await sample()
  if (afterCancel!==before) {
    for(const [i,url] of [before,afterCancel].entries())writeFileSync(resolve(out,width+'-cancel-'+i+'.png'),Buffer.from(url.split(',')[1],'base64'))
  }
  assert.ok(afterCancel===before)
  await row.evaluate(el=>el.click())
  await p.clock.runFor(96)
  const progress=await sample()
  await p.clock.runFor(1280)
  assert.equal(await p.evaluate(()=>host.value.value),!initial)
  if (pixels) assert.ok(progress!==before && progress!==await sample())
  await p.screenshot({path:resolve(out,width+'-changed.png'),clip:{x:0,y:0,width,height:92}})
  await p.evaluate(()=>{host.disabled.value=true})
  await row.evaluate(el=>el.click())
  await p.clock.runFor(160)
  assert.equal(await p.evaluate(()=>host.value.value),!initial)
  await p.evaluate(()=>{host.glass.value=false})
  await p.clock.runFor(160)
  assert.equal(await canvas.count(),0)
  await p.evaluate(()=>{host.disabled.value=false;host.glass.value=true;host.mode=0})
  await p.clock.runFor(160)
  assert.equal(await visible(),pixels)
  if (pixels) {
    await canvas.evaluate(c=>{const ctx=c.getContext('2d');ctx.roundRect=undefined;ctx.setLineDash=undefined})
    await row.evaluate(el=>el.click())
    await p.clock.runFor(48)
    const fixed=await sample()
    await p.clock.runFor(384)
    assert.ok(await visible() && fixed===await sample())
    // Exercise the sizes used by login, privacy and settings. Remount
    // the canvas for each simulated host's new backing dimensions.
    for (const size of [18,20,22]) {
      await p.evaluate(async size=>{
        host.glass.value=false
        await Vue.nextTick()
        host.style.value={indicatorSize:size+'px',checkedColor:'var(--lake)'}
        host.value.value=true
        host.insets.value={...host.insets.value,'--lake':'#0f6b5b'}
        host.glass.value=true
      },size)
      await p.clock.runFor(192)
      const bounds=await p.locator('.mobile-checkbox__native-host').boundingBox()
      assert.equal(bounds.width,size)
      assert.ok(await visible())
      const capture=async()=>{
        const pic=await sample()
        const rect=await canvas.boundingBox()
        assert.ok(Math.abs(rect.x+size*.9-(bounds.x+size/2))<.05)
        assert.ok(Math.abs(rect.y+size*.9-(bounds.y+size/2))<.05)
        return pic
      }
      const first=await capture()
      await p.evaluate(()=>{host.style.value.checkedColor='#0f6b5b'})
      await p.clock.runFor(192)
      assert.ok(first===await capture(),'a palette reference must match a literal color')
      await p.evaluate(()=>{host.style.value.checkedColor='var(--lake)';host.insets.value={...host.insets.value,'--lake':'#79ceb8'}})
      await p.clock.runFor(192)
      assert.ok(first!==await capture(),'palette replacement must repaint')
      await p.screenshot({path:resolve(out,width+'-brand-'+size+'.png'),clip:{x:0,y:0,width,height:92}})
    }
    await canvas.evaluate(c=>{c.getContext('2d').getImageData=()=>{throw Error('no readback')}})
    await row.evaluate(el=>el.click())
    await p.clock.runFor(96)
    assert.equal(await visible(),false)
    assert.equal(await p.locator('.mobile-checkbox__native-indicator').evaluate(el=>getComputedStyle(el).opacity),'1')
  }
  await p.evaluate(()=>host.app.unmount())
  console.log('PASS simulated',kind,width,'cancel, multi-touch, activation, disabled, fallback')
}

async function exerciseRange(p,dark,width) {
  const canvas=p.locator('canvas')
  const ready=()=>canvas.evaluate(c=>getComputedStyle(c).opacity==='1')
  assert.ok(await ready())
  await p.clock.runFor(1600)
  if (process.argv.includes('--compare')) {
    await compare(p,dark)
    assert.deepEqual(await p.evaluate(()=>host.saved),[80])
    await p.evaluate(()=>{host.value.value=40;host.saved=[]})
    await p.clock.runFor(1600)
  }
  await p.evaluate(()=>{host.touch('touchstart',[2]);host.set('changing',0)})
  await p.clock.runFor(1280)
  await p.screenshot({path:resolve(out,width+'-left.png'),clip:{x:0,y:0,width,height:92}})
  await p.evaluate(()=>host.set('changing',100))
  await p.clock.runFor(1280)
  await p.screenshot({path:resolve(out,width+'-right.png'),clip:{x:0,y:0,width,height:92}})
  assert.deepEqual(await p.evaluate(()=>host.saved),[])
  await p.evaluate(()=>{host.set('change',100);host.touch('touchend',[])})
  await p.clock.runFor(1600)
  assert.deepEqual(await p.evaluate(()=>host.saved),[100])
  assert.equal(await p.evaluate(()=>host.log.some(l=>l.enabled)),false)
  await p.evaluate(()=>{host.glass.value=false})
  await p.clock.runFor(160)
  assert.equal(await canvas.count(),0)
  assert.equal(await p.locator('slider').evaluate(el=>getComputedStyle(el).opacity),'1')
  await p.evaluate(()=>{host.glass.value=true})
  await p.clock.runFor(192)
  assert.ok(await ready())
  await canvas.evaluate(c=>{c.getContext('2d').putImageData=()=>{throw Error('no write')}})
  await p.evaluate(()=>{host.touch('touchstart',[1]);host.set('changing',75)})
  await p.clock.runFor(160)
  assert.equal(await ready(),false)
  await p.evaluate(()=>{host.set('change',75);host.touch('touchend',[])})
  await p.clock.runFor(1600)
  assert.deepEqual(await p.evaluate(()=>host.saved),[100,75])
  await p.evaluate(()=>host.app.unmount())
  console.log('PASS simulated range',width,'limits, commit, glass toggle, fallback')
}

const reports=[]
try {
  for (const width of [320,393]) {
    const p=await browser.newPage({viewport:{width,height:300},hasTouch:true})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.clock.install()
    await p.setContent('<main id="app"></main>')
    await p.addScriptTag({path:require.resolve('vue/dist/vue.global.prod.js')})
    const dark=width===320
    await p.addStyleTag({content:`
      body{margin:0;padding:20px;background:${dark?'#121315':'#f1f1f3'};--mobile-workspace-accent:#3291ff;--mobile-workspace-line:#909098;--mobile-workspace-ink:${dark?'white':'#171717'};--mobile-glass-track:${dark?'#34353b':'#c6c5c9'}}
      view,slider{display:flex;flex-direction:column;box-sizing:border-box}
      slider{display:block;height:36px;background:#777}
      ${descriptor.styles[0].content}`})
    await p.evaluate(({files,toggle,pixels,harmony,dark,check,circle})=>{
      const vue=window.Vue
      const value=vue.ref(check?!circle:toggle?true:40),glass=vue.ref(true),insets=vue.shallowRef({}), disabled=vue.ref(false)
      const style=vue.ref({indicatorSize:'22px',checkedColor:''})
      const host=window.host={style,log:[],saved:[],mode:1,widthReady:false,value,disabled,glass,insets}
      const systemInsetsKey = Symbol('palette')
      insets.value={'--mobile-workspace-accent':'#3291ff','--mobile-glass-track':dark?'#34353b':'#c6c5c9'}
      const stub={__esModule:true,default:{render:()=>null}}
      const mocks={vue,'MobileCheckMark.vue':stub,'MobileIcon.vue':stub,'action-keyboard':{activateActionKey(){},preventActionKey(){}}, 'display-settings':{useControlGlass:()=>glass},
        'system-insets':{systemInsetsKey,useSystemInsets:()=>insets},
        'glass-binding':{bindGlass:(rail,lens,enabled)=>{
          host.log.push({rail,lens,enabled,mode:host.mode,attached:!!document.getElementById(lens)})
          return host.mode
        }}}
      window.uni={getElementById:id=>document.getElementById(id),createSelectorQuery(){
        return {in(){return this},select(key){this.key=key;return this},
          boundingClientRect(fn){this.fn=fn;return this},exec(){
            this.fn({width:host.widthReady?document.querySelector(this.key).clientWidth:0})
          }}
      }}
      function load(path){
        const id=path.split('/').pop()
        if(mocks[id])return mocks[id]
        if(!files[id])throw Error('Unknown import '+id)
        const api={}
        Function('exports','require',files[id])(api,load)
        return mocks[id]=api
      }
      const component=load('component').default
      host.app=vue.createApp({render:()=>vue.h(component,{
        ...(check?{shape:circle?'circle':'square',...style.value}:{label:'音量'}),modelValue:value.value,disabled:disabled.value,
        'onUpdate:modelValue':v=>{value.value=v},onChange:v=>host.saved.push(v)
      })})
      if(pixels)window.uni.createCanvasContextAsync=({id,success})=>{
        const canvas=document.getElementById(id)
        if(harmony){
          canvas.width=Math.round(canvas.getBoundingClientRect().width*2)
          canvas.height=Math.round(canvas.getBoundingClientRect().height*2)
        }
        // Pin a single CPU backing store. Chrome otherwise switches from GPU
        // to CPU on repeated readback, changing edge rounding during a cancel.
        canvas.getContext('2d',{willReadFrequently:true})
        success(canvas)
      }
      host.app.provide(systemInsetsKey,insets)
      host.app.provide('mobile-glass-controls',true)
      host.app.mount('#app')
      host.touch=(name,ids)=>document.querySelector('slider').dispatchEvent(new TouchEvent(name,{
        bubbles:true,touches:ids.map(identifier=>new Touch({identifier,target:document.querySelector('slider')}))
      }))
      host.set=(name,value)=>document.querySelector('slider').dispatchEvent(new CustomEvent(name,{detail:{value}}))
    },{files:modules,toggle,pixels,harmony,dark,check,circle})
    await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+1100))
    if (toggle) {
      const touch=(event,contacts)=>p.evaluate(([event,contacts])=>{
        const rail=document.querySelector('.glass-setting__rail')
        rail.dispatchEvent(new TouchEvent(event,{bubbles:true,touches:contacts.map(([identifier,clientX,clientY])=>
          new Touch({identifier,target:rail,clientX,clientY}))}))
      },[event,contacts])
      const start=()=>touch('touchstart',[[1,50,30]])
      const read=async name=>{
        const item=await p.evaluate(()=>{
          const thumb=document.querySelector('.glass-setting__thumb')
          const t=thumb.getBoundingClientRect(),r=thumb.parentElement.getBoundingClientRect()
          return {on:host.value.value,width:t.width,height:t.height,center:t.x+t.width/2-r.x,dy:t.y+t.height/2-r.y-r.height/2}
        })
        assert.ok(Math.abs(item.dy)<.05)
        reports.push({viewport:width,name,...item})
        await p.screenshot({path:resolve(out,width+'-'+name+'.png'),clip:{x:0,y:0,width,height:92}})
        return item
      }
      const painted=async()=>{
        return p.evaluate(()=>{
          const canvas=document.querySelector('.glass-setting__canvas')
          const track=document.querySelector('.glass-setting__track')
          const a=canvas.getBoundingClientRect(),b=track.getBoundingClientRect()
          return {ready:getComputedStyle(canvas).opacity==='1' && getComputedStyle(track).opacity==='0',
            dx:a.x+a.width/2-b.x-b.width/2,dy:a.y+a.height/3-b.y-b.height/2,
            src:canvas.toDataURL(),width:canvas.width,height:canvas.height}
        })
      }
      const initial=await painted()
      assert.equal(initial.ready,pixels)
      if(pixels) {
        assert.ok(Math.abs(initial.dx)<.1 && Math.abs(initial.dy)<.1)
        assert.equal(initial.width,harmony?240:120)
        assert.equal(initial.height,harmony?224:112)
      }
      if(taps || (pixels && process.argv.includes('--compare'))) {
        await compare(p,dark)
        await p.evaluate(()=>{host.value.value=true})
        await p.clock.runFor(1600)
      }
      if (pixels) {
        const box=await p.locator('.glass-setting__thumb').boundingBox()
        const heldAt=async dx=>{
          const x=box.x+box.width/2+dx,y=box.y+box.height/2
          await touch('touchstart',[[1,x,y]])
          await p.clock.runFor(1248)
          const before=(await painted()).src
          await touch('touchmove',[[1,x+2,y+1]])
          await p.clock.runFor(160)
          assert.equal((await painted()).src===before,true,'the highlight must stay on its first contact')
          await touch('touchcancel',[])
          await p.clock.runFor(1600)
          return before
        }
        assert.ok(await heldAt(-12)!==await heldAt(12),'opposite contacts must produce distinct highlights')
      }
      const on=await read('on')
      await start()
      await p.clock.runFor(1280)
      const hold=await read('hold')
      if(pixels){
        const held=await painted()
        assert.notEqual(held.src,initial.src)
        writeFileSync(resolve(out,width+'-lens.png'),Buffer.from(held.src.split(',')[1],'base64'))
      }
      assert.ok(Math.abs(hold.width/on.width-1.55)<.001)
      await touch('touchmove',[[2,65,30],[1,39,30]])
      await touch('touchend',[[1,39,30]])
      await p.clock.runFor(432)
      const half=await read('drag')
      assert.ok(half.on && Math.abs(half.center-32)<.15)
      await touch('touchcancel',[])
      await p.clock.runFor(1600)
      assert.deepEqual(await read('cancel'),on)
      await start()
      await touch('touchmove',[[1,50,49]])
      await touch('touchend',[])
      await p.clock.runFor(640)
      assert.equal(await p.evaluate(()=>host.value.value),true)
      await start()
      await touch('touchend',[])
      await p.clock.runFor(96)
      const tap=await read('tap')
      assert.ok(!tap.on && tap.width>on.width && tap.center<on.center)
      await p.clock.runFor(1600)
      const off=await read('off')
      assert.equal(off.width,on.width)
      assert.ok(off.center<half.center)
      await start()
      await p.clock.runFor(192)
      await p.evaluate(()=>{host.disabled.value=true})
      await p.clock.runFor(1600)
      assert.deepEqual(await read('disabled'),off)
      await p.evaluate(()=>{host.disabled.value=false;host.mode=0})
      await start()
      await p.clock.runFor(400)
      const reduced=await read('reduced')
      assert.deepEqual(reduced,off)
      if (pixels) {
        // The fallback thumb is hidden when Canvas paints. Measure the actual
        // pixels too, including the first contact after motion is disabled.
        const white=await p.locator('.glass-setting__canvas').evaluate(canvas=>{
          const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
          let n=0
          for(let i=0;i<data.length;i+=4)if(data[i]>210 && data[i+1]>210 && data[i+2]>210 && data[i+3]>220)n++
          return n/(canvas.width/120)**2
        })
        assert.ok(white>600 && white<930,'reduced switch white area '+white)
      }
      await touch('touchend',[])
      await p.clock.runFor(250)
      assert.deepEqual(await read('reduced-on'),on)
      assert.equal(await p.evaluate(()=>host.log.at(-1).enabled),false,'reduced motion must immediately release the native effect')
      if(pixels){
        assert.equal(await p.evaluate(()=>host.log.some(v=>v.enabled)),false,'no double shader')
        await p.evaluate(()=>{host.mode=1; host.insets.value={...host.insets.value,'--mobile-workspace-accent':'#127464'}})
        await p.clock.runFor(300)
        const recolored=await painted()
        assert.notEqual(recolored.src,initial.src)
        await p.evaluate(()=>{document.querySelector('canvas').getContext('2d').getImageData=()=>{throw Error('no readback')}})
        await start()
        await p.clock.runFor(160)
        assert.equal((await painted()).ready,false,'surface failure must restore the touchable view')
        await touch('touchcancel',[])
        await p.clock.runFor(1280)
      }
      await p.evaluate(()=>{host.mode=1})
      await start()
      await p.clock.runFor(128)
      await p.evaluate(()=>host.app.unmount())
      const log=await p.evaluate(()=>host.log)
      assert.ok(log.some(v=>v.enabled && v.attached))
      assert.equal(log.at(-1).enabled,false,'release native effect on unmount')
      assert.deepEqual(errors,[])
      console.log('PASS simulated switch',width,on.width,hold.width,half.center,log.length)
      await p.close()
      continue
    }
    if (check) {
      await exerciseCheck(p,dark,width)
      assert.deepEqual(errors,[])
      await p.close()
      continue
    }
    const input = p.locator('slider')
    assert.equal(await input.count(),1)
    const opacity = () => input.evaluate(e=>Number(getComputedStyle(e).opacity))
    assert.equal(await opacity(),1,'system control stays visible without measured width')
    if (pixels) await p.addStyleTag({content:'.glass-native-range{width:289px;margin:0}'})
    await p.evaluate(()=>{host.widthReady=true;host.insets.value={...host.insets.value}})
    await p.clock.runFor(64)
    assert.equal(await opacity(),0)
    if (pixels) {
      await exerciseRange(p,dark,width)
      assert.deepEqual(errors,[])
      await p.close()
      continue
    }
    const inspect=async name=>{
      const item=await p.evaluate(()=>{
        const el=document.querySelector('.glass-native-range__lens')
        const b=el.getBoundingClientRect()
        const rail=document.querySelector('.glass-native-range').getBoundingClientRect()
        return {value:host.value.value,saved:host.saved.slice(),w:b.width,h:b.height,
          center:b.x+b.width/2-rail.x,rail:rail.width,dy:b.y+b.height/2-rail.y-rail.height/2,
          material:getComputedStyle(el).backgroundColor}
      })
      reports.push({width,name,...item})
      assert.ok(Math.abs(item.dy)<.05)
      assert.ok(item.center>0 && item.center<item.rail)
      await p.screenshot({path:resolve(out,width+'-'+name+'.png'),clip:{x:0,y:0,width,height:92}})
      return item
    }
    const rest=await inspect('rest')
    assert.equal(rest.w,49.5)
    assert.equal(rest.h,25.5)
    await p.evaluate(()=>host.touch('touchstart',[5]))
    await p.clock.runFor(1408)
    const hold=await inspect('held')
    assert.ok(Math.abs(hold.w-91.875)<.05)
    assert.equal(hold.h,45)
    assert.ok(Math.abs(rest.center-hold.center-8.25)<.05)
    await p.evaluate(()=>{host.touch('touchstart',[5,9]);host.touch('touchend',[5]);host.set('changing',83)})
    await p.clock.runFor(160)
    const drag=await inspect('drag')
    assert.equal(drag.value,83)
    assert.ok(drag.w>90 && drag.center>hold.center)
    assert.deepEqual(drag.saved,[])
    await p.evaluate(()=>{host.set('change',83);host.touch('touchend',[])})
    await p.clock.runFor(1600)
    const released=await inspect('released')
    assert.equal(released.w,rest.w)
    assert.deepEqual(released.saved,[83])
    assert.deepEqual(await p.evaluate(()=>host.log.map(e=>e.enabled)),[true,false])
    await p.evaluate(()=>{host.mode=0;host.touch('touchstart',[2])})
    await p.clock.runFor(192)
    assert.equal((await inspect('reduced')).w,rest.w)
    await p.evaluate(()=>{host.touch('touchcancel',[]);host.glass.value=false})
    await p.clock.runFor(80)
    assert.equal(await opacity(),1)
    await p.evaluate(()=>{host.mode=1;host.glass.value=true})
    await p.clock.runFor(80)
    await p.evaluate(()=>host.touch('touchstart',[3]))
    await p.clock.runFor(96)
    await p.evaluate(()=>host.app.unmount())
    await p.clock.runFor(200)
    assert.equal(await p.evaluate(()=>host.log.at(-1).enabled),false)
    assert.deepEqual(errors,[])
    console.log('PASS simulated native material',width,rest.w,hold.w,drag.value,released.saved)
    await p.close()
  }
}finally{
  writeFileSync(resolve(out,'measurements.json'),JSON.stringify(reports,null,2))
  await browser.close()
}
