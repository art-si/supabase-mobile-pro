import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'
process.env.TMS_AUDIT_STATE='drafts'
process.env.TMS_AUDIT_FIXTURE='1'
const {useAuditFixture,fixtureAccount,fixturePassword}=await import('../modules/supabase-mobile-tms-driver/scripts/audit-fixture.mjs')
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
 const prefix=(indigo?'indigo-':'')+colorScheme+'-'+width+'-cargo-'
 const snap=async name=>{await p.waitForTimeout(700);await p.screenshot({path:join(dir,prefix+name+'.png')})}
 try{
 await p.goto(base+'/#/pages/login/index',{waitUntil:'domcontentloaded',timeout:130000})
 await p.locator('input').first().fill(fixtureAccount)
 await p.locator('input').nth(1).fill(fixturePassword)
 await p.locator('.login-form__button').first().click()
 await p.locator('.bottom-nav__bar:visible').first().waitFor()
 await p.goto(base+'/?audit=1#/pages/waybill/cargo-operation?id=9ca1a6d0-a3f9-45fb-adea-53ffbddf3715&type=unloading',{waitUntil:'domcontentloaded',timeout:90000})
 const form=p.locator('[aria-labelledby="cargo-weight-title"]')
 const inputs=form.locator('input')
 await inputs.first().waitFor({timeout:28000})
 for(const input of await inputs.all())await input.fill('')
 await p.keyboard.press('Tab')
 await p.locator('#cargo-weight-title').tap()
 if(indigo) await p.locator('.tms-theme-indigo:visible').last().waitFor()
 await snap('rest')
 const surface=await form.evaluate(el=>{
   const style=getComputedStyle(el)
   return {radius:style.borderRadius,shadow:style.boxShadow,fields:[...el.querySelectorAll('.mobile-field__input-wrap--single')].map(e=>{
     const s=getComputedStyle(e)
     return [e.offsetHeight,s.borderRadius,s.getPropertyValue('--glass-inset-field').trim(),e.hasAttribute('data-glass-paint')]
   })}
 })
 assert.equal(surface.radius,'28px')
 assert.match(surface.shadow,/55.9px/)
 assert.equal(surface.fields.length,3)
 for(const [height,radius,inset,painted] of surface.fields){
   assert.equal(height,48)
   assert.equal(radius,'999px')
   assert.equal(inset,'1')
   assert.equal(painted,width!==320)
 }
 for(const [i,v] of ['18.4','33.4','15'].entries()){
   await inputs.nth(i).tap()
   await inputs.nth(i).fill(v)
   await snap('filled-'+i)
   assert.equal(await inputs.nth(i).inputValue(),v)
 }
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 console.log('PASS',prefix)
 } catch(e){await snap('failed');throw e}finally{await ctx.close()}
}
}finally{await browser.close()}
