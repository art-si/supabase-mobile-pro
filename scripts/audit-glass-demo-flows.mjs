// Start preview-mobile-controls.mjs glass and preview-glass-reference.mjs first.
// node scripts/audit-glass-demo-flows.mjs [light|dark] [glass-dialog-alert ...]
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const base = process.env.GLASS_PAIRS_URL || 'http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780) + '/'
const out = process.env.GLASS_AUDIT_DIR || join(import.meta.dirname,'../artifacts/glass-controls/demo-flows')
const flows = {
  'glass-dialog-alert': alertFlow,
  'glass-dialog-basic': renameFlow,
  'glass-dialog-inline': inlineFlow,
  'glass-dialog-stack': stackFlow,
  'glass-input-basic': subscribeFlow,
  'glass-toast-types': uploadFlow,
  'glass-menu-options': menuFlow,
  'glass-search-basic': searchFlow,
  'glass-sweep-options': sweepFlow,
}
const args = process.argv.slice(2)
const themes = ['light','dark'].includes(args[0]) ? [args.shift()] : ['light','dark']
const demos = args.length ? args : Object.keys(flows)
for (const demo of demos) assert.ok(Object.hasOwn(flows,demo), 'Unknown flow ' + demo)
const visibleText = (root, label) => root.getByText(label,{ exact:true }).filter({ visible:true }).first()
const hidden = locator => locator.waitFor({ state:'hidden' })

async function focusName(panel) {
  return panel.evaluate(async el => {
    for(let i=0;i<60 && !el.contains(el.ownerDocument.activeElement);i++)
      await new Promise(resolve=>requestAnimationFrame(resolve))
    const target = el.ownerDocument.activeElement
    if(!el.contains(target)) throw Error('Focus left the dialog')
    return target === el ? 'panel' : target.getAttribute('aria-label') || target.innerText.trim()
  })
}

async function stackFlow({frame,scene,page,shot}) {
  const dialog = frame.locator('[role=alertdialog]:visible').first()
  const open = visibleText(scene,'Close Draft')
  const cycle = []
  await open.tap()
  await dialog.waitFor()
  await page.waitForTimeout(720)
  await shot('stack')
  for (const key of ['', 'Tab', 'Tab', 'Tab', 'Shift+Tab']) {
    if (key) await page.keyboard.press(key)
    cycle.push(await focusName(dialog))
  }
  await page.keyboard.press('Escape')
  await hidden(dialog)
  for (const [command,result] of [['Save','Saved and closed'],['Don’t Save','Closed without saving']]) {
    await open.tap()
    await visibleText(dialog,command).tap()
    await hidden(dialog)
    await visibleText(scene,result).tap()
    await open.waitFor()
  }
  return cycle
}

async function alertFlow({ frame, scene, shot }) {
  const open = visibleText(scene,'Empty Trash')
  const dialog = frame.locator('[role=alertdialog]:visible').first()
  const check = dialog.locator('[role=checkbox]').first()
  await open.tap()
  await check.tap()
  await dialog.locator('[role=checkbox][aria-checked=true]').first().waitFor()
  await visibleText(dialog,'Cancel').tap()
  await hidden(dialog)
  await open.tap()
  await check.waitFor()
  assert.equal(await check.getAttribute('aria-checked'),'true','Cancel retains the choice but must still ask')
  const entry = await focusName(dialog)
  await shot('reopened')
  await visibleText(dialog,'Empty Trash').tap()
  await hidden(dialog)
  const restore = visibleText(scene,'Put them back')
  await restore.tap()
  await open.tap()
  await restore.waitFor()
  assert.equal(await dialog.isVisible(),false,'Only a confirmed opt-out may skip the question')
  return entry
}

