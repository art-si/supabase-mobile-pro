// Exercise the real signature drawer with an in-memory waybill and isolated transport.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'
process.env.TMS_AUDIT_FIXTURE='1'
process.env.TMS_AUDIT_STATE='drafts'
process.env.TMS_AUDIT_DETAIL_STATUS='unloading'
const {fixtureAccount,fixturePassword,useAuditFixture}=await import('../modules/supabase-mobile-tms-driver/scripts/audit-fixture.mjs')
assert.equal(fixtureAccount,'fixture-driver')
const base='http://127.0.0.1:18772'
const dir=join(import.meta.dirname,'../artifacts/glass-controls')
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch(process.env.GLASS_CHROME?{channel:'chrome'}:{})
try {
  for(const colorScheme of ['light','dark']){
    const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:393,height:852},colorScheme,serviceWorkers:'block'})
    await ctx.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort())
    await useAuditFixture(ctx,base)
    const page=await ctx.newPage()
    const wait=ms=>page.waitForTimeout(ms)
    const shot=name=>page.screenshot({path:join(dir,'slide-'+colorScheme+'-driver-'+name+'.png')})
    let calls=0
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if(r.method()==='POST' && r.url().includes('/rpc/tms_sign_waybill'))calls++})
    page.setDefaultTimeout(60000)
    try {
      await page.goto(base+'/#/pages/login/index',{waitUntil:'domcontentloaded',timeout:125000})
      await page.locator('input').nth(0).fill(fixtureAccount)
      await page.locator('input').nth(1).fill(fixturePassword)
      await page.locator('.login-form__button').first().click()
      await page.locator('.bottom-nav__bar:visible').first().waitFor()
      await page.goto(base+'/?slide=1#/pages/waybill/detail?id=9ca1a6d0-a3f9-45fb-adea-53ffbddf3715',{waitUntil:'domcontentloaded',timeout:120000})
      await page.getByRole('button',{name:'办理签收',exact:true}).click()
      const track=page.locator('#waybill-sign-slide')
      await track.waitFor()
      await track.locator('canvas').waitFor()
      const field=page.locator('#signature-signer input:visible, input#signature-signer:visible').first()
      await field.fill('')
      await field.blur()
      await wait(450)
      assert.equal(await track.getAttribute('aria-disabled'),'true')
      await shot('disabled')
      await field.fill('测试签收人')
      await field.blur()
      await wait(650)
      assert.notEqual(await track.getAttribute('aria-disabled'),'true')
      const session=await ctx.newCDPSession(page)
      const drag=async (fraction,end,photo)=>{
        const r=await track.boundingBox()
        assert.ok(r.y>=0 && r.y+r.height<=853 && r.x>=0 && r.x+r.width<=394)
        const contact=async(type,v)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:v===null?[]:[{x:r.x+r.height/2+(r.width-r.height)*fraction*v,y:r.y+r.height/2,id:1}]})
        await contact('touchStart',0)
        for(let i=1;i<=10;i++){await contact('touchMove',i/10);await wait(22)}
        await wait(520)
        if(photo)await shot(photo)
        assert.equal(calls,0)
        assert.equal(await track.getAttribute('data-state'),'idle')
        assert.ok(Number(await track.getAttribute('aria-valuenow'))>=fraction*100-2)
        await contact(end,null)
      }
      await drag(.42,'touchEnd','held')
      await wait(1150)
      assert.equal(await track.getAttribute('aria-valuenow'),'0')
      await drag(1,'touchCancel','cancel')
      await wait(1150)
      assert.equal(calls,0)
      assert.equal(await track.getAttribute('aria-valuenow'),'0')
      await track.tap()
      const cancel=page.getByText('返回检查',{exact:true}).last()
      await cancel.waitFor({timeout:5500})
      await shot('dialog')
      await cancel.tap()
      await cancel.waitFor({state:'hidden'})
      await wait(800)
      await drag(1,'touchEnd','end')
      await track.waitFor({state:'hidden',timeout:13000})
      await wait(700)
      assert.equal(calls,1)
      assert.deepEqual(errors,[])
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),393)
      console.log('PASS',colorScheme,'disabled, return, cancellation, dialog and exactly one fixture call on release')
    } catch(e){
      console.error('signature drawer',colorScheme,calls,errors,(await page.locator('body').innerText()).slice(-210))
      await shot('failure')
      throw e
    } finally {await ctx.close()}
  }
} finally {await browser.close()}
