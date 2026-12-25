import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'
process.env.TMS_AUDIT_FIXTURE='1'
const {useAuditFixture,fixtureAccount,fixturePassword,auditWaybills}=await import('../modules/supabase-mobile-tms-driver/scripts/audit-fixture.mjs')
const base=process.env.TMS_AUDIT_BASE || 'http://127.0.0.1:18772'
const dir=join(import.meta.dirname,'../artifacts/glass-controls')
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
try{
const indigo = process.env.TMS_AUDIT_THEME === 'indigo'
for(const [colorScheme,width] of indigo ? [['light',393]] : [['light',393],['dark',393],['dark',320]]){
 const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width,height:width===320?640:852},colorScheme,reducedMotion:width===320?'reduce':'no-preference'})
 await useAuditFixture(ctx,base)
 if(indigo) await ctx.addInitScript(()=>localStorage.setItem('tms-driver-theme','indigo'))
 const p=await ctx.newPage()
 p.setDefaultTimeout(50000)
 const prefix=(indigo?'indigo-':'')+colorScheme+'-'+width+'-exception-'
 const snap=async name=>{
   await p.waitForTimeout(700)
   // On a loaded GPU the last row can still be fading in after the panel settles.
   if(['type','stage','selected'].includes(name)){
     await p.waitForFunction(()=>{
       const rows=[...document.querySelectorAll('.mobile-select__option')].filter(el=>el.offsetWidth)
       return rows.length>0 && rows.every(el=>Number(getComputedStyle(el).opacity)>.99)
     })
   }
   await p.screenshot({path:join(dir,prefix+name+'.png')})
 }
 const field=name=>p.locator('#driver-exception-'+name)
 const options=p.locator('.mobile-select__option:visible')
 try{
 await p.goto(base+'/#/pages/login/index',{waitUntil:'domcontentloaded',timeout:130000})
 await p.locator('input').first().fill(fixtureAccount)
 await p.locator('input').nth(1).fill(fixturePassword)
 await p.locator('.login-form__button').first().click()
 await p.locator('.bottom-nav__bar:visible').first().waitFor()
 await p.goto(base+'/?audit=1#/pages/mine/exception?id='+auditWaybills.pending,{waitUntil:'domcontentloaded',timeout:90000})
 await field('type').waitFor()
 if(indigo) await p.locator('.tms-theme-indigo:visible').last().waitFor()
 await snap('rest')
 console.log(prefix,await p.locator('.mobile-picker-trigger:visible').evaluateAll(es=>es.map(e=>[e.id,e.clientHeight,getComputedStyle(e).paddingLeft,e.dataset.mobilePopup,e.hasAttribute('data-glass-ready')])))
 for(const key of ['waybill','type','stage','time']){
   const style=await field(key).evaluate(e=>[e.offsetHeight,getComputedStyle(e).paddingLeft,e.hasAttribute('data-glass-ready')])
   assert.deepEqual(style,[48,'20px',width!==320])
 }
 p.setDefaultTimeout(14000)
 for(const [key,value] of [['type','延误'],['stage','在途']]){
   const trigger=field(key)
   await trigger.tap()
   await options.first().waitFor()
   await snap(key)
   const menu=p.locator('.mobile-sheet-frame--menu:visible .mobile-sheet-frame__surface')
   assert.equal(await menu.count(),1)
   const first=await options.first().boundingBox()
   const anchor=await trigger.boundingBox(),box=await menu.boundingBox()
   console.log(key,anchor,box,first)
   assert.equal(first.height,40)
   assert.equal(box.height,key==='type'?172:132)
   assert.ok(Math.abs(Math.abs(box.y-anchor.y)-(box.y>anchor.y?anchor.height:box.height)-12)<1)
   assert.ok(Math.abs(box.width-anchor.width)<2 && box.y>=0 && box.y+box.height<=p.viewportSize().height)
   await options.filter({hasText:value}).first().tap()
   await options.first().waitFor({state:'hidden'})
   assert.ok((await trigger.innerText()).includes(value))
 }
 await snap('chosen')
 await field('type').tap()
 await options.first().waitFor()
 await snap('selected')
 const activeOption=p.locator('.mobile-select__option--selected:visible')
 assert.match(await activeOption.innerText(),/延误/)
 assert.deepEqual(await activeOption.evaluate(el=>{
   const style=getComputedStyle(el)
   return [style.backgroundColor,style.borderRadius,style.fontWeight]
 }),[colorScheme==='dark'?'rgba(255, 255, 255, 0.12)':'rgba(0, 0, 0, 0.08)','16px','600'])
 await p.keyboard.press('Escape')
 await options.first().waitFor({state:'hidden'})
 await p.locator('#driver-exception-type-group .mobile-select__clear').tap()
 assert.match(await field('type').innerText(),/请选择/)
 await field('waybill').tap()
 await options.first().waitFor()
 await snap('waybill')
 await options.first().tap()
 await options.first().waitFor({state:'hidden'})
 await field('time').tap()
 await p.getByText('选择发生时间',{exact:true}).last().waitFor()
 await snap('time')
 await p.keyboard.press('Escape')
 await p.getByText('选择发生时间',{exact:true}).last().waitFor({state:'hidden'})
 const description=p.locator('textarea:visible').last()
 await description.tap()
 await snap('focus')
 const surface=await description.evaluate(e=>{
   const group=e.closest('.mobile-field__textarea-wrap')
   return [group?.getAttribute('data-glass-host'),getComputedStyle(group).borderRadius,getComputedStyle(group).outlineStyle,getComputedStyle(e.parentElement).outlineStyle, getComputedStyle(group.closest('.driver-card')).borderRadius]
 })
 assert.deepEqual(surface,[width===320?null:'input','24px','none','none','28px'])
 await description.fill('仅在本地表单中填写的测试说明。'.repeat(10))
 await p.locator('#driver-exception-freight-group input').fill('100.50')
 await snap('input')
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 console.log('PASS',prefix)
 } catch(e){await snap('failed');throw e}finally{await ctx.close()}
}
}finally{await browser.close()}
