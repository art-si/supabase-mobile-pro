// Direct H5 runs, independent of the paired reference iframes.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
const out=join(import.meta.dirname,'../artifacts/glass-controls')
const browser=await chromium.launch(process.env.GLASS_CHROME?{channel:'chrome'}:{})
const errors=[]
try {
  const page=await browser.newPage({viewport:{width:320,height:610},hasTouch:true,isMobile:true,colorScheme:'dark',reducedMotion:'reduce'})
  page.on('pageerror',e=>{console.error(e.message.slice(0,180));errors.push(e.message)})
  page.setDefaultTimeout(90000)
  const open=async (kind,example='glass-'+kind+'-basic')=>{
    await page.goto('http://127.0.0.1:18774/?component='+kind+'&example='+example,{waitUntil:'domcontentloaded'})
    await page.locator('.paired.'+example).waitFor()
    await page.waitForTimeout(400)
  }
  await open('menu')
  await page.locator('[aria-label="More"]').last().tap()
  await page.locator('[data-glass-branch]').tap()
  await page.getByText('Archive',{exact:true}).waitFor()
  await page.waitForTimeout(650)
  const menu=await page.locator('.mobile-sheet-frame__surface:visible').evaluateAll(els=>els.map(e=>{
    const r=e.getBoundingClientRect()
    return [r.left,r.top,r.right,r.bottom]
  }))
  console.log('320px menu',menu)
  await page.screenshot({path:join(out,'dark-320-layers-menu.png')})
  assert.equal(menu.length,2)
  assert.ok(menu[0][2]<=menu[1][0] || menu[1][2]<=menu[0][0])
  assert.ok(menu.every(([left,top,right,bottom])=>left>=0 && top>=0 && right<=320 && bottom<=610))
  await page.getByText('New folder…',{exact:true}).tap()
  await page.locator('.mobile-sheet-frame__surface:visible').first().waitFor({state:'hidden',timeout:4000})
  await open('toast')
  const trigger=page.locator('.kit-open')
  const cards=page.locator('.glass-toast')
  const hit=async()=>{await trigger.tap();await cards.first().waitFor()}
  await hit()
  const session=await page.context().newCDPSession(page)
  const touch=async(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y}]})
  async function swipe(dy,cancel=false) {
    await touch('touchStart',138,56)
    for (let i=1;i<=6;i++) {
      await touch('touchMove',138,56+dy*i/6)
      await page.waitForTimeout(30)
    }
    await touch(cancel?'touchCancel':'touchEnd')
    await page.waitForTimeout(280)
  }
  await swipe(62)
  assert.equal(await cards.count(),1)
  await swipe(-48,true)
  assert.equal(await cards.count(),1)
  await swipe(-48)
  await cards.first().waitFor({state:'hidden',timeout:1500})
  console.log('PASS rejected direction, cancel, swipe away')
  await hit()
  await hit()
  await trigger.focus()
  await page.keyboard.press('F6')
  console.log('keyboard focus',await page.evaluate(()=>[document.activeElement?.tagName,document.activeElement?.className,document.querySelectorAll('.glass-toast').length,document.querySelector('.glass-toaster')?.getAttribute('data-listed')]))
  await page.locator('[data-listed="true"]').waitFor({timeout:2200})
  await page.screenshot({path:join(out,'dark-320-layers-list.png')})
  await page.waitForTimeout(5200)
  assert.equal(await cards.count(),2)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(320)
  assert.equal(await cards.count(),1)
  await page.keyboard.press('Escape')
  await cards.first().waitFor({state:'hidden',timeout:1500})
  assert.ok(await trigger.evaluate(el=>el===document.activeElement))
  console.log('PASS F6, focus pause, Escape, focus restored')
  await hit()
  await cards.first().waitFor({state:'hidden',timeout:7000})
  console.log('PASS timeout without focus')
  assert.deepEqual(errors,[])
} finally { await browser.close() }
