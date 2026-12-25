// Run with scripts/preview-glass-reference.mjs. Both sides use demo state only.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const out = join(import.meta.dirname, '../artifacts/glass-controls/dialog-pairs')
const ref = 'http://127.0.0.1:' + Number(process.env.GLASS_REFERENCE_PORT || 18780)
const browser = await chromium.launch(process.env.GLASS_CHROME ? { channel:'chrome' } : {})
mkdirSync(out, { recursive:true })
try {
  for (const colorScheme of process.argv[2] ? [process.argv[2]] : ['light', 'dark']) {
    const page = await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,colorScheme})
    const errors = []
    page.setDefaultTimeout(30000)
    page.on('pageerror', e=>errors.push(e.message))
    await page.goto(ref + '/?demo=glass-dialog-basic#dialog',{waitUntil:'domcontentloaded'})
    const left = page.frameLocator('#left'), right = page.frameLocator('#right')
    const a = await page.locator('#left').boundingBox(), b = await page.locator('#right').boundingBox()
    const clip = {x:a.x,y:a.y,width:b.x+b.width-a.x,height:Math.min(740,a.height)}
    const probe = nodes => nodes.map(el=>{
      const s=getComputedStyle(el)
      return { label:el.innerText.trim(), height:el.offsetHeight, fill:s.backgroundColor, color:s.color,
        shadow:s.boxShadow, lens:!!el.querySelector('canvas'), radius:s.borderRadius, duration:s.transitionDuration }
    })
    for(const kind of ['basic','alert','inline','stack']){
      const id='glass-dialog-'+kind
      if(await page.locator('#choose').inputValue()!=='dialog') await page.selectOption('#choose','dialog')
      if(await page.locator('#demo').inputValue()!==id) await page.selectOption('#demo',id)
      const sample=right.locator('.paired.'+id)
      await sample.waitFor()
      const source=left.locator('[data-glass-pick]:visible')
      const actual=right.locator('.mobile-confirm__actions:visible .mobile-action')
      const open=async()=>{
        await left.locator('#root button:visible').first().tap()
        await sample.locator('.sample-btn:visible,.kit-open:visible').first().tap()
        await source.first().waitFor()
        await actual.first().waitFor()
        await page.waitForTimeout(850)
      }
      try{
        await open()
        const expected=await source.evaluateAll(probe), measured=await actual.evaluateAll(probe)
        const file=join(out,colorScheme+'-'+kind)
        await page.screenshot({path:file+'.png',clip})
        writeFileSync(file+'.json',JSON.stringify({expected,measured},null,2))
        console.log(colorScheme,kind,JSON.stringify(measured))
        assert.deepEqual(measured.map(b=>b.label),expected.map(b=>b.label))
        assert.ok(measured.every(b=>b.height===48&&!b.lens&&b.shadow==='none'&&b.duration.includes('0.15s')))
        assert.equal(measured.at(-1).fill, colorScheme==='dark' ? 'rgb(0, 145, 255)' : 'rgb(0, 136, 255)')
        if(kind==='stack') assert.equal(measured[1].color, colorScheme==='dark'?'rgb(255, 66, 69)':'rgb(255, 56, 60)')
        const click=async index=>{
          await source.nth(index).tap()
          if(index===0){
            const rect=await actual.first().boundingBox()
            await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2)
            await page.mouse.down()
            await page.waitForTimeout(280)
            const scale=await actual.first().evaluate(el=>getComputedStyle(el).scale)
            await page.mouse.up()
            assert.equal(scale,'0.97')
          } else await actual.nth(index).tap()
          await source.first().waitFor({state:'hidden'})
          await actual.first().waitFor({state:'hidden'})
          await page.waitForTimeout(540)
        }
        await click(0)
        await open()
        await click(measured.length-1)
        if(kind==='stack'){
          await left.locator('#root button:visible').first().tap()
          await sample.locator('.sample-btn:visible').first().tap()
          await open()
          await click(1)
        }
        console.log('PASS',colorScheme,kind)
      }catch(e){
        await page.screenshot({path:join(out,colorScheme+'-'+kind+'-error.png'),clip})
        throw e
      }
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
} finally {await browser.close()}
