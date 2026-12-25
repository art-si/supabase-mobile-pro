// Run preview-glass-reference and the Pro fixture first. Use independent
// pages: touching the second frame would otherwise dismiss the first list.
// The browser clock measures the engine's trajectory, not device frame rate.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const output = join(import.meta.dirname, '../artifacts/glass-controls/select-flow/paired')
mkdirSync(output, {recursive:true})
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const times = [16,32,64,96,128,160,192,224,256,288,320,352,384,416,448,480,512,560,624,720,912]

function measure(trigger) {
  const panel = document.querySelector('[data-glass-popup]')
  const list = panel?.querySelector('[role=listbox],[data-glass-list]')
  const rows = Array.from(panel?.querySelectorAll('[role=option],[data-glass-item]') ?? [])
  const visibility = list ? Number(getComputedStyle(list).opacity) : 0
  return {
    expanded:trigger.getAttribute('aria-expanded') === 'true',
    value:trigger.innerText.trim(),
    selected:rows.findIndex(el => el.matches('[data-selected],[aria-pressed=true]')),
    focusReturned:document.activeElement === trigger,
    checked:rows.findIndex(el => el.querySelector('.mobile-selection-mark--selected')),
    rows:rows.map(el => {
      const {x,y,width,height} = el.getBoundingClientRect()
      const opacity = Number(getComputedStyle(el).opacity)
      return {x,y,width,height,opacity,visible:opacity * visibility}
    }),
  }
}

async function record(theme, side) {
  const page = await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,colorScheme:theme})
  const errors = [], samples = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(90000)
  try {
    await page.clock.install()
    await page.goto('http://127.0.0.1:18780/#select',{waitUntil:'domcontentloaded'})
    const root = side ? '#right' : '#left'
    const frame = page.frameLocator(root)
    const trigger = frame.locator(side ? '#glass-city' : '[data-glass-anchor]').first()
    await trigger.locator(':scope > canvas').waitFor()
    await page.waitForTimeout(1000)
    const box = await page.locator(root).boundingBox()
    const clip = {x:box.x, y:box.y+164, width:393, height:368}
    assert.equal(await frame.locator('vite-error-overlay').count(),0)
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()) + 1500))
    await page.clock.runFor(1300)
    const cdp = await page.context().newCDPSession(page)
    async function tap(target) {
      const r = target ? await target.boundingBox() : {x:box.x+25,y:box.y+215,width:0,height:0}
      assert.ok(r,'missing touch target')
      const point = {id:1,x:r.x+r.width/2,y:r.y+r.height/2}
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }
    for (const phase of ['open','pick','again','outside']) {
      const opening = phase === 'open' || phase === 'again'
      if (opening) await tap(trigger)
      else if (phase === 'pick') await tap(frame.locator(side ? '.mobile-select__option' : '[role=option]').nth(1))
      else await tap()
      let elapsed = 0
      for (const ms of times) {
        await page.clock.runFor(ms-elapsed)
        elapsed = ms
        const sample = await trigger.evaluate(measure)
        samples.push({phase,ms,...sample})
        if ([16,64,96,224,352,512,624,912].includes(ms))
          await page.screenshot({clip,path:join(output,[theme,side,phase,ms].join('-')+'.png')})
      }
      const end = samples.at(-1)
      console.log(theme,side,phase,end.value,end.expanded,end.selected)
      assert.equal(end.expanded,opening)
      if (phase !== 'open') assert.match(end.value,/Express/)
      if (opening) {
        assert.equal(end.rows.length,4)
        assert.equal(end.rows[3].opacity,.4)
        assert.equal(end.selected,phase === 'again' ? 1 : -1)
        if (side) assert.equal(end.checked,end.selected)
      }
      await page.clock.runFor(800)
    }
    assert.deepEqual(errors,[])
    return samples
  } finally {
    writeFileSync(join(output,theme+'-'+side+'.json'),JSON.stringify(samples,null,2))
    await page.close()
  }
}

function compare(theme, official, pro) {
  assert.equal(official.length,4*times.length)
  assert.equal(pro.length,official.length)
  for (const [index,sample] of official.entries()) {
    const actual = pro[index]
    const where = [theme,sample.phase,sample.ms].join(' ')
    assert.equal(sample.phase,actual.phase)
    assert.equal(sample.ms,actual.ms)
    for (let i=0;i<4;i++) {
      const a = sample.rows[i], b = actual.rows[i]
      // The two hosts may remove an already invisible panel at different times.
      assert.equal(a?.visible ?? 0,b?.visible ?? 0,where+' opacity row '+i)
      if (a?.visible) for (const key of ['x','y','width','height']) {
        assert.ok(Math.abs(a[key]-b[key]) < .01,where+' row '+i+' '+key+' '+a[key]+' vs '+b[key])
      }
    }
  }
  console.log('PASS',theme,official.length,'samples, 4 rows, opening, selecting, reopening, outside touch')
}

try {
  for (const theme of ['light','dark']) {
    const official = await record(theme,0)
    const pro = await record(theme,1)
    compare(theme,official,pro)
  }
} finally { await browser.close() }
