// Run against the local React and Pro previews started by preview-glass-reference.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
const dir=join(import.meta.dirname,'../artifacts/glass-controls')
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const before=process.argv.includes('--before')
const labels=['In an hour','Tonight at 8','Tomorrow morning']
try{
 for(const colorScheme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,colorScheme})
  page.setDefaultTimeout(45000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  try{
   await page.goto('http://127.0.0.1:18780/#popover',{waitUntil:'domcontentloaded'})
   await page.selectOption('#choose','popover')
   const boxes=[]
   for(const side of ['left','right']){
    const frame=page.frameLocator('#'+side)
    const trigger=frame.locator(side==='left'?'#root button':'#glass-pop').first()
    await trigger.waitFor()
    await page.waitForTimeout(650)
    const size=await trigger.evaluate(el=>[el.offsetWidth,el.offsetHeight,el.querySelector('svg')?.getBoundingClientRect().width])
    const item=frame.getByText(labels[0],{exact:true}).last()
    const show=async()=>{
     await trigger.tap()
     await item.waitFor()
     await page.waitForTimeout(1550)
    }
    const snap=async state=>{
     const box=await page.locator('#'+side).boundingBox()
     await page.screenshot({path:join(dir,(before?'prev-':'')+colorScheme+'-reminder-'+side+'-'+state+'.png'),clip:{x:box.x,y:box.y+64,width:393,height:420}})
    }
    await snap('closed')
    await show()
    await snap('open')
    const metrics=await item.evaluate(e=>{
     const rect=el=>{const b=el.getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(n=>Math.round(n*10)/10)}
     const panel=e.closest('.mobile-sheet-frame__surface') || e.closest('[role="dialog"]')
     if(!panel)throw Error('No dialog ancestor: '+e.parentElement.className)
     const of=(q)=>panel.querySelector(q)
     const row=e.closest('button,uni-button')
     return {panel:rect(panel),title:rect(of('h2,h3,.mobile-sheet__title')),desc:rect(of('p,.notice,.glass-menu__description')),row:rect(row),glyph:row.querySelector('svg')?rect(row.querySelector('svg')):[],rows:[...panel.querySelectorAll('button,uni-button')].filter(b=>b.offsetHeight).map(b=>rect(b)[3])}
    })
    console.log(colorScheme,side,JSON.stringify({size,...metrics}))
    boxes.push({size,...metrics})
    if(before)continue
    for(let i=0;i<labels.length;i++){
     if(i)await show()
     const label=labels[i]
     await frame.getByText(label,{exact:true}).last().tap()
     await page.waitForTimeout(870)
     // React also emits a screen-reader-only copy of the label.
     const letters=trigger.locator('[data-glass-char]')
     await trigger.evaluate(el=>new Promise(resolve=>{
       const deadline=performance.now()+4000
       function settled(){
        if ((!el.hasAttribute('data-glass-morphing') && [...el.querySelectorAll('[data-glass-char]')].every(c=>Number(getComputedStyle(c).opacity)>.99)) || performance.now()>deadline)resolve()
        else requestAnimationFrame(settled)
       }
       settled()
     }))
     assert.ok(await letters.evaluateAll(chars=>chars.every(c=>Number(getComputedStyle(c).opacity)>.99)))
     assert.equal((await letters.allTextContents()).join('').replace(/\s/g,''),label.replace(/\s/g,''))
     await snap('pick'+i)
    }
    await show()
    await page.keyboard.press('Escape')
    await item.waitFor({state:'hidden'})
    await page.waitForTimeout(750)
    await show()
    const host=await page.locator('#'+side).boundingBox()
    await page.touchscreen.tap(host.x+15,host.y+91)
    await item.waitFor({state:'hidden'})
    await page.waitForTimeout(700)
    console.log('PASS',side,'all choices, Escape and outside')
   }
   if(!before){
    const [a,b]=boxes
    assert.deepEqual(b.rows,a.rows)
    for(const key of ['size','panel','title','desc','row','glyph']){
     assert.equal(b[key].length,a[key].length,key)
     a[key].forEach((v,i)=>assert.ok(Math.abs(v-b[key][i])<=1,key+' '+i+' '+v+' / '+b[key][i]))
    }
    assert.deepEqual(errors,[])
    console.log('PASS',colorScheme)
   }
  }finally{await page.close()}
 }
}finally{await browser.close()}