async function renameFlow({ frame, scene, local, page, shot }) {
  const trigger = scene.locator(local ? '.kit-open' : 'button').first()
  const field = frame.locator('input:visible').first()
  const focused = frame.locator(':focus')
  const selected = async name => {
    await field.and(focused).waitFor()
    assert.deepEqual(await field.evaluate(input => [input.value,input.selectionStart,input.selectionEnd]),
      [name,0,name.length],'The saved board name must be selected without clicking the field')
  }
  const returned = async () => {
    await hidden(field)
    await trigger.and(focused).waitFor()
  }
  // The SDK leaves the keyboard closed on touch. Mouse and keyboard select the name.
  await trigger.tap()
  await frame.locator('[role=dialog]:focus').waitFor()
  await shot('touch')
  await page.keyboard.press('Escape')
  await returned()
  await trigger.click()
  await selected('Spring launch')
  await shot('selected')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(280)
  assert.ok(await field.isVisible(),'An empty board name must stay in the dialog')
  assert.equal(await field.inputValue(),'')
  const save = frame.getByRole('button',{name:'Save',exact:true}).first()
  assert.ok(await save.isEnabled())
  await save.click()
  await field.and(focused).waitFor()
  assert.ok(await field.evaluate(el=>el.validity.valueMissing))
  await page.keyboard.insertText('  Autumn launch  ')
  await page.keyboard.press('Enter')
  await returned()
  await visibleText(scene,'Autumn launch').waitFor()
  await page.keyboard.press('Enter')
  await selected('Autumn launch')
  await page.keyboard.insertText('秋季发布')
  // Composition may end before keyup. Neither event should submit the change.
  await field.dispatchEvent('keydown',{ key:'Enter',code:'Enter',isComposing:true })
  await field.dispatchEvent('keyup',{ key:'Enter',code:'Enter' })
  assert.equal(await field.inputValue(),'秋季发布')
  await page.keyboard.press('Escape')
  await returned()
  await page.keyboard.press('Space')
  await selected('Autumn launch')
  await page.keyboard.insertText('Discarded change')
  await visibleText(frame,'Cancel').tap()
  await returned()
  await page.keyboard.press('Enter')
  await selected('Autumn launch')
  await page.keyboard.insertText('Cancelled by shortcut')
  await page.keyboard.press('Meta+.')
  await returned()
  await visibleText(scene,'Autumn launch').waitFor()
  await shot('saved')
  await trigger.click()
  await selected('Autumn launch')
  await field.fill('   ')
  await save.click()
  await returned()
  assert.equal((await trigger.innerText()).trim(),'')
  await trigger.click()
  await field.fill('  Autumn launch  ')
  await save.click()
  await returned()
  await visibleText(scene,'Autumn launch').waitFor()
}

async function inlineFlow({ frame, scene, page, shot }) {
  const dialog = frame.locator('[role=dialog]:visible').first()
  const overflow = () => frame.locator('body').evaluate(body => body.style.overflow)
  const before = await overflow()
  await visibleText(scene,'Share album').tap()
  await dialog.waitFor()
  assert.equal(await dialog.getAttribute('aria-modal'),null)
  assert.equal(await overflow(),before,'An inline dialog must leave scrolling outside the album available')
  await page.keyboard.press('Tab')
  assert.equal(await focusName(dialog),'Not Now')
  await shot('inline')
  await page.keyboard.press('Shift+Tab')
  assert.equal(await focusName(dialog),'Copy Link')
  await page.keyboard.press('Escape')
  await hidden(dialog)
  assert.equal(await overflow(),before)
}

async function subscribeFlow({ scene, shot }) {
  const field = scene.locator('input:visible').first()
  await visibleText(scene,'Subscribe').waitFor()
  await field.press('Enter')
  await visibleText(scene,'Enter your email address.').waitFor()
  await field.fill('person@-domain.test')
  await field.press('Enter')
  await visibleText(scene,'Enter a valid email address.').waitFor()
  await shot('invalid')
  await field.fill('person+glass@example.test')
  await field.press('Enter')
  await visibleText(scene,'Subscribed').waitFor()
  await field.fill('next@example.test')
  await visibleText(scene,'Subscribe').waitFor()
  assert.equal(await scene.locator('.mobile-field__clear:visible').count(),0)
}

async function uploadFlow({ frame, scene, local, page, shot }) {
  const card = local ? '.glass-toast:not(.notice-leave-active)' : '[data-glass-toast]:not([data-ending-style])'
  const cards = frame.locator(card)
  const front = frame.locator(card+'[data-front]').first()
  const upload = visibleText(scene,'Promise')
  await upload.tap()
  await page.clock.runFor(180)
  await cards.filter({ hasText:'Uploading photos…' }).first().waitFor()
  await upload.tap()
  await page.clock.runFor(180)
  await visibleText(scene,'Info').tap()
  await page.clock.runFor(600)
  await cards.nth(2).waitFor({ state:'attached' })
  await front.filter({ hasText:'A new version is ready' }).waitFor()
  await visibleText(front,'A new version is ready').tap()
  // Two outstanding promises must update their own entries, leaving Info in front.
  await page.clock.runFor(1650)
  await cards.filter({ hasText:'Photos uploaded' }).first().waitFor()
  await cards.filter({ hasText:'Upload failed' }).first().waitFor()
  await front.filter({ hasText:'A new version is ready' }).waitFor()
  assert.equal(await cards.count(),3)
  assert.equal(await cards.filter({ hasText:'Uploading photos…' }).count(),0)
  await shot('settled')
  await visibleText(frame,'Retry').tap()
  await page.clock.runFor(350)
  await front.filter({ hasText:'Uploading photos…' }).waitFor()
  await page.clock.runFor(2100)
  await front.filter({ hasText:'Photos uploaded' }).waitFor()
}

