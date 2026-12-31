// Run against both preview servers. Test focus independently from the
// checked row: moving the highlight must not commit until Enter.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'

const output = join(import.meta.dirname,'../artifacts/glass-controls/select-flow')
mkdirSync(output,{recursive:true})
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const keys = ['End','Home','PageDown','PageUp','ArrowUp','ArrowDown','ArrowDown','ArrowDown',
  'ArrowDown','ArrowDown','e','Enter','s','s','ArrowUp','s','a','Enter','Home','Escape','p','e']
async function record(side) {
  const page=await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true})
  const errors=[], results=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 90000)
  try {
    await page.clock.install()
    await page.goto('http://127.0.0.1:18780/#select',{waitUntil:'domcontentloaded'})
    const frame=page.frameLocator(side?'#right':'#left')
    const trigger=frame.locator(side?'#glass-city':'[data-glass-anchor]').first()
    await trigger.locator(':scope > canvas').waitFor()
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+1500))
    await page.clock.runFor(1200)
    await trigger.focus()
    for (const key of keys) {
      await page.keyboard.press(key)
      const wait=['Escape','Enter','ArrowUp','End','Home'].includes(key) ? 900 : 128
      await page.clock.runFor(wait)
      const step=await trigger.evaluate(el=>{
        const list=Array.from(document.querySelectorAll('[role=option],.mobile-select__option'))
        const active=document.activeElement
        const open=el.getAttribute('aria-expanded')==='true'
        const value=el.querySelector('.mobile-picker-trigger__value')?.innerText || el.innerText
        const focus=active===el?'button':list.indexOf(active)
        const checked=open?list.findIndex(n=>n.matches('[data-selected],[aria-pressed=true]')):null
        return {value:value.trim(),open,focus,checked}
      })
      results.push({key,...step})
      console.log(side,key,step)
      assert.notEqual(step.focus,3,'disabled row must never receive focus')
    }
    if (side) {
      const before=await trigger.innerText()
      await trigger.evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{
        key:'s',bubbles:true,cancelable:true,isComposing:true
      })))
      await page.clock.runFor(100)
      assert.equal(await trigger.innerText(),before)
      await page.keyboard.press('Delete')
      await page.clock.runFor(100)
      assert.equal(await trigger.innerText(),before)
    }
    assert.deepEqual(errors,[])
    return results
  } finally {
    writeFileSync(join(output,'keyboard-'+side+'.json'),JSON.stringify(results,null,2))
    await page.close()
  }
}
try {
  const official=await record(0)
  const pro=await record(1)
  assert.equal(official[0].focus,2)
  assert.equal(official[12].value,'Same day')
  assert.equal(official[13].value,'Standard')
  assert.equal(official[19].value,'Same day')
  assert.deepEqual(pro,official)
  console.log('PASS',keys.length,'keyboard states, IME guard and non-clearable selection')
} finally { await browser.close() }
