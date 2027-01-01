// Use the H5 control preview. Resizing Chromium exercises layout changes,
// without claiming evidence about a phone's software keyboard.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const output = process.env.GLASS_AUDIT_DIR || 'artifacts/glass-controls/select-viewport'
const url = new URL('?component=select&example=glass-select-search',
  process.env.GLASS_PREVIEW || 'http://127.0.0.1:18774/')
mkdirSync(output, { recursive:true })
const browser = await chromium.launch({
  ...(process.env.GLASS_CHROME ? { channel:'chrome' } : {}),
  timeout:Number(process.env.GLASS_TIMEOUT) || 120000,
})
const results = []
try {
  for (const [width,height,colorScheme] of [[320,640,'dark'],[393,852,'light']]) {
    const page = await browser.newPage({
      viewport:{ width,height }, isMobile:true, hasTouch:true, colorScheme,
      reducedMotion:width===393?'reduce':'no-preference', serviceWorkers:'block',
    })
    const errors = []
    page.on('pageerror',error => errors.push(error.message))
    page.setDefaultTimeout(30000)
    const trigger = page.locator('#glass-cities').first()
    const input = page.locator('.mobile-select__search input:visible')
    const choices = page.locator('.mobile-select__option:visible')
    const popup = page.locator('.mobile-sheet-frame--menu .mobile-sheet-frame__surface:visible')
    const checkpoints = []
    const snapshot = async (name, floating) => {
      await popup.waitFor({ state:floating?'visible':'hidden' })
      await input.waitFor()
      await page.waitForTimeout(700)
      const geometry = await input.evaluate(field => {
        const panel = field.closest('.mobile-sheet-frame__surface')
        const rect = panel.getBoundingClientRect()
        const box = field.getBoundingClientRect()
        const visible = row => {
          const r = row.getBoundingClientRect()
          return r.top >= 0 && r.bottom <= innerHeight+1 &&
            row.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        }
        return {
          height:innerHeight, panel:[rect.top,rect.bottom], field:[box.top,box.bottom],
          focused:field===document.activeElement, options:[...panel.querySelectorAll('.mobile-select__option')].filter(visible).length,
          overflow:document.documentElement.scrollWidth-innerWidth,
        }
      })
      checkpoints.push({name,...geometry})
      await page.screenshot({ path:join(output,width+'-'+name+'.png') })
      assert.equal(geometry.overflow,0)
      assert.ok(geometry.panel[0]>=-1 && geometry.panel[1]<=geometry.height+1,JSON.stringify(geometry))
      assert.ok(geometry.field[0]>=0 && geometry.field[1]<=geometry.height)
      assert.ok(geometry.focused && geometry.options>0,JSON.stringify(geometry))
      assert.equal(await input.inputValue(),'Japan')
    }
    try {
      await page.goto(url.href,{ waitUntil:'domcontentloaded',timeout:120000 })
      await trigger.tap()
      await input.fill('Japan')
      await choices.nth(2).waitFor()
      const field = await input.elementHandle()
      await snapshot('open',true)
      await page.setViewportSize({width,height:height-250})
      await snapshot('short',false)
      await page.setViewportSize({width,height})
      await snapshot('restored',true)
      assert.ok(await input.evaluate((node,original)=>node===original,field))
      await page.setViewportSize({width,height:height-250})
      await snapshot('second-short',false)
      await choices.getByText('Kyoto',{exact:true}).first().tap()
      await input.waitFor({state:'hidden'})
      await page.setViewportSize({width,height})
      await trigger.getByText('Kyoto',{exact:true}).waitFor()
      await trigger.tap()
      await popup.waitFor()
      assert.equal(await input.inputValue(),'')
      await page.keyboard.press('Escape')
      await popup.waitFor({state:'hidden'})
      await trigger.tap()
      await popup.waitFor()
      assert.deepEqual(errors,[])
      console.log('PASS',colorScheme,width,'search, resize, touch selection, close and reopen')
    } catch (error) {
      await page.screenshot({path:join(output,width+'-failed.png')}).catch(()=>{})
      console.error(error)
      process.exitCode = 1
    } finally {
      results.push({ width,height,colorScheme,checkpoints,errors })
      writeFileSync(join(output,'viewport.json'),JSON.stringify(results,null,2))
      await page.close()
    }
  }
} finally {
  await browser.close()
}
