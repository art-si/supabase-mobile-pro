import { chromium } from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=process.argv[2]||process.env.GLASS_AUDIT_DIR||'artifacts/glass-controls/lens-bounds/search-compare'
mkdirSync(dir,{recursive:true})
const timeout=Number(process.env.GLASS_TIMEOUT)||42000
const origin=process.env.GLASS_PAIRS_URL||'http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT||18780)+'/'
const browser=await chromium.launch({channel:process.env.GLASS_CHROME?'chrome':undefined,timeout})
try{
for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,colorScheme:theme})
 await page.clock.install()
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message.slice(0,230))})
 page.setDefaultTimeout(timeout)
 await page.goto(origin+'?demo=glass-search-basic#search',{waitUntil:'domcontentloaded'})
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
   const waitForScopes=async()=>{
     await frame.locator('[data-glass-drop]:not([aria-hidden="true"])').last().waitFor()
     // Each drop has its own delay. A visible last button can still be
     // travelling several pixels behind the others on a slow renderer.
     await drops.last().evaluate(async button=>{
       const deadline=performance.now()+120000
       const all=Array.from(button.ownerDocument.querySelectorAll('[data-glass-drop]'))
       let stable=0
       while (stable<8) {
         stable=all.every(n=>Number(n.style.getPropertyValue('--glass-drop-out'))===1 && n.tabIndex===0) ? stable+1 : 0
         if (performance.now()>deadline) throw Error('search scope buttons did not finish expanding')
         await new Promise(requestAnimationFrame)
       }
     })
   }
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
   await drops.nth(3).waitFor({state:'attached'})
   // The reveal timer belongs to the page. A slow host may take longer
   // than the full delay to even deliver the result of a touch to Node.
   await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+60000))
   try {
     await field.tap()
     await page.clock.runFor(320)
     const initial=await capture('focus',0)
     assert.equal(initial.buds.length,4)
     assert.ok(initial.buds.every(b=>b[2]===-1))
   } finally { await page.clock.resume() }
   for(const [k,label] of expected.entries()){
     await waitForScopes()
     const shown=await capture('open'+k,1100)
     assert.deepEqual(shown.buds.map(b=>b[0]),['Apps','Files','People','Actions'])
     for(const [j,b] of shown.buds.entries()){
       assert.deepEqual(b.slice(2,7),[0,156+56*j,257,48,48])
     }
     await drops.nth(k).tap()
     await frame.getByText(label,{exact:true}).first().waitFor()
     await field.evaluate(async input=>{
       const deadline=performance.now()+60000
       const drops=[...input.ownerDocument.querySelectorAll('[data-glass-drop]')]
       let width=-1, stable=0
       while(stable<6) {
         if(performance.now()>deadline) throw Error('search field did not reopen after picking a scope')
         await new Promise(requestAnimationFrame)
         const w=input.getBoundingClientRect().width
         stable=width===w && w>0 && drops.every(b=>Number(b.style.getPropertyValue('--glass-drop-out'))===0) ? stable+1 : 0
         width=w
       }
     })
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
   await field.fill(' ')
   // The outgoing picture is deliberately still visible but cannot be picked.
   const spaceRows=frame.locator(i===0?'[data-glass-item]':'[role=option] .mobile-search__suggestion-label')
   await spaceRows.nth(2).waitFor()
   const space=await capture('space',950)
   const titles=await spaceRows.allTextContents()
   assert.equal(titles.length,3)
   for (const [j,label] of ['Calendar','Maps','Notes'].entries()) {
     assert.ok(titles[j].includes(label) && space.text.includes(label),JSON.stringify(titles))
   }
   await field.fill('')
   await spaceRows.first().waitFor({state:'hidden'})
   await field.fill('ma')
   await frame.getByText('Ramadan plan.md',{exact:true}).first().waitFor()
   const results=await capture('results',960)
   for (const label of ['Maps','Ramadan plan.md','Musab ibn Umayr']) assert.ok(results.text.includes(label))
   await field.fill('zakat')
   await field.fill('calendar')
   await page.waitForTimeout(1050)
   const final=await capture('rapid',250)
   assert.ok(final.text.includes('Calendar') && !final.text.includes('Zakat sheet.xlsx'))
   await spaceRows.first().tap()
   await field.tap()
   await frame.locator(i===0?'[data-glass-marquee]':'.glass-search-flow .glass-search__marquee').waitFor()
   await waitForScopes()
   const long=await capture('long',1050)
   assert.equal(long.field[2],75)
   {
     await page.emulateMedia({reducedMotion:'reduce'})
     const marquee=frame.locator(i===0?'[data-glass-marquee]':'.glass-search-flow .glass-search__marquee')
     if(i===1){
       await marquee.waitFor({state:'hidden'})
       await frame.locator('.uni-input-placeholder').first().waitFor()
     }else{
       assert.equal(await marquee.evaluate(n=>getComputedStyle(n).animationName),'none')
     }
     const reduced=await capture('reduced',300)
     assert.ok(reduced.active && reduced.text.includes('Opened Calendar'))
     await page.emulateMedia({reducedMotion:'no-preference'})
     await field.fill('ca')
     if(i===1)assert.equal(await frame.locator('.mobile-search__clear:visible').count(),0)
     await field.press('Escape')
     assert.equal(await field.inputValue(),'')
     await marquee.waitFor()
     await field.fill('ma')
     const completion=i===1?frame.locator('.mobile-search__completion'):frame.getByText('ps',{exact:true}).locator('..')
     await completion.waitFor()
     await field.evaluate(async input=>{
       const deadline=performance.now()+30000
       const buttons=[...input.ownerDocument.querySelectorAll('[data-glass-drop]')]
       while(!buttons.every(b=>Number(b.style.getPropertyValue('--glass-drop-out'))===0 && b.tabIndex===-1)){
         if(performance.now()>deadline)throw Error('Scopes did not collapse after entering a query')
         await new Promise(requestAnimationFrame)
       }
     })
     const afterClear=await capture('afterClear',650)
     assert.ok(afterClear.active)
     assert.equal(afterClear.field[2],259)
     const actual=await completion.evaluate(n=>n.getBoundingClientRect().width)
     assert.ok(Math.abs(actual-259)<=1)
   }
 }
 assert.deepEqual(errors,[])
 await page.close()
}
}finally{await browser.close()}
