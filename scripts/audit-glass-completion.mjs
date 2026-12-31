// Start preview-glass-reference and preview-mobile-controls glass first.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'
const dir=process.env.GLASS_AUDIT_DIR||join(import.meta.dirname,'../artifacts/glass-controls')
mkdirSync(dir,{recursive:true})
const timeout=Number(process.env.GLASS_TIMEOUT)||45000
const browser=await chromium.launch({channel:process.env.GLASS_CHROME?'chrome':undefined,timeout})
try{
 for(const colorScheme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,colorScheme})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.setDefaultTimeout(timeout)
  try{
   await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT || 18780)+'/#search',{waitUntil:'domcontentloaded'})
   const sizes=[]
   for(const side of ['left','right']){
    const frame=page.frameLocator('#'+side)
    const input=frame.locator('input:visible').first()
    const row=frame.locator('[role=option]').filter({hasText:'Calendar'}).first()
    const snap=async label=>{
     await page.waitForTimeout(850)
     const box=await page.locator('#'+side).boundingBox()
     await page.screenshot({path:join(dir,colorScheme+'-complete-'+side+'-'+label+'.png'),clip:{x:box.x,y:box.y+64,width:393,height:400}})
    }
    await input.tap()
    await input.fill('cal')
    await row.waitFor()
    await snap('suggest')
    const size=await row.evaluate(el=>[el.offsetWidth,el.offsetHeight,el.querySelector('svg')?.getBoundingClientRect().width])
    console.log(colorScheme,side,'result',size)
    sizes.push(size)
    assert.equal(await input.inputValue(),'cal')
    if(side==='right'){
     assert.equal(await frame.locator('.mobile-search__rest').innerText(),'endar')
     assert.equal(await input.getAttribute('aria-autocomplete'),'both')
    }
    await input.press('Home')
    await input.press('ArrowRight')
    assert.equal(await input.inputValue(),'cal')
    assert.equal(await input.evaluate(el=>el.selectionStart),1)
    await input.press('End')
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
    {
     const local=side==='right'
     if(local)await frame.getByText('Opened Calendar. Search again',{exact:true}).filter({visible:true}).first().waitFor()
     else assert.equal(await input.getAttribute('placeholder'),'Opened Calendar. Search again')
     await input.tap()
     await input.fill('notes')
     const bounds=await input.evaluate((e,local)=>e.closest(local?'.glass-search':'[data-glass-host]').getBoundingClientRect().toJSON(),local)
     console.log('bounds layers',bounds.x,bounds.width)
     assert.ok(bounds.x>=19 && bounds.right<=374,'layer switch shifted search horizontally')
     await snap('layers')
     const files=frame.locator(local?'.glass-search__drop[role=button]':'button[data-glass-pick]').filter({hasText:'Files'})
     await files.tap()
     const selected=frame.locator(local?'.glass-search__chosen':'button[aria-label="Files"][aria-pressed=true]')
     await selected.waitFor()
     if(local){
      assert.equal(await files.getAttribute('aria-pressed'),'true')
      assert.equal(await frame.locator('.mobile-search__clear:visible').count(),0)
     }
     await frame.locator('[role=option]').filter({hasText:'Friday khutbah notes.md'}).first().waitFor()
     await input.press('Escape')
     await selected.waitFor()
     assert.equal(await input.inputValue(),'')
     await input.press('Escape')
     await selected.waitFor({state:'hidden'})
     assert.equal(await input.inputValue(),'')
     await input.fill('cal')
     await row.waitFor()
     await input.press('Escape')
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
