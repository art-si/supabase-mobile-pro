// MobileGlassBadge. Exercise the APP branch in an isolated Canvas2D host,
// and compare the same swatches with the running React and H5 previews.
// Run again with --harmony to simulate a 2x backing store.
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
const out=resolve(import.meta.dirname,'../artifacts/glass-controls/badge-flow',scale+'x')
// Keep the independently timed APP capture in the acceptance check. A
// phase-matched redraw alone would let a completely frozen badge pass.
function verifyFrames(rows) {
  assert.equal(rows.length,48)
  assert.equal(new Set(rows.map(row=>row.id)).size,48)
  for(const {id,webDiff,raw,aligned} of rows){
    for(const [name,metric,limit] of [['H5',webDiff,1],['APP',raw,3],['aligned',aligned,2]]) {
      assert.ok(metric.overlap>.98 && metric.mean<limit,id+' '+name+' '+JSON.stringify(metric))
    }
  }
  const mean=rows.reduce((sum,row)=>sum+row.raw.mean,0)/rows.length
  assert.ok(mean<1.5,'Check text timing and fonts, mean '+mean)
  console.log('PASS',scale+'x',rows.length,'independent frames, mean',mean)
}
if(process.argv.includes('--verify-only')){
  verifyFrames(JSON.parse(readFileSync(resolve(out,'results.json'),'utf8')))
  process.exit(0)
}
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
for(const name of ['native-glass-badge','glass-badge-model','native-glass-tracks','glass-track-raster',
  'glass-track-optics','glass-slider-model','glass-switch-model','frame-scheduler',
  'vendor/liquid-glass/controls/glass/physics','vendor/liquid-glass/controls/glass/tokens']) {
  files[name.split('/').pop()]=compile(native(name+'.ts'))
}
const filename='components/MobileGlassBadge.vue'
const {descriptor}=parse(native(filename),{filename})
files.badge=compile(compileScript(descriptor,{id:'badge',inlineTemplate:true,
  templateOptions:{compilerOptions:{isCustomElement:tag=>['view','text'].includes(tag)}}}).content)
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const data=[], errors=[]
async function check(theme){
  const options={colorScheme:theme,hasTouch:true,deviceScaleFactor:scale,reducedMotion:'reduce'}
  const ref=await browser.newPage({...options,viewport:{width:1040,height:1000}})
  const app=await browser.newPage({...options,viewport:{width:393,height:852}})
  const dark=theme==='dark'
  const palette=[
    ['Open','#009966','#fff','#a7f3d0'],['Sale','#ec003f','#fff','#fecdd3'],
    ['Soon','#ffb900','#171717','#78350f'],['Beta','#00a6f4','#fff','#e0f2fe'],
    ['Pro','#7f22fe','#fff','#ddd6fe'],['New',dark?'#fff':'#171717',dark?'#171717':'#fff','#f97316']
  ]
  try{
    for(const p of [ref,app]){
      p.on('pageerror',e=>errors.push(e.message))
      p.setDefaultTimeout(60000)
      await p.clock.install()
    }
    // Record the upstream text position, never change its clock, colors or glyphs.
    await ref.addInitScript(labels=>{
      const proto=CanvasRenderingContext2D.prototype, fill=proto.fillText
      window.positions={}
      proto.fillText=function(...args) {
        const [label,x,y]=args
        if(labels.includes(label) && y===11.5){
          const period=this.measureText(label).width+12
          window.positions[label]={center:this.textAlign==='center',font:this.font,phase:((6-x)/period%1+1)%1}
        }
        return fill.apply(this,args)
      }
    },palette.map(p=>p[0]))
    await ref.goto('http://127.0.0.1:18780/#badge',{waitUntil:'domcontentloaded'})
    await ref.selectOption('#demo','glass-badge-palette')
    const react=ref.frameLocator('#left').locator('#root [data-glass-host] > canvas')
    const web=ref.frameLocator('#right').locator('.glass-badge > canvas')
    for(const side of [react,web])await side.nth(5).waitFor()
    await ref.waitForTimeout(850)
    await app.addScriptTag({path:require.resolve('vue/dist/vue.global.prod.js')})
    await app.addStyleTag({content:descriptor.styles[0].content+' view{display:flex;box-sizing:border-box}main{display:grid;grid-template-columns:repeat(3,1fr);gap:26px;margin:60px 18px}'})
    await app.evaluate(({files,palette,scale,dark})=>{
      const vue=window.Vue, systemInsetsKey=Symbol()
      const host=window.host={reduced:true,enabled:vue.ref(true),hide:[],show:[],writes:0,missing:false}
      const mocks={vue,'system-insets':{systemInsetsKey},
        'uni-app':{onHide:f=>host.hide.push(f),onShow:f=>host.show.push(f)},
        'glass-binding':{bindGlass:()=>host.reduced?0:1},
        'display-settings':{useControlGlass:()=>host.enabled}}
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
        c.width=c.offsetWidth*scale
        c.height=c.offsetHeight*scale
        const ctx=c.getContext('2d',{willReadFrequently:true})
        const put=ctx.putImageData.bind(ctx)
        ctx.putImageData=(...args)=>{host.writes++;return put(...args)}
        success(c)
      }}
      const colors=host.colors=vue.ref({'--mobile-workspace-surface':dark?'#262626':'#ffffff',
        '--mobile-glass-track':dark?'#34353b':'#c6c5c9','--mobile-window-height':'852px'})
      document.body.style.backgroundColor=colors.value['--mobile-workspace-surface']
      const props=host.props=vue.ref(palette.map(([label,paint,ink,dotColor])=>({label,paint,ink,dotColor,flow:true})))
      host.app=vue.createApp({render:()=>props.value.map(row=>vue.h(load('badge').default,{...row}))})
      host.app.provide(systemInsetsKey,colors)
      host.app.mount(document.body.appendChild(document.createElement('main')))
      host.sample=(i,phase)=>{
        const c=document.createElement('canvas')
        c.width=76*scale;c.height=56*scale
        if(!load('native-glass-badge').paintBadge(c.getContext('2d'),props.value[i],64,colors.value,phase,false))throw Error('empty lens')
        return c.toDataURL()
      }
    },{files,palette,scale,dark})
    await app.locator('canvas').nth(5).waitFor()
    for (const p of [ref,app]) await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+1200))
    const tick=ms=>Promise.all([ref,app].map(p=>p.clock.runFor(ms)))
    const writes=()=>app.evaluate(()=>host.writes)
    await tick(96)
    assert.equal(await writes(),6)
    const local=app.locator('canvas')
    const png=el=>el.evaluate(c=>c.toDataURL())
    const steps=['center','start','travel','loop']
    for(const step of steps) {
      const still=step==='center'
      if(step==='start'){
        await ref.emulateMedia({reducedMotion:'no-preference'})
        for (const side of [react,web]) await side.first().evaluate(canvas=>{
          const w=canvas.ownerDocument.defaultView
          w.dispatchEvent(new w.PointerEvent('pointermove',{pointerType:'mouse',clientX:-500,clientY:-500}))
          canvas.ownerDocument.documentElement.dispatchEvent(new w.PointerEvent('pointerleave'))
        })
        await app.evaluate(()=>{host.reduced=false;host.show.forEach(f=>f())})
      }
      await tick(({center:160,start:160,travel:320,loop:480})[step])
      const start=await writes()
      if(still) assert.equal(start,6)
      else assert.ok(start>6)
      for(const [i,[label]] of palette.entries()){
        const position=await react.nth(i).evaluate((el,label)=>el.ownerDocument.defaultView.positions[label],label)
        assert.equal(position.center,still,label+' '+step)
        const [source,h5,actual]=await Promise.all([react.nth(i),web.nth(i),local.nth(i)].map(png))
        // The three render loops start independently. Keep their raw frames.
        // Also compare native optics with the word at the same point in its cycle.
        const matched=still?actual:await app.evaluate(([i,t])=>host.sample(i,t),[i,position.phase])
        const id=[theme,step,label].join('-')
        for(const [name,url] of Object.entries({source,h5,actual,matched})){
          writeFileSync(resolve(out,id+'-'+name+'.png'),Buffer.from(url.split(',')[1],'base64'))
        }
        const compare=async image=>{
          const pair=[source,image]
          return app.evaluate(async urls=>{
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
        }
        const raw=await compare(actual),webDiff=await compare(h5),aligned=await compare(matched)
        data.push({id,...position,raw,webDiff,aligned})
      }
      console.log('captured',theme,step,scale,await writes())
    }
    await app.evaluate(()=>host.hide.forEach(f=>f()))
    const stopped=await writes()
    await app.clock.runFor(550)
    assert.equal(await writes(),stopped)
    await app.evaluate(()=>{
      document.querySelector('main').style.marginTop='950px'
      host.show.forEach(f=>f())
    })
    await app.clock.runFor(500)
    assert.equal(await writes(),stopped)
    await app.evaluate(()=>document.querySelector('main').style.marginTop='60px')
    await app.clock.runFor(300)
    assert.ok(await writes()>stopped)
    await app.evaluate(()=>{host.reduced=true;host.show.forEach(f=>f())})
    await app.clock.runFor(80)
    const frozen=await writes()
    await app.evaluate(()=>{host.props.value[0].label='推荐'})
    await app.clock.runFor(320)
    assert.equal(await writes(),frozen+1)
    await app.evaluate(()=>host.enabled.value=false)
    assert.equal(await local.count(),0)
    await app.evaluate(()=>{host.missing=true;host.enabled.value=true})
    await app.clock.runFor(160)
    assert.equal(await app.locator('text').first().evaluate(el=>getComputedStyle(el).opacity),'1')
    await app.evaluate(()=>host.enabled.value=false)
    await app.evaluate(()=>{host.missing=false;host.reduced=false;host.enabled.value=true})
    await app.clock.runFor(128)
    assert.equal(await local.count(),6)
    const restored=await writes()
    assert.ok(restored>frozen+7)
    await app.evaluate(()=>host.app.unmount())
    await app.clock.runFor(500)
    assert.equal(await writes(),restored)
    console.log('PASS',theme,scale,'center, flow, pause, scroll, change, no canvas, restore, unmount')
  }finally{await ref.close();await app.close()}
}
try{
  for(const theme of ['light','dark'])await check(theme)
  assert.deepEqual(errors,[])
  verifyFrames(data)
}finally{
  if(errors.length)console.error(errors.slice(0,3))
  writeFileSync(resolve(out,'results.json'),JSON.stringify(data,null,2))
  await browser.close()
}
