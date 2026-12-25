// Use a local Pro H5 preview. Switch OS settings on the same set of buttons.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
try {
  for (const colorScheme of ['light','dark']) {
    const p = await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,colorScheme})
    p.setDefaultTimeout(20000)
    const errors = []
    p.on('pageerror',err=>errors.push(err.message))
    await p.goto('http://127.0.0.1:'+(Number(process.env.GLASS_KIT_PORT)||18774)+'/?component=date-reel&example=glass-date-reel-basic',{waitUntil:'domcontentloaded'})
    const buttons = p.locator('.kit-reel__buttons .mobile-action')
    await buttons.first().waitFor()
    assert.equal(await buttons.count(),3)
    const lenses = buttons.locator(':scope > canvas')
    async function check(mode,count) {
      await p.emulateMedia(mode)
      // Both motion modes have three canvases. Let the MediaQueryList
      // change event run before testing the newly mounted set.
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      await p.waitForFunction(expected=>{
        const controls = Array.from(document.querySelectorAll('.kit-reel__buttons .mobile-action'))
        return controls.length===3 && controls.every(el=>
          el.querySelectorAll('canvas').length === expected &&
          (!expected || el.hasAttribute('data-glass-paint')))
      },count ? 1 : 0)
      assert.equal(await lenses.count(),count)
      console.log(colorScheme,JSON.stringify(mode),count)
    }
    await check({reducedMotion:'no-preference'},3)
    await check({reducedMotion:'reduce'},3)
    await p.waitForTimeout(500)
    const button=buttons.nth(1)
    const pixels=()=>button.locator('canvas').evaluate(c=>c.toDataURL())
    const start=await pixels(),box=await button.boundingBox()
    const session=await p.context().newCDPSession(p)
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]})
    await p.waitForTimeout(250)
    assert.deepEqual(await button.boundingBox(),box)
    assert.ok(await pixels()===start,'moving highlight with reduced motion')
    await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
    await check({reducedMotion:'reduce',forcedColors:'active'},0)
    await buttons.last().tap()
    await p.locator('.kit-reel__result').filter({hasText:/\d/}).waitFor()
    await check({reducedMotion:'reduce',forcedColors:'none'},3)
    await check({reducedMotion:'no-preference',contrast:'more'},0)
    await check({reducedMotion:'no-preference',contrast:'no-preference'},3)
    await check({reducedMotion:'reduce'},3)
    await check({reducedMotion:'no-preference'},3)
    assert.deepEqual(errors,[])
    await p.close()
    console.log('PASS',colorScheme)
  }
} finally { await browser.close() }