async function menuFlow({ frame, scene, local, page, shot }) {
  const trigger = scene.locator(local ? '.glass-menu__trigger' : 'button').first()
  const row = local ? '.glass-menu__option:visible' : '[role^=menuitem]:visible'
  const rows = frame.locator(row)
  const focused = frame.locator(row+':is(:focus,[data-highlighted])')
  const target = name => focused.filter({ hasText:name }).first().waitFor()
  const key = async (press, name) => {
    await page.keyboard.press(press)
    await target(name)
  }
  const checked = async (name, value) => {
    const items = frame.locator(row+':is([aria-checked="'+value+'"],[aria-pressed="'+value+'"])')
    await items.filter({ hasText:name }).first().waitFor()
  }
  await trigger.press('ArrowDown')
  await target('Sidebar')
  await checked('Sidebar',true)
  await checked('Preview',false)
  await checked('Name',true)
  await page.keyboard.press('Enter')
  await checked('Sidebar',false)
  await key('ArrowDown','Preview')
  await page.keyboard.press('Space')
  await checked('Preview',true)
  await key('d','Date modified')
  await page.keyboard.press('Enter')
  await checked('Date modified',true)
  await checked('Name',false)
  await key('PageDown','Refresh')
  await key('PageUp','Sidebar')
  await key('End','Refresh')
  const shortcut = await focused.filter({ hasText:'Refresh' }).first().innerText()
  assert.match(shortcut.replace(/\s/g,''),/(ctrl|control|⌘)\+?r/i)
  await key('Home','Sidebar')
  await shot('selected')
  await page.keyboard.press('Escape')
  await hidden(rows.first())
  await trigger.press('ArrowUp')
  await target('Refresh')
  await checked('Sidebar',false)
  await checked('Preview',true)
  await checked('Date modified',true)
  // Probe the displayed shortcut without giving the browser a reload command.
  const consumed = await focused.filter({ hasText:'Refresh' }).first().evaluate(el => {
    const key = new KeyboardEvent('keydown',{ key:'r', code:'KeyR', ctrlKey:true, bubbles:true, cancelable:true })
    el.dispatchEvent(key)
    return key.defaultPrevented
  })
  await page.waitForTimeout(650)
  const open = await rows.first().isVisible()
  if (open) {
    await page.keyboard.press('Enter')
    await hidden(rows.first())
  }
  return { consumed, open }
}

async function searchFlow({ frame, scene, local, shot }) {
  const field = scene.locator('input:visible').first()
  const rows = frame.locator(local ? '.mobile-search__suggestion' : '[role=option]')
  const apps = frame.locator(local ? '.glass-search__drop' : '[data-glass-pick]').filter({ hasText:'Apps' }).first()
  const selected = frame.locator('[aria-label=Apps][aria-pressed=true]').first()
  await field.fill('Yemen')
  await visibleText(frame,'No results').waitFor()
  await field.fill('hijri')
  await rows.filter({ hasText:'Calendar' }).first().waitFor()
  await field.fill('no')
  await apps.tap()
  await selected.waitFor()
  await field.press('Escape')
  await rows.filter({ hasText:'Calendar' }).first().waitFor()
  assert.equal(await field.inputValue(),'')
  assert.ok(await selected.isVisible())
  await field.fill('cal')
  await rows.filter({ hasText:'Calendar' }).first().waitFor()
  await field.press('Enter')
  await rows.filter({ hasText:'Maps' }).first().waitFor()
  // The suggestion list updates before uni-input reconciles its native
  // value. Verify both the cleared field and the selected result.
  await field.evaluate(async input => {
    const end = performance.now()+8000
    while(input.value && performance.now()<end) await new Promise(requestAnimationFrame)
  })
  assert.equal(await field.inputValue(),'')
  await frame.getByText(/Opened Calendar/).or(field.and(frame.locator('[placeholder*="Opened Calendar"]'))).first().waitFor({state:'attached'})
  assert.ok(await selected.isVisible())
  await shot('retained')
  await field.press('Escape')
  await hidden(selected)
  await hidden(rows.first())
}

