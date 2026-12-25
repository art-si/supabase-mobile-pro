// Run against preview-glass-reference. The native Vue branch runs in a
// Canvas2D test host. Match option geometry before comparing lens outlines.
// Native text, platform compositing and real touch latency require a device.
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
// --no-ink simulates a host without measureText. It must keep the canvas
// under the native labels while retaining the same selection and timings.
const noInk=process.argv.includes('--no-ink')
const quick=process.argv.includes('--quick')
const out=resolve(import.meta.dirname,'../artifacts/glass-controls',process.env.GLASS_TABS_RUN || '.', 'tabs-'+(harmony?'harmony':'canvas')+(quick?'-basic':'')+(noInk?'-no-ink':''))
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
const examples=readFileSync(resolve(import.meta.dirname,'../packages/mobile-core/src/web-glass-react-demo.vue'),'utf8')
const exampleIcons=new Map([...examples.matchAll(/label:'([^']+)', icon:'([^']+)', glyph:'([^']+)'/g)].map(m=>[m[1],{icon:m[2],glyph:m[3]}]))
const files={icons:compile(native('icons.ts'))},css=[native('styles/icons.scss').match(/@font-face[^}]+}/)[0]]
for(const name of ['native-glass-glyph','glass-glyphs','native-glass-tab-ink','native-glass-tabs','glass-tab-model','glass-slider-model','glass-switch-model','frame-scheduler',
  'native-glass-tracks','glass-track-raster','glass-track-optics','vendor/liquid-glass/controls/glass/physics',
  'vendor/liquid-glass/controls/glass/tokens']) files[name.split('/').pop()]=compile(native(name+'.ts'))
