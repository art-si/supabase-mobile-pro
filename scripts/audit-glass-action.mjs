// Start the paired demo and the Pro H5 preview. All actions are local fixtures.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
const output = join(import.meta.dirname, '../artifacts/glass-controls')
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const results = []
try {
  for (const theme of ['light','dark']) {
    const page = await browser.newPage({ viewport:{ width:1040,height:980 },hasTouch:true,colorScheme:theme })
    const errors = []
    page.on('pageerror', e=>errors.push(e.message))
    page.setDefaultTimeout(45000)
    await page.goto('http://127.0.0.1:18780/#switch',{waitUntil:'domcontentloaded'})
    for (const demo of ['action-button','sweep']) {
      await page.selectOption('#choose',demo)
      await page.frameLocator('#right').locator('.paired.glass-'+demo+'-basic').waitFor()
      await page.frameLocator('#left').locator('[data-state="idle"]').first().waitFor()
      await page.waitForTimeout(1250)
      for (const side of ['left','right']) {
        const frame = page.frameLocator('#'+side)
        const action = frame.locator(side==='left' ? 'button[data-state]' : '.glass-action').first()
        const panel = await page.locator('#'+side).boundingBox()
        const trace = []
        const shot = async (state) => {
          const data = await action.evaluate(el=>({
            state:el.dataset.state, width:el.offsetWidth, height:el.offsetHeight,
            overflow:el.ownerDocument.documentElement.scrollWidth-el.ownerDocument.documentElement.clientWidth,
            busy:el.getAttribute('aria-busy')==='true',
            spinner:!!el.querySelector('[data-glass-spin],.glass-action__spin'),
            check:!!el.querySelector('[data-glass-draw],.glass-action__draw'),
            bend:getComputedStyle(el).getPropertyValue('--glass-bend'),
          }))
          trace.push(data)
          assert.equal(data.state,state==='reset'?'idle':state)
          assert.equal(data.height,48)
          // The reference Sweep's absolute 520px decorative grid extends past its 393px frame.
          if (side==='right' || demo!=='sweep') assert.equal(data.overflow,0)
          assert.equal(data.spinner,state==='pending')
          assert.equal(data.busy,state==='pending')
          assert.equal(data.check,state==='success')
          const clip = {x:panel.x+1,y:panel.y+(demo==='sweep'?120:64),width:393,height:280}
          await page.screenshot({clip,path:join(output,[demo,theme,side,state].join('-')+'.png')})
        }
        await shot('idle')
        await action.evaluate(el=>{
          // Hold only the demo's mock request so a slow GPU cannot skip pending in screenshots.
          const win = el.ownerDocument.defaultView
          if (el.getAttribute('aria-label') === 'Deploy to production' || el.textContent.includes('Deploy to production')) {
            const timeout = win.setTimeout
            win.setTimeout = function(fn,delay,...args) {
              if (delay !== 1400) return timeout.call(win,fn,delay,...args)
              win.setTimeout = timeout
              el.finishMock = () => fn(...args)
              return -1
            }
          }
          const changes=[]
          new MutationObserver(() => changes.push(el.dataset.state)).observe(el,{attributes:true,attributeFilter:['data-state']})
          el.recordStates=changes
        })
        await action.tap()
        if (demo==='action-button') {
          await frame.locator('[data-state="pending"]').first().waitFor({ timeout:5000 })
          await page.waitForTimeout(1100)
          await shot('pending')
          await action.evaluate(el=>{ el.click(); el.finishMock() })
        }
        await frame.locator('[data-state="success"]').first().waitFor({timeout:16000})
        await page.waitForTimeout(3150)
        await shot('success')
        const states = await action.evaluate(el=>el.recordStates)
        assert.deepEqual(states,['pending','success'])
        await frame.getByText(demo==='sweep'?'Back to the order':/Start over/).first().tap()
        await page.waitForTimeout(950)
        await shot('reset')
        assert.equal(trace[0].width, trace.at(-1).width)
        console.log('PASS',theme,demo,side,trace.map(x=>x.width),states)
        results.push({theme,demo,side,trace})
      }
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
} finally {
  await browser.close()
  writeFileSync(join(output,'action-frames.json'),JSON.stringify(results,null,2))
}