async function sweepFlow({ scene, page, shot }) {
  await visibleText(scene,'Play').dblclick({ delay:20 })
  await visibleText(scene,'Page two').waitFor()
  await page.waitForTimeout(1200)
  assert.ok(await visibleText(scene,'Page two').isVisible(),'A second click during the same wave must not turn back')
  await shot('turned')
  await visibleText(scene,'Play it back').tap()
  await visibleText(scene,'Page one').waitFor()
}

mkdirSync(out,{ recursive:true })
const browser = await chromium.launch({
  ...(process.env.GLASS_CHROME ? { channel:'chrome' } : {}),
  args:process.env.GLASS_FALLBACK ? ['--disable-webgl'] : [],
})
try {
  for (const colorScheme of themes) {
    const page = await browser.newPage({ viewport:{width:1040,height:1000}, hasTouch:true, colorScheme })
    page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 25000)
    const errors = []
    const report = []
    page.on('pageerror',error => errors.push(error.message))
    try {
      for (const demo of demos) {
        // Both demos settle a promise after two seconds. Keep the Playwright
        // screenshot cost and the time to locate the next button out of it.
        const timed = flows[demo] === uploadFlow
        if (timed) await page.clock.install()
        const url = new URL(base)
        url.searchParams.set('demo',demo)
        url.hash = demo.slice(6,demo.lastIndexOf('-'))
        if (page.url() === 'about:blank') {
          await page.goto(url.href,{ waitUntil:'domcontentloaded', timeout:Math.max(120000,Number(process.env.GLASS_TIMEOUT)||0) })
        } else {
          const component = url.hash.slice(1)
          if (await page.locator('#choose').inputValue() !== component) await page.selectOption('#choose',component)
          if (await page.locator('#demo').inputValue() !== demo) await page.selectOption('#demo',demo)
        }
        // Each choice loads new frames. A preceding example may still have
        // a perfectly valid button while the next document is loading.
        const proScene=page.frameLocator('#right').locator('.paired.'+demo)
        try {
          await proScene.waitFor({timeout:30000})
        } catch (error) {
          if (error.name!=='TimeoutError') throw error
          await page.goto(url.href,{ waitUntil:'domcontentloaded' })
          await proScene.waitFor()
        }
        const official=await (await page.locator('#left').elementHandle()).contentFrame()
        await official.waitForURL(location=>location.hash==='#'+demo,{waitUntil:'domcontentloaded'})
        await page.frameLocator('#left').locator('#root').evaluate((root,expected)=>{
          if (root.ownerDocument.location.hash !== '#'+expected) throw new Error('Wrong React example')
        },demo)
        if (timed) await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+2000))
        let expected
        for (const side of ['left','right']) {
          const local = side === 'right'
          const frame = page.frameLocator('#'+side)
          const scene = frame.locator(local ? '.paired.'+demo : '#root')
          const shot = async state => {
            if (demo.startsWith('glass-dialog-') && state!=='error') await page.waitForTimeout(760)
            await page.locator('#'+side).screenshot({ path:join(out,[colorScheme,demo,side,state].join('-')+'.png') })
          }
          const row = {demo,side}
          try {
            await scene.locator('input:visible, button:visible, uni-button:visible').first().waitFor()
            const result = await flows[demo]({ frame, scene, local, page, shot })
            if (!local) expected = result
            else assert.deepEqual(result,expected,demo+' reference interaction')
            assert.deepEqual(errors,[])
            Object.assign(row,{ passed:true, result })
            console.log('PASS',colorScheme,demo,side,result ?? '')
          } catch (error) {
            Object.assign(row,{ passed:false, error:error.message, pageErrors:[...errors] })
            console.error('FAIL',colorScheme,demo,side,error.message)
            process.exitCode = 1
            await shot('error').catch(() => {})
          } finally {
            report.push(row)
            errors.length = 0
            writeFileSync(join(out,colorScheme+'.json'),JSON.stringify(report,null,2))
          }
        }
        if (timed) await page.clock.resume()
      }
    } finally { await page.close() }
  }
} finally { await browser.close() }
