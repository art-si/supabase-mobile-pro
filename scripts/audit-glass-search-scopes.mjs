import { chromium } from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=process.argv[2]||'artifacts/glass-controls/lens-bounds/search-compare'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch(process.env.GLASS_CHROME?{channel:'chrome'}:{})
try{
for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,colorScheme:theme})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message.slice(0,230))})
 page.setDefaultTimeout(42000)
 await page.goto((process.env.GLASS_PAIRS_URL||'http://127.0.0.1:18780/')+'?demo=glass-search-basic#search',{waitUntil:'domcontentloaded'})
 const frames=['#left','#right'].map(f=>page.frameLocator(f))
 const both=async fn=>Promise.all(frames.map(fn))
 const fields=frames.map(f=>f.locator('input').first())
 await Promise.all(fields.map(r=>r.waitFor()))
 const snap=async(name,ms=450)=>{
  await page.waitForTimeout(ms)
  const info=await both(async f=>f.locator('input').first().evaluate(el=>{
    const rect=n=>{const b=n.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(Math.round)}
    const host=el.closest('[data-glass-host]')
    const buds=Array.from(el.ownerDocument.querySelectorAll('[data-glass-drop]'))
    return {field:rect(el),active:el===el.ownerDocument.activeElement,buds:buds.map(n=>[n.getAttribute('aria-label'),n.getAttribute('aria-hidden'),n.tabIndex,...rect(n),n.style.getPropertyValue('--glass-drop-out')]),host:host?.outerHTML.slice(0,190),text:el.ownerDocument.body.innerText.slice(0,158)}
  }))
  const a=await page.locator('#left').boundingBox()
  await page.screenshot({path:join(dir,theme+'-'+name+'.png'),clip:{x:a.x,y:a.y+155,width:844,height:490}})
  writeFileSync(join(dir,theme+'-'+name+'.json'),JSON.stringify(info,null,2))
  console.log(theme,name,JSON.stringify(info.map(s=>[s.field,s.active,s.buds.map(n=>[n[0],n[2],n[3],n[5],n[7]]),s.text.slice(0,48)])))
  return info
 }
 const expected=['Calendar','Friday khutbah notes.md','Bilal ibn Rabah','New note']
 const measures=[]
 for(const [i,field] of fields.entries()){
   const frame=frames[i]
   const drops=frame.locator('[data-glass-drop]')
   const capture=async (name,delay)=>{
     const state=(await snap(name+'-'+i,delay))[i]
     assert.ok(state.active, name+' lost focus')
     if (i===0) measures.push({name,field:state.field})
     else {
       const ref=measures.find(m=>m.name===name)
       assert.ok(ref && state.field.every((v,j)=>Math.abs(v-ref.field[j])<=1),JSON.stringify([ref,state.field]))
     }
     return state
   }
   await field.waitFor()
   await page.waitForTimeout(900)
   await field.tap()
   const initial=await capture('focus',320)
   assert.ok(initial.buds.every(b=>b[2]===-1))
   for(const [k,label] of expected.entries()){
     await frame.locator('[data-glass-drop]:not([aria-hidden="true"])').last().waitFor()
     const shown=await capture('open'+k,1100)
     assert.deepEqual(shown.buds.map(b=>b[0]),['Apps','Files','People','Actions'])
     for(const [j,b] of shown.buds.entries()){
       assert.deepEqual(b.slice(2,7),[0,156+56*j,257,48,48])
     }
     await drops.nth(k).tap()
     await frame.getByText(label,{exact:true}).first().waitFor()
     const picked=await capture('chosen'+k,850)
     assert.ok(picked.buds.every(b=>b[2]===-1))
     if (k===0){
       await field.fill('ca')
       const completed=await capture('complete',800)
       assert.ok(completed.text.includes('lendar'))
       await field.press('ArrowRight')
       await frame.locator('input').first().evaluate(el=>new Promise((done,reject)=>{
         const until=performance.now()+4000
         function check(){
           if(el.value.toLowerCase()==='calendar') done()
           else if(performance.now()>=until) reject(new Error('completion not committed'))
           else requestAnimationFrame(check)
         }
         check()
       }))
       await field.fill('')
     }
     await field.press('Backspace')
     assert.equal(await field.inputValue(),'')
   }
   await field.fill('ma')
   await frame.getByText('Ramadan plan.md',{exact:true}).first().waitFor()
   const results=await capture('results',960)
   for (const label of ['Maps','Ramadan plan.md','Musab ibn Umayr']) assert.ok(results.text.includes(label))
   await field.fill('zakat')
   await field.fill('calendar')
   await page.waitForTimeout(1050)
   const final=await capture('rapid',250)
   assert.ok(final.text.includes('Calendar') && !final.text.includes('Zakat sheet.xlsx'))
   await frame.locator(i===0?'[data-glass-item]':'.mobile-search__suggestion-label').first().tap()
   await field.tap()
   await frame.locator(i===0?'[data-glass-marquee]':'.glass-search-flow .glass-search__marquee').waitFor()
   const long=await capture('long',1050)
   assert.equal(long.field[2],75)
   if(i===1) {
     await page.emulateMedia({reducedMotion:'reduce'})
     await frame.locator('.glass-search__marquee').waitFor({state:'hidden'})
     await frame.locator('.uni-input-placeholder').first().waitFor()
     const reduced=(await snap('reduced-1',300))[i]
     assert.ok(reduced.active && reduced.text.includes('Opened Calendar'))
     await page.emulateMedia({reducedMotion:'no-preference'})
     await field.fill('ca')
     await frame.locator('.mobile-search__clear').tap()
     await frame.locator('.glass-search-flow .glass-search__marquee').waitFor()
     await field.fill('ma')
     await frame.locator('.mobile-search__completion').waitFor()
     const afterClear=(await snap('afterClear-1',650))[i]
     assert.ok(afterClear.active)
     assert.equal(afterClear.field[2],259)
     const actual=await frame.locator('.mobile-search__completion').evaluate(n=>n.getBoundingClientRect().width)
     assert.ok(Math.abs(actual-259)<=1)
   }
 }
 assert.deepEqual(errors,[])
 await page.close()
}
}finally{await browser.close()}
