// Run alongside preview-glass-reference and the Pro glass preview.
import { chromium } from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=join(import.meta.dirname,'../artifacts/glass-controls/groupflow/gestures')
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
async function exercise(theme,variant,kind){
 const page=await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,colorScheme:theme,reducedMotion:kind})
 const tag=theme+'-'+variant+'-'+kind
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(65000)
 const isDrop=variant==='dropdown-menu-group', isVert=variant==='button-group-vertical'
 await page.goto('http://127.0.0.1:18780/?demo=glass-'+variant+'#'+(isDrop?'dropdown-menu':'button-group'),{waitUntil:'domcontentloaded'})
 const frames=['#left','#right'].map(s=>page.frameLocator(s))
 const root=[frames[0].locator('#root'),frames[1].locator('.paired.glass-'+variant)]
 await Promise.all(root.map(r=>r.locator('[role=toolbar]').first().waitFor()))
 await page.waitForTimeout(1100)
 const read=el=>{
  const items=Array.from(el.querySelectorAll('button,uni-button')).filter(n=>n.getClientRects().length&&!n.parentElement.closest('uni-button,button'))
  return {
   count:el.querySelectorAll('[role=toolbar]').length,
   focus:items.indexOf(el.ownerDocument.activeElement),
   tabs:items.map(n=>n.tabIndex),
   labels:items.map(n=>n.getAttribute('aria-label')||n.innerText),
   boxes:items.map(n=>{const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height]}),
   words:items.map(n=>n.innerText)
  }
 }
 const a=await page.locator('#left').boundingBox(),b=await page.locator('#right').boundingBox()
 const capture=async(name)=>{const result=await Promise.all(root.map(r=>r.evaluate(read)));if(name)await page.screenshot({path:join(dir,tag+'-'+name+'.png'),clip:{x:a.x,y:a.y+185,width:b.x+393-a.x,height:190}});return result}
 const initial=await capture('initial')
 const state={initial,keys:[],touch:[]}
 for(const [i,r] of root.entries()){
  const buttons=r.locator(i?'uni-button':'button')
  const row=[]
  await buttons.first().focus()
  for(const key of isVert?['ArrowDown','End','ArrowDown','ArrowUp','Home']:['ArrowRight','ArrowRight','ArrowRight','ArrowRight','ArrowRight','ArrowLeft','Home','End']){
   await page.keyboard.press(key)
   await page.waitForTimeout(65)
   const snap=await r.evaluate(read)
   row.push([key,snap.focus,snap.tabs])
  }
  state.keys.push(row)
  await r.evaluate(el=>el.ownerDocument.activeElement.blur())
 }
 await page.waitForTimeout(520)
 assert.deepEqual(state.keys[1],state.keys[0],tag+' roving focus')
 for(const field of ['count','tabs','labels','boxes']) assert.deepEqual(initial[1][field],initial[0][field],tag+' '+field)
 assert.equal(initial[1].tabs.filter(t=>t===0).length,1)
 if(variant==='button-group-basic'){
   for(const index of [0,1,2,3]){
     const pair=[]
     for(const [i,r] of root.entries()){
       const button=r.locator(i?'uni-button':'button').nth(index)
       // Start the clock at pointerdown. Chrome can delay tap completion while
       // the glass engine compiles its first shader on a software renderer.
       await button.evaluate(el=>el.addEventListener('pointerdown',()=>{
         el.sample=new Promise(resolve=>{
           const start=performance.now(), frames=[]
           function tick(now){
             const {x,width}=el.getBoundingClientRect()
             frames.push({ms:Math.round(now-start),x,width})
             if(now-start<1850)requestAnimationFrame(tick)
             else resolve(frames)
           }
           requestAnimationFrame(tick)
         })
       },{once:true}))
       const box=await button.boundingBox()
       await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
       const frames=await button.evaluate(el=>el.sample)
       const shown=frames.filter(f=>f.ms>=490&&f.ms<=1100)
       assert.ok(shown.length,tag+' missing hold samples')
       const start=initial[i].boxes[index][2]
       const peak=Math.max(...shown.map(f=>f.width))
       assert.ok(peak>start+8,tag+' did not reveal')
       assert.equal(frames.at(-1).width,start,tag+' did not close')
       if(kind==='no-preference')assert.ok(frames.some(f=>f.width>start&&f.width<peak),tag+' missing intermediate frames')
       pair.push({peak,frames})
     }
     state.touch.push(pair)
     console.log(tag,initial[0].labels[index],pair.map(p=>p.peak))
     assert.ok(Math.abs(pair[0].peak-pair[1].peak)<0.05,tag+' label width')
   }
 }
 writeFileSync(join(dir,tag+'.json'),JSON.stringify(state,null,2))
 await page.close()
 assert.deepEqual(errors,[])
 return state
}
try {
 for(const theme of ['light','dark']){
   for(const variant of ['button-group-basic','dropdown-menu-group','button-group-vertical']){
     await exercise(theme,variant,'no-preference')
   }
 }
 await exercise('light','button-group-basic','reduce')
}finally{await browser.close()}
