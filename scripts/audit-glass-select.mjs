// Run both local preview servers before this audit. No business accounts are used.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const out = join(import.meta.dirname, '../artifacts/glass-controls')
mkdirSync(out, { recursive:true })
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const evidence = {}
// The mobile treatment adds a tick without moving the official row label.
// Check the painted strokes as well as the accessible state on each reopen.
async function checkMarks(rows, selected) {
  const marks = await rows.evaluateAll(items => items.map(row => {
    const ink = row.querySelector('.mobile-selection-mark__ink')
    const tick = ink.querySelector('.mobile-check-mark').getBoundingClientRect()
    const rect = row.getBoundingClientRect()
    const label = row.querySelector('.mobile-select__option-label').getBoundingClientRect()
    const style = getComputedStyle(ink)
    return {
      checked:row.getAttribute('aria-pressed') === 'true',
      opacity:Number(style.opacity), motion:style.animationName,
      strokes:[...ink.querySelectorAll('.mark-stroke')].filter(el => el.getBoundingClientRect().width > 0).length,
      center:Math.abs(rect.top + rect.height / 2 - tick.top - tick.height / 2),
      right:rect.right - tick.right, gap:tick.left - label.right, width:tick.width,
      label:[label.left - rect.left, label.width],
    }
  }))
  assert.equal(marks.length,4)
  for (const [index,mark] of marks.entries()) {
    assert.equal(mark.checked,index === selected)
    assert.equal(mark.opacity,Number(index === selected))
    if (!mark.checked) continue
    assert.equal(mark.strokes,2)
    assert.ok(mark.center <= 1 && mark.right >= 0 && mark.right <= 24 && mark.gap >= 0,JSON.stringify(mark))
    assert.ok(Math.abs(mark.width - 22) < 1)
    assert.notEqual(mark.motion,'none')
  }
  return marks.map(mark => mark.label)
}
async function measure(frame, official, touch = true) {
  const activate = el => touch ? el.tap() : el.click()
  const trigger = frame.locator(official ? '[data-glass-anchor]' : '#glass-city').first()
  const menu = frame.locator('[data-glass-popup]:visible').first()
  await trigger.waitFor()
  await trigger.evaluate(node => node.scrollIntoView({ block:'center' }))
  await trigger.locator(':scope > canvas').waitFor()
  const initial = await trigger.boundingBox()
  await activate(trigger)
  await menu.waitFor()
  const items = menu.locator(official ? '[role=option]' : '.mobile-select__option')
  await items.nth(3).waitFor()
  await menu.evaluate(async el => {
    const limit = performance.now() + 8000
    while (Number(el.style.getPropertyValue('--glass-out')) < .99 && performance.now() < limit) {
      await new Promise(done => requestAnimationFrame(done))
    }
  })
  await frame.locator('body').evaluate(() => new Promise(done => setTimeout(done,800)))
  const anchor = await trigger.boundingBox()
  const box = await menu.boundingBox()
  assert.ok(Math.abs(anchor.y - initial.y) < 2, 'Opening displaced the trigger')
  assert.ok(Math.abs(anchor.width - box.width) < 1, 'Menu should fit the trigger')
  const style = await trigger.evaluate(el => {
    const s = getComputedStyle(el)
    return { height:el.offsetHeight, font:s.fontSize, weight:s.fontWeight, padding:[s.paddingLeft,s.paddingRight] }
  })
  const metrics = {
    ...style, gap:Math.round(box.y - anchor.y - anchor.height),
    menuHeight:Math.round(box.height),
    radius:await menu.evaluate(el => getComputedStyle(el).borderTopLeftRadius),
    rows:await items.evaluateAll(rows => rows.map(el => {
      const s = getComputedStyle(el)
      return [el.offsetHeight,s.fontSize,s.borderRadius,s.opacity]
    })),
  }
  assert.equal(metrics.rows.length,4)
  assert.equal(metrics.rows.at(-1)[3],'0.4')
  await activate(items.nth(1))
  await menu.waitFor({ state:'hidden' })
  assert.match(await trigger.innerText(),/Express/)
  return { width:anchor.width, metrics }
}
try {
  for (const colorScheme of ['light','dark']) {
    const url = 'http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780) + '/#select'
    const desktop = await browser.newPage({ viewport:{width:1080,height:1080}, colorScheme })
    await desktop.goto(url,{waitUntil:'domcontentloaded'})
    await desktop.frameLocator('#right').locator('#glass-city').waitFor()
    await desktop.waitForTimeout(800)
    const reference = await measure(desktop.frameLocator('#left'),true,false)
    const mouse = await measure(desktop.frameLocator('#right'),false,false)
    assert.deepEqual(mouse,reference)
    await desktop.close()
    const page = await browser.newPage({ hasTouch:true, viewport:{width:1080,height:1080}, colorScheme })
    page.setDefaultTimeout(60000)
    page.on('pageerror',e=>console.error(e.message))
    await page.goto(url,{waitUntil:'domcontentloaded'})
    const left = page.frameLocator('#left')
    const right = page.frameLocator('#right')
    await right.locator('#glass-city').waitFor()
    await page.waitForTimeout(800)
    const upstream = await measure(left,true)
    const pro = await measure(right,false)
    // One deliberate phone adaptation. Increase only the 40px rows and
    // account for precisely that difference in the popup height.
    const target = 44
    const expected = structuredClone(upstream.metrics)
    for (const row of expected.rows) {
      assert.equal(row[0],40)
      expected.menuHeight += target - row[0]
      row[0] = target
    }
    assert.deepEqual(pro.metrics,expected)
    assert.equal(pro.width,upstream.width)
    const a=left.locator('[data-glass-anchor]').first(), b=right.locator('#glass-city')
    const rowsA=left.locator('[role=option]'), rowsB=right.locator('.mobile-select__option:visible')
    const capture=async name=>{
      await page.waitForTimeout(880)
      const box=await page.locator('#left').boundingBox()
      const source=await page.locator(name==='official'?'#left':'#right').boundingBox()
      await page.screenshot({path:join(out,colorScheme+'-select-'+name+'.png'),clip:{x:source.x,y:box.y+190,width:393,height:350}})
    }
    await capture('filled')
    await a.tap()
    await rowsA.nth(1).waitFor()
    await page.waitForTimeout(950)
    const selectedStyle=row=>row.evaluate(e=>{
      const s=getComputedStyle(e)
      // Tailwind outputs OKLab. Compare the rendered sRGB bytes with Pro's rgba().
      const ctx=document.createElement('canvas').getContext('2d')
      ctx.fillStyle=s.backgroundColor
      ctx.fillRect(0,0,1,1)
      return [e.innerText.trim(),e.offsetHeight,s.fontSize,s.fontWeight,s.borderRadius,Array.from(ctx.getImageData(0,0,1,1).data)]
    })
    await rowsA.nth(1).hover()
    await capture('official')
    const leftStyle=await selectedStyle(rowsA.nth(1))
    await b.tap()
    await rowsB.nth(1).waitFor()
    await capture('reopened')
    const selectedLabels=await checkMarks(rowsB,1)
    const rightStyle=await selectedStyle(rowsB.nth(1))
    console.log('selected',colorScheme,leftStyle,rightStyle)
    assert.deepEqual(rightStyle,[leftStyle[0],target,...leftStyle.slice(2)])
    assert.ok(rightStyle.at(-1)[3]>0)
    assert.equal(await rowsB.nth(1).getAttribute('aria-pressed'),'true')
    assert.ok(await rowsB.nth(3).isDisabled())
    await rowsB.nth(1).focus()
    await rowsB.nth(1).press('End')
    console.log('keyboard focus',await b.evaluate(()=>document.activeElement?.textContent?.slice(0,36)))
    assert.ok(await rowsB.nth(2).evaluate(e=>e===document.activeElement))
    await page.keyboard.press('Escape')
    await rowsB.first().waitFor({state:'hidden'})
    await right.locator('.mobile-select__clear').tap()
    assert.match(await b.innerText(),/Choose a speed/)
    assert.equal(await rowsB.count(),0)
    await b.tap()
    await rowsB.nth(1).waitFor()
    await capture('cleared')
    assert.deepEqual(await checkMarks(rowsB,-1),selectedLabels)
    assert.equal(await rowsB.count(),4)
    assert.equal(await right.locator('.mobile-select__option--selected:visible').count(),0)
    // Probe the first pixel inside the second item's upper edge.
    await rowsB.nth(1).tap({position:{x:36,y:1}})
    await rowsB.first().waitFor({state:'hidden'})
    assert.match(await b.innerText(),/Express/)
    await b.press('Delete')
    assert.match(await b.innerText(),/Choose a speed/)
    pro.selected=rightStyle
    upstream.selected=leftStyle
    evidence[colorScheme] = { upstream, pro, desktop:{reference,mouse} }
    console.log('PASS',colorScheme,'Select',JSON.stringify(pro.metrics))
    await page.close()
  }
  writeFileSync(join(out,'select-parity.json'),JSON.stringify(evidence,null,2))
} catch(error) {
  console.error(error)
  throw error
} finally {
  await browser.close()
}
