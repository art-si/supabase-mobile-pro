// Standalone Pro fixture. Exercise real touch input across live OS preference changes.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch(process.env.GLASS_CHROME ? { channel:'chrome' } : {})
async function check(component,colorScheme,software) {
  const page=await browser.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true,colorScheme})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  if(software) await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(name,...args){
      return name==='webgl2' ? null : get.call(this,name,...args)
    }
  })
  const isSwitch=component==='switch'
  const selector=isSwitch?'.glass-setting__track':'.mobile-checkbox__indicator'
  const row=page.locator(isSwitch?'[role=switch]':'.mobile-checkbox').first()
  const track=row.locator(selector)
  const checked=()=>row.getAttribute('aria-checked')
  try{
    await page.goto('http://127.0.0.1:18774/?component='+component+'&example='+component,{waitUntil:'domcontentloaded'})
    await track.waitFor()
    const renderer=software?'canvas2d':'webgl2'
    async function expectTrack(settings,visible){
      await page.emulateMedia(settings)
      await page.waitForFunction(({selector,renderer,visible})=>{
        const host=document.querySelector(selector)
        const nodes=host.querySelectorAll('canvas')
        return visible ? nodes.length===1 && host.hasAttribute('data-glass-track') &&
          nodes[0].dataset.renderer===renderer : !nodes.length && !host.hasAttribute('data-glass-track')
      },{selector,renderer,visible})
    }
    await expectTrack({reducedMotion:'no-preference'},true)
    assert.equal(await checked(),'true')
    const session=await page.context().newCDPSession(page)
    const rect=await track.boundingBox()
    const pointer=(type,dx)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:dx==null?[]:[
      {id:7,x:rect.x+rect.width/2+dx,y:rect.y+rect.height/2}]})
    const image=()=>track.locator('canvas').evaluate(c=>c.toDataURL())
    for(const reducedMotion of ['reduce','no-preference']){
      await expectTrack({reducedMotion},true)
      await page.waitForTimeout(750)
      const start=await image()
      await pointer('touchStart',isSwitch?11:0)
      await page.waitForTimeout(350)
      assert.ok(start!==await image(),component+' press light missing')
      if(isSwitch)await pointer('touchMove',-12)
      await pointer('touchCancel')
      await page.waitForTimeout(480)
      assert.equal(await checked(),'true')
      if(isSwitch){
        await pointer('touchStart',11)
        await pointer('touchMove',-13)
        await pointer('touchEnd')
      }else await track.tap()
      assert.equal(await checked(),'false')
      await row.press('Space')
      assert.equal(await checked(),'true')
    }
    // In solid mode the indicator has pointer-events:none. Touch its actual
    // centre and let hit testing deliver the event to the owning checkbox row.
    async function tapSolid() {
      const box = await track.boundingBox()
      await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
    }
    await expectTrack({reducedMotion:'reduce',forcedColors:'active'},false)
    await tapSolid()
    assert.equal(await checked(),'false')
    await expectTrack({forcedColors:'none',reducedMotion:'reduce'},true)
    await expectTrack({contrast:'more'},false)
    await tapSolid()
    assert.equal(await checked(),'true')
    await expectTrack({contrast:'no-preference',reducedMotion:'no-preference'},true)
    await session.detach()
    assert.deepEqual(errors,[])
    console.log('PASS',component,colorScheme,renderer,'press, cancel, commit, Space and live preferences')
  }finally{await page.close()}
}
try{
  for(const component of ['switch','checkbox'])
    for(const color of ['light','dark'])
      for(const software of [false,true])await check(component,color,software)
}finally{await browser.close()}