for(const id of ['MobileSegmented','MobileAction','MobileDirectoryTabs','MobileAppearanceMode','MobileGlassIcon','MobileIcon']) {
  const filename='components/'+id+'.vue'
  const {descriptor}=parse(native(filename).replace('<image v-if=','<img v-if='),{filename})
  files[id+'.vue']=compile(compileScript(descriptor,{id,inlineTemplate:true,
    templateOptions:{compilerOptions:{isCustomElement:tag=>['view','text'].includes(tag)}}}).content)
  css.push(...descriptor.styles.map(s=>s.content))
}
const directory=native('styles/workbench-directory.scss')
css.push(directory.slice(directory.indexOf('.mobile-native-directory-tabs {'),directory.indexOf('.mobile-native-directory-grid {')))
const browser=await chromium.launch(process.env.GLASS_CHROME?{channel:'chrome'}:{})
const rows=[], errors=[]
async function compare(colorScheme,variant){
  const key=colorScheme+'-'+variant
  const page=await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,colorScheme,deviceScaleFactor:scale})
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(15000)
  try {
    await page.clock.install({time:new Date('2026-01-01T00:00:00Z')})
    await page.goto('http://127.0.0.1:18780/#tabs',{waitUntil:'domcontentloaded'})
    if(variant!=='basic')await page.selectOption('#demo','glass-tabs-'+variant)
    // Fractional iframe positions can round in opposite directions for
    // screenshot clipping and compositing. Align the external frames only.
    await page.addStyleTag({content:'#left{position:fixed;left:48px;top:70px;margin:0;height:725px;z-index:9}'})
    const left=page.frameLocator('#left').locator('[role=radiogroup]').first()
    // The dev preview cold-start can overlap a native build. Wait for its
    // renderer before freezing the clock, without extending any gesture time.
    await left.locator('canvas').waitFor({state:'attached',timeout:60000})
    await page.waitForTimeout(900)
    const config=await left.evaluate(root=>{
      const box=root.getBoundingClientRect()
      const options=[...root.querySelectorAll('[role=radio]')].map((node,i)=>{
        const r=node.getBoundingClientRect()
        return {value:String(i),label:node.innerText.trim(),selected:node.getAttribute('aria-checked')==='true',
          left:r.left-box.left,top:r.top-box.top,width:r.width,height:r.height}
      })
      // Place both roots at the same fractional pixel origin. Screenshot
      // clips have integer edges, but the centered example typically does not.
      const pixel=document.createElement('canvas').getContext('2d')
      for (let parent=root.parentElement;parent;parent=parent.parentElement) {
        pixel.fillStyle=getComputedStyle(parent).backgroundColor
        pixel.fillRect(0,0,1,1)
        if (pixel.getImageData(0,0,1,1).data[3]===255)break
        pixel.clearRect(0,0,1,1)
      }
      const rgb=pixel.getImageData(0,0,1,1).data
      if (rgb[3]!==255)throw Error('Missing opaque reference surface')
      const surface='#'+Array.from(rgb.slice(0,3),c=>c.toString(16).padStart(2,'0')).join('')
      return {width:box.width,height:box.height,options,surface,dx:box.x-Math.floor(box.x),dy:box.y-Math.floor(box.y)}
    })
    if(variant!=='basic')for (const item of config.options){
      Object.assign(item,exampleIcons.get(item.label))
      assert.ok(item.icon,'Missing fixture icon for '+item.label)
    }
    await page.evaluate(()=>{
      const host=document.createElement('iframe')
      host.id='sim'
      host.style.cssText='position:fixed;right:0;top:70px;width:480px;height:700px;border:none;z-index:10'
      document.body.appendChild(host)
    })
    const frame=await page.locator('#sim').elementHandle().then(el=>el.contentFrame())
    await frame.addScriptTag({path:require.resolve('vue/dist/vue.global.prod.js')})
    await frame.addStyleTag({content:css.join('\n')+'\nview{display:flex;box-sizing:border-box} .mobile-action{position:relative} body{margin:90px 0 0 60px;font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", Arial, sans-serif} '+
      '.matched .mobile-segmented{padding:0; width:'+config.width+'px;height:'+config.height+'px}'+
      config.options.map((o,i)=>'.matched .mobile-segmented__option:nth-of-type('+(i+1)+'){position:absolute;min-height:0;margin:0;left:'+o.left+'px;top:'+o.top+'px;width:'+o.width+'px;height:'+o.height+'px}').join('')})
    await frame.evaluate(({files,config,variant,colorScheme,scale,noInk})=>{
      const vue=window.Vue,dark=colorScheme==='dark'
      const host=window.test={reduced:false,commits:[],disabled:vue.ref(false),enabled:vue.ref(true)}
      const selected=vue.ref(config.options.find(o=>o.selected).value)
      const mode=vue.ref('auto')
      const systemInsetsKey=Symbol()
      const mocks={vue,'action-keyboard':{},'form-focus':{},
        'system-insets':{systemInsetsKey},'display-settings':{useControlGlass:()=>host.enabled},
        'glass-binding':{bindGlass:()=>host.reduced?0:1},
        'appearance-preference':{useAppearancePreference:()=>({mode,selectMode:v=>{mode.value=v;return true}})}}
      function load(path) {
        const id=path.split('/').pop()
        if(mocks[id])return mocks[id]
        if(!files[id])throw Error('Unknown import '+id)
        const api={}
        Function('exports','require',files[id])(api,load)
        return mocks[id]=api
      }
      window.uni={getElementById:id=>document.getElementById(id),createCanvasContextAsync:({id,success})=>{
        const canvas=document.getElementById(id)
        const context=canvas.getContext('2d',{willReadFrequently:true})
        if(noInk)context.measureText=undefined
        if(scale===2){
          const size=()=>{canvas.width=canvas.offsetWidth*2;canvas.height=canvas.offsetHeight*2}
          vue.nextTick(size)
        }
        success(canvas)
      }}
      host.openCanvas=window.uni.createCanvasContextAsync
      document.body.style.setProperty('--mobile-workspace-ink',dark?'#fff':'#171717')
      document.body.style.backgroundColor=config.surface
      document.body.style.marginLeft=(60+config.dx)+'px'
      document.body.style.marginTop=(90+config.dy)+'px'
      document.body.className='matched'
      const adaptive=host.adaptive=vue.ref(false)
      const component=host.kind=vue.ref('MobileSegmented')
      const app=host.app=vue.createApp({render(){
        const props=component.value==='MobileSegmented'?{
          options:config.options,modelValue:selected.value,singleRow:!adaptive.value && variant!=='vertical',vertical:variant==='vertical',fit:!adaptive.value,
          'onUpdate:modelValue':v=>{selected.value=v;host.commits.push(v)}
        }:component.value==='MobileDirectoryTabs'?{items:config.options,selected:selected.value,onSelect:i=>{selected.value=String(i)}}:{}
        return vue.h(load(component.value+'.vue').default,{...props,label:'Period',disabled:host.disabled.value})
      }})
      host.insets=vue.ref({'--mobile-glass-track':dark?'#34353b':'#ddd',
        '--mobile-workspace-surface':config.surface})
      app.provide(systemInsetsKey,host.insets)
      app.mount(document.body.appendChild(document.createElement('main')))
    },{files,config,variant,colorScheme,scale,noInk})
    const right=frame.locator('.mobile-segmented')
    await right.locator('canvas').waitFor({state:'attached'})
    if(variant!=='basic'){
      const images=right.locator('img')
      assert.equal(await images.count(),config.options.length)
      await images.evaluateAll(nodes=>Promise.all(nodes.map(node=>node.decode())))
    }
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Math.ceil((Date.now()+1200)/16)*16)))
    const advance=async ms=>page.clock.runFor(ms)
    await advance(720)
    const options=[left.locator('[role=radio]'),right.locator(':scope > [aria-pressed]')]
    const initial=config.options.findIndex(o=>o.selected)
    const next=(initial+1)%config.options.length
    const event=(type,index)=>Promise.all(options.map((items,i)=>items.nth(index).evaluate((el,{i,type})=>{
      const r=el.getBoundingClientRect()
      const init={clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}
      if(!i) el.dispatchEvent(new PointerEvent('pointer'+type,{...init,pointerId:7,pointerType:'touch',isPrimary:true,
        buttons:type==='up'||type==='cancel'?0:1}))
      else {
        const touch=new Touch({...init,identifier:7,target:el})
        const action=({up:'end',down:'start'})[type]||type
        el.dispatchEvent(new TouchEvent('touch'+action,{...init,touches:type==='up'||type==='cancel'?[]:[touch],changedTouches:[touch]}))
      }
    },{i,type})))
    async function sample(name,ms,expected,capture=true){
      await advance(ms)
      // Playwright's clock drives JS springs but not the compositor's
      // Web Animations clock. Seek the existing upstream animation (same
      // keyframes and easing) to elapsed time, including reverse on cancel.
      const elapsed={bud:80+112-100,hold:140,retract:140-96}[name]
      if(elapsed!==undefined)await left.evaluate((root,t)=>{
        const hl=root.querySelector('[data-glass-highlight]')
        const fade=hl.getAnimations().find(a=>a.effect.getTiming().duration===140)
        if(!fade)throw Error('Missing reference highlight fade')
        fade.pause()
        fade.currentTime=t
      },elapsed)
      const pair=await Promise.all([left,right].map(group=>group.evaluate(root=>{
        const c=root.querySelector('canvas')
        const data=c.getContext('2d').getImageData(0,0,c.width||1,c.height||1).data
        const d=c.width/(c.offsetWidth||1)
        let l=c.width,r=-1,t=c.height,b=-1,count=0
        for(let j=3;j<data.length;j+=4)if(data[j]>120){
          const x=(j-3)/4%c.width,y=Math.floor((j-3)/4/c.width)
          l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);count++
        }
        const state=[...root.querySelectorAll('[role=radio],[aria-pressed]')].findIndex(el=>el.matches('[aria-checked=true],[aria-pressed=true]'))
        const hl=root.querySelector('[data-glass-highlight]')
        const item=root.querySelector('[aria-pressed=true],[aria-checked=true]')
        const bg=getComputedStyle(item).backgroundColor
        const alpha=hl ? Number(getComputedStyle(hl).opacity)
          : bg.startsWith('rgba(') ? parseFloat(bg.split(',')[3]) : 1
        return {state,alpha,overlay:getComputedStyle(c).zIndex==='1',count:count/(d*d),edges:count?[l/d+c.offsetLeft,(r+1)/d-1+c.offsetLeft,t/d+c.offsetTop,(b+1)/d-1+c.offsetTop]:[]}
      })))
      const [a,b]=pair
      if (b.count) assert.equal(b.overlay,!noInk,key+' '+name+' ink overlay')
      const delta=a.edges.length===b.edges.length?Math.max(0,...a.edges.map((x,i)=>Math.abs(x-b.edges[i]))):Infinity
      rows.push({key,name,pair,delta,capture,surface:config.surface,origin:[config.dx,config.dy]})
      if(capture)for(const [i,group] of [left,right].entries()){
        if (b.count) {
          const uri=await group.locator('canvas').evaluate(canvas=>canvas.toDataURL('image/png'))
          writeFileSync(resolve(out,[key,name,'lens',i].join('-')+'.png'),Buffer.from(uri.split(',')[1],'base64'))
        }
        const box=await group.boundingBox()
        const clip={x:Math.floor(box.x)-20,y:Math.floor(box.y)-20,width:Math.round(box.width)+40,height:Math.round(box.height)+56}
        await page.screenshot({scale:'css',path:resolve(out,[key,name,i].join('-')+'.png'),clip})
      }
      if(a.state!==expected||b.state!==expected||delta>1||(['hold','drag','slide'].includes(name)&&!a.count)){
        console.error('Mismatch',key,name,expected,JSON.stringify(pair))
        process.exitCode=1
      }
    }
    await sample('rest',160,initial)
    await event('down',next)
    await sample('delay',80,initial,false)
    await sample('bud',112,initial)
    await sample('hold',400,initial)
    await event('cancel',next)
    await sample('retract',96,initial)
    await sample('cancelled',1008,initial,false)
    await event('down',initial)
    await sample('press',320,initial)
    await event('move',next)
    await sample('drag',224,initial)
    await event('up',next)
    await sample('settled',1440,next)
    const tap=async index=>{
      await event('down',index)
      await advance(32)
      await event('up',index)
      await Promise.all(options.map(items=>items.nth(index).evaluate(el=>el.click())))
    }
    await tap(initial)
    await sample('slide',80,initial)
    await tap(next)
    await sample('reverse',96,next)
    // At 96 ms the glass is in flight. Sample the brief landing light and
    // its fade as well. Keep the same total duration before checking rest.
    await sample('landing',144,next)
    await sample('afterglow',144,next)
    await sample('dimming',192,next)
    await sample('land',1024,next,false)
    assert.deepEqual(await frame.evaluate(()=>window.test.commits),[next,initial,next].map(String))
    if(variant==='basic'){
      await frame.evaluate(()=>{document.body.className='';document.body.style.width='320px'})
      const fire=async(type,x,y=0,two=false)=>frame.evaluate(({type,x,y,two})=>{
        const root=document.querySelector('[id^="glass-tabs-"]')
        const r=root.getBoundingClientRect()
        const point=identifier=>new Touch({identifier,target:root,clientX:r.left+x*r.width,clientY:r.top+r.height/2+y})
        root.dispatchEvent(new TouchEvent('touch'+type,{bubbles:true,touches:['end','cancel'].includes(type)?[]:two?[point(2),point(3)]:[point(2)]}))
      },{type,x,y,two})
      const get=()=>frame.evaluate(()=>window.test.commits)
      const before=await get()
      await fire('start',.1)
      await fire('move',.11,60)
      await fire('end',.11)
      await fire('start',.1)
      await fire('start',.9,0,true)
      await fire('move',.9)
      await fire('end',.9)
      await advance(900)
      assert.deepEqual(await get(),before)
      await frame.evaluate(()=>{window.test.disabled.value=true})
      await options[1].first().evaluate(el=>el.click())
      assert.deepEqual(await get(),before)
      await frame.evaluate(()=>{window.test.disabled.value=false;window.test.reduced=true})
      await fire('start',.7)
      await fire('move',.1)
      await advance(180)
      const visible=()=>frame.evaluate(()=>{
        const c=document.querySelector('canvas')
        return !!c?.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v)
      })
      assert.equal(await visible(),false)
      await fire('end',.1)
      await advance(500)
      assert.deepEqual(await get(),[...before,'0'])
      await frame.evaluate(()=>{window.test.reduced=false;window.test.enabled.value=false;window.uni.createCanvasContextAsync=undefined})
      await frame.evaluate(()=>{window.test.enabled.value=true})
      await fire('start',.1)
      await fire('move',.9)
      await fire('end',.9)
      await advance(500)
      assert.deepEqual(await get(),[...before,'0','3'])
      await frame.evaluate(()=>{
        const host=window.test
        window.uni.createCanvasContextAsync=host.openCanvas
        host.kind.value='MobileAppearanceMode'
      })
      for(const name of ['MobileAppearanceMode','MobileDirectoryTabs']) {
        await frame.evaluate(name=>{window.test.kind.value=name},name)
        await advance(120)
        const items=frame.locator('[aria-pressed]')
        await items.nth(1).evaluate(el=>el.click())
        await advance(120)
        assert.equal(await items.nth(1).getAttribute('aria-pressed'),'true',name)
        assert.equal(await visible(),true,name+' should draw the traveling lens')
        const box=await frame.locator('[id^="glass-tabs-"]').first().boundingBox()
        await page.screenshot({path:resolve(out,key+'-'+name+'.png'),scale:'css',
          clip:{x:box.x-10,y:box.y-18,width:box.width+20,height:box.height+42}})
        await advance(1300)
        assert.equal(await visible(),false)
      }
      // Exercise unforced flex layout in addition to matched screenshots.
      await frame.evaluate(()=>{
        const host=window.test
        host.adaptive.value=true
        host.kind.value='MobileSegmented'
      })
      await advance(240)
      const resize=async (width,font)=>{
        await frame.evaluate(({width,font})=>{
          const root=document.body, {insets}=window.test
          root.style.width=width+'px'
          root.style.setProperty('--mobile-type-name',font+'px')
          root.style.setProperty('--mobile-segmented-option-basis',Math.max(48,font*3.55)+'px')
          insets.value={...insets.value,'--mobile-window-width':width+'px','--mobile-type-name':font+'px'}
        },{width,font})
        await advance(180)
      }
      await resize(320,14)
      assert.equal(await right.locator('canvas').count(),1)
      await fire('start',.88)
      await advance(310)
      assert.equal(await visible(),true,'automatic row must draw')
      await fire('cancel',.88)
      await advance(900)
      const old=await get()
      await resize(204,20)
      assert.equal(await right.locator('canvas').count(),0,'wrapped flex groups have no lens')
      await options[1].nth(2).evaluate(el=>el.click())
      assert.deepEqual(await get(),[...old,'2'])
      await resize(320,14)
      assert.equal(await right.locator('canvas').count(),1,'resize restores exactly one lens')
      await options[1].first().evaluate(el=>el.click())
      await advance(96)
      assert.equal(await visible(),true,'resize restores motion')
      await advance(900)
      await frame.evaluate(()=>window.test.app.unmount())
      await advance(500)
      console.log('PASS',key,'scroll, second finger, disabled, reduced, missing canvas, appearance, directory, adaptive row, wrap, restore, unmount')
    }
    console.log(key,scale,'max lens edge delta',Math.max(...rows.filter(r=>r.key===key).map(r=>r.delta)))
  } finally { await page.close() }
}
try {
  for (const theme of ['light','dark']) for(const variant of ['basic','vertical','icons']){
    try {await compare(theme,variant)}
    catch(e) { console.error(theme,variant,e.stack.slice(0,580),errors.slice(-2));process.exitCode=1 }
    if(quick)break
  }
  assert.deepEqual(errors,[])
} finally {
  writeFileSync(resolve(out,'frames.json'),JSON.stringify(rows,null,2))
  await browser.close()
}
