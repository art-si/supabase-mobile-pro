// The two iframes render upstream React demos and the Vue consumer, respectively.
// Start preview-mobile-controls.mjs glass and preview-glass-reference.mjs first.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const out = process.env.GLASS_AUDIT_DIR || join(import.meta.dirname, '../artifacts/glass-controls')
mkdirSync(out,{recursive:true})
const browser = await chromium.launch(process.env.GLASS_CHROME ? { channel:'chrome' } : {})
const report = {}
const errors = []
try {
  for (const theme of ['light','dark']) {
    const page = await browser.newPage({ viewport:{width:1040,height:1000}, hasTouch:true, colorScheme:theme })
    page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 60000)
    page.on('pageerror',e => errors.push(e.message))
    const wait = ms => page.waitForTimeout(ms)
    const sides = ['left','right'].map(id => page.frameLocator('#'+id))
    const shot = async (name,height) => {
      const at = await page.locator('#left').boundingBox()
      await page.screenshot({ path:join(out,theme+'-layers-'+name+'.png'), clip:{ x:at.x,y:at.y,width:846,height } })
    }
    const data = report[theme] = {}
    // Keep screenshot and automation latency out of the five-second toast
    // lifetime. Both frames receive the same sequence and elapsed times.
    await page.clock.install()
    await page.goto('http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780) + '/#toast',{waitUntil:'domcontentloaded'})
    const triggers = [sides[0].getByText('Notify',{exact:true}),sides[1].locator('.kit-open')]
    const stacks = [sides[0].locator('[data-glass-toast]'),sides[1].locator('.glass-toast')]
    const tap = el => el.tap()
    const header = name => sides.map(side => side.locator('[aria-label="'+name+'"]').first())
    const all = async (targets) => {for (const el of targets) await tap(el)}
    const compare = async (state,expected) => {
      const boxes = await Promise.all(stacks.map(rows => rows.evaluateAll(els => els.map(el => {
        const r = el.getBoundingClientRect()
        return [r.x,r.y,r.width,r.height]
      }))))
      data[state] = boxes
      console.log(theme,state,JSON.stringify(boxes))
      await shot(state,330)
      for (const list of boxes) assert.equal(list.length,expected)
      boxes[0].forEach((box,i) => box.forEach((value,j) => assert.ok(Math.abs(value-boxes[1][i][j])<=.6,state+' '+i+','+j)))
    }
    await Promise.all(triggers.map(el => el.waitFor()))
    await wait(800)
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+2000))
    const advance = async ms => {
      await page.clock.runFor(ms)
      // CSS transitions use document.timeline independently of JS timers.
      await wait(ms)
    }
    for(let n=0;n<3;n++){
      await all(triggers)
      await advance(120)
    }
    await advance(960)
    await compare('stack',3)
    await all(stacks.map(rows => rows.first().getByText('Hollis joined the board',{exact:true})))
    await advance(580)
    await compare('expanded',3)
    // Uni buttons clip pseudo-elements by default. Check the real hit area
    // without growing the visible 22px corner or moving the toast stack.
    const close = stacks[1].first().locator('.glass-toast__corner')
    for (const control of [close,header('Show less')[1],header('Clear')[1]]) {
      const hits = await control.evaluate(el => {
        const r = el.getBoundingClientRect()
        return [[0,21],[0,-21],[21,0],[-21,0]].map(([dx,dy]) =>
          el.contains(document.elementFromPoint(r.x+r.width/2+dx,r.y+r.height/2+dy)))
      })
      assert.ok(hits.every(Boolean), (await control.getAttribute('aria-label'))+' '+hits)
    }
    await all(header('Show less'))
    await advance(580)
    await compare('folded',3)
    await all(stacks.map(rows => rows.first().getByText('Hollis joined the board',{exact:true})))
    await advance(540)
    await all(header('Clear'))
    await advance(600)
    for (const rows of stacks) await rows.first().waitFor({state:'hidden'})
    // The UI SDK pauses a queue whose window loses focus. Keep each
    // iframe active through its whole timeout before tapping the other.
    for (const [index,trigger] of triggers.entries()) {
      await trigger.focus()
      await tap(trigger)
      await advance(600)
      const rows = stacks[index]
      assert.equal(await rows.count(),1,'fresh notification')
      await page.clock.resume()
      await rows.first().waitFor({state:'hidden',timeout:20000})
      if (index===0) await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+2000))
    }
    await page.selectOption('#choose','menu')
    await sides[1].locator('.paired.glass-menu-basic').waitFor()
    await sides[0].locator('[aria-label="More"]').last().waitFor()
    await wait(900)
    // Moving focus to the second iframe dismisses the first menu.
    for (const [i,side] of sides.entries()) {
      const frame = page.locator(i?'#right':'#left')
      const rows = side.locator(i?'.glass-menu__option:visible':'[role^="menuitem"]:visible')
      await tap(side.locator(i?'.paired.glass-menu-basic .glass-menu__trigger':'#root button[aria-label="More"]'))
      await side.locator('[role="menu"]:visible').first().waitFor()
      await wait(700)
      const move = rows.filter({hasText:'Move to'})
      const archive = rows.filter({hasText:'Archive'})
      await tap(move)
      try {
        await archive.waitFor()
      } catch(error) {
        data.missingBranch = { side:i?'pro':'official', expanded:await move.first().getAttribute('aria-expanded',{timeout:2000}).catch(()=>null),
          menuCount:await side.locator('[role="menu"]:visible').count(), rows:await rows.count() }
        await frame.screenshot({path:join(out,theme+'-layers-missing-branch.png')})
        throw error
      }
      await wait(650)
      await frame.screenshot({path:join(out,theme+'-layers-menu-'+(i?'pro':'official')+'.png')})
      if (!i) await tap(archive)
    }
    const panels = sides[1].locator('.mobile-sheet-frame__surface:visible')
    const menu = data.menu = await panels.evaluateAll(els => els.map(el => {
      const r=el.getBoundingClientRect()
      return [r.left,r.top,r.right,r.bottom]
    }))
    const heights = await panels.locator('.glass-menu__option:visible').evaluateAll(els => els.map(el=>el.offsetHeight))
    assert.ok(heights.length > 1 && heights.every(height=>height === 40), JSON.stringify(heights))
    assert.equal(menu.length,2)
    assert.ok(menu.every(([left,top,right,bottom])=>left>=0 && top>=0 && right<=393 && bottom<=740))
    assert.ok(menu[0][2] <= menu[1][0] || menu[1][2] <= menu[0][0])
    const branch = sides[1].locator('[data-glass-branch]')
    await page.keyboard.press('ArrowLeft')
    await panels.nth(1).waitFor({state:'hidden'})
    assert.ok(await branch.evaluate(el=>el===document.activeElement))
    await page.keyboard.press('ArrowRight')
    await panels.nth(1).waitFor()
    await wait(500)
    await tap(sides[1].getByText('Archive',{exact:true}))
    await panels.first().waitFor({state:'hidden'})
    await page.close()
    console.log('PASS',theme)
  }
  assert.deepEqual(errors,[])
} finally {
  writeFileSync(join(out,'paired-layers.json'),JSON.stringify(report,null,2))
  await browser.close()
}
