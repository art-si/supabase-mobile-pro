import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Exercise the two lenses with real pointer streams. A tap alone also works
// when the browser has fallen back to CSS and cannot test the spring.
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
try {
  const page = await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true})
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const demo = new URL(process.env.GLASS_PREVIEW || 'http://127.0.0.1:18774/')
  demo.searchParams.set('example','glass-tab-bar-lens')
  page.setDefaultTimeout(120000)
  await page.goto(demo.href)
  const bars = page.getByRole('tablist')
  await bars.first().waitFor()
  assert.equal(await bars.count(),2)
  const client = await page.context().newCDPSession(page)
  const gesture = (type,x,y) => client.send('Input.dispatchTouchEvent',{
    type, touchPoints: type==='touchStart'||type==='touchMove' ? [{x,y}] : [],
  })
  for (const bar of await bars.all()) {
    await bar.locator('canvas[data-glass-lens]').waitFor({state:'attached'})
    const tabs = bar.getByRole('tab')
    const rect = await bar.boundingBox()
    const y = rect.y + rect.height/2
    const x = rect.x + rect.width/8
    await gesture('touchStart',x,y)
    for(let i=1;i<=8;i++) {
      await gesture('touchMove',x+(390-x)*i/8,y)
      await page.waitForTimeout(35)
    }
    await gesture('touchEnd')
    await tabs.last().evaluate(el => {
      if(el.getAttribute('aria-selected')!=='true') throw Error('Release past the right edge did not select the last tab')
    })
    await page.waitForFunction(id => !document.getElementById(id)?.hasAttribute('data-glass-moving'),await bar.getAttribute('id'))
    await gesture('touchStart',rect.x+rect.width*.875,y)
    await gesture('touchMove',x,y)
    await gesture('touchCancel')
    assert.equal(await tabs.last().getAttribute('aria-selected'),'true')
    console.log('PASS', await bar.getAttribute('aria-label'), 'drag, release and cancel')
  }
  await page.emulateMedia({reducedMotion:'reduce'})
  await bars.first().getByRole('tab').first().tap()
  assert.equal(await bars.first().getByRole('tab').first().getAttribute('aria-selected'),'true')
  assert.equal(await bars.last().getByRole('tab').last().getAttribute('aria-selected'),'true')
  assert.deepEqual(errors,[])
} finally { await browser.close() }
