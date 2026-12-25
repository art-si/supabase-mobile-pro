// Start preview-glass-reference and preview-mobile-controls glass first.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {join} from 'node:path'
const dir=join(import.meta.dirname,'../artifacts/glass-controls')
const browser=await chromium.launch(process.env.GLASS_CHROME?{channel:'chrome'}:{})
try{
 for(const colorScheme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,colorScheme})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.setDefaultTimeout(45000)
  try{
   await page.goto('http://127.0.0.1:18780/#search',{waitUntil:'domcontentloaded'})
   await page.selectOption('#choose','search')
   const sizes=[]
   for(const side of ['left','right']){
    const frame=page.frameLocator('#'+side)
    const input=frame.locator('input:visible').first()
    const row=frame.locator(side==='left'?'[role=option]':'.mobile-search__suggestion').filter({hasText:'Calendar'}).first()
    const snap=async label=>{
     await page.waitForTimeout(850)
     const box=await page.locator('#'+side).boundingBox()
     await page.screenshot({path:join(dir,colorScheme+'-complete-'+side+'-'+label+'.png'),clip:{x:box.x,y:box.y+64,width:393,height:400}})
    }
    await input.tap()
    await input.fill('cal')
    await row.waitFor({timeout:9000})
    await snap('suggest')
    const size=await row.evaluate(el=>[el.offsetWidth,el.offsetHeight,el.querySelector('svg')?.getBoundingClientRect().width])
    console.log(colorScheme,side,'result',size)
    sizes.push(size)
    assert.equal(await input.inputValue(),'cal')
    if(side==='right'){
     assert.equal(await frame.locator('.mobile-search__rest').innerText(),'endar')
     assert.equal(await input.getAttribute('aria-autocomplete'),'both')
     await input.press('Home')
     await input.press('ArrowRight')
     assert.equal(await input.inputValue(),'cal')
     await input.press('End')
    }
    for(const key of ['ArrowRight','Tab']){
     await input.press(key)
     await page.waitForTimeout(370)
     console.log(side,key,await input.inputValue())
     assert.equal(await input.inputValue(),'Calendar')
     assert.ok(await input.evaluate(e=>document.activeElement===e))
     await input.fill('cal')
     await row.waitFor()
     await page.waitForTimeout(300)
    }
    await input.press('Escape')
    await page.waitForTimeout(420)
    assert.equal(await input.inputValue(),'')
    await input.fill('cal')
    await row.tap()
    await snap('picked')
    assert.equal(await input.inputValue(),'')
    if(side==='right'){
     await frame.getByText('Opened Calendar. Search again',{exact:true}).first().waitFor()
     await input.tap()
     await input.fill('notes')
     const bounds=await input.evaluate(e=>e.closest('.glass-search').getBoundingClientRect().toJSON())
     console.log('bounds layers',bounds.x,bounds.width)
     assert.ok(bounds.x>=19 && bounds.right<=374,'layer switch shifted search horizontally')
     await snap('layers')
     const files=frame.locator('.glass-search__drop').filter({hasText:'Files'})
     await files.tap()
     assert.equal(await files.getAttribute('aria-pressed'),'true')
     await frame.locator('.mobile-search__clear').tap()
     assert.equal(await input.inputValue(),'')
     await input.fill('cal')
     await row.waitFor()
     await frame.locator('.mobile-search__clear').tap()
     await page.waitForTimeout(400)
     assert.equal(await input.inputValue(),'')
    }
    console.log('PASS',side,colorScheme)
   }
   assert.deepEqual(sizes[0],sizes[1])
   assert.deepEqual(errors,[])
   console.log('PASS',colorScheme,sizes)
  } finally {await page.close()}
 }
}finally{await browser.close()}
