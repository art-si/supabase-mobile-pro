// Run against the isolated, local-only starter from preview-mobile-controls.mjs glass.
import { strict as assert } from 'node:assert'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const out = join(import.meta.dirname, '..', 'artifacts', 'glass-controls')
mkdirSync(out, { recursive: true })
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()

async function main() {
  const browser = await chromium.launch(process.env.GLASS_CHROME ? { channel: 'chrome' } : {})
  try {
    for (const [theme, width, reduced] of [['dark', 393, false], ['light', 393, false], ['dark', 320, true]]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 320 ? 610 : 852 }, isMobile: true, hasTouch: true,
        colorScheme: theme, reducedMotion: reduced ? 'reduce' : 'no-preference'
      })
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      try {
        await page.goto('http://127.0.0.1:18774/', { waitUntil: 'domcontentloaded', timeout: 120000 })
        await page.locator('.glass-examples').first().waitFor({ timeout: 60000 })
        await checkMaster(page, theme + '-' + width, reduced)
        await exercise(page, theme, width, reduced)
        assert.deepEqual(errors, [])
        console.log('PASS', theme, width, reduced ? 'reduced' : 'motion')
      } catch(error) {
        await page.screenshot({path:join(out,theme+'-'+width+'-regression.png')})
        console.error('Lens state', await page.locator('[data-mobile-popup]').evaluateAll(els=>els.map(el=>[
          el.id,el.hasAttribute('data-glass-ready'),el.querySelector('canvas')?.getBoundingClientRect().width
        ])),errors)
        throw error
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser.close()
  }
}

// The master controls its own workspace. Checking the value alone misses
// an unmounted canvas, a clipped lens, or a synthetic click after a drag.
export async function checkMaster(page, name, reduced = false) {
  const master = page.locator('.glass-setting [role=switch]:visible').last()
  const track = master.locator('.glass-setting__track')
  await track.evaluate(el => el.scrollIntoView({ block:'center' }))
  const lens = track.locator('canvas')
  await lens.waitFor({ state:'visible' })
  const prefix = reduced ? name + '-reduced' : name
  const initial = await lens.elementHandle()
  const read = () => master.getAttribute('aria-checked')
  assert.equal(await read(), 'true')
  await page.waitForTimeout(600)
  const box = await track.boundingBox()
  assert.ok(Math.abs(box.width - 137 * 28 / 60) < .1 && box.height === 28)
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  const capture = async state => {
    await page.waitForTimeout(480)
    assert.ok(await initial.evaluate(el => el.isConnected && el.width > 0))
    const result = await page.screenshot({ clip:{x:Math.floor(x-49), y:Math.floor(y-32), width:98, height:64},
      path:join(out, prefix + '-switch-' + state + '.png') })
    return result
  }
  const session = await page.context().newCDPSession(page)
  const pointer = (type, dx, dy = 0) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints:dx == null ? [] : [{x:x+dx,y:y+dy,id:11}]
  })
  // Chrome may retarget a touch on bare padding to a nearby clickable node.
  // Verify the exact hit area without that heuristic, then hold a real edge.
  const edgePoints = await track.evaluate(el => {
    const {left,right,top,width,height} = el.getBoundingClientRect()
    const x = left + width / 2, y = top + height / 2
    return [[x,y-22],[x,y+22],[left-5,y],[right+5,y]].map(([a,b]) =>
      document.elementFromPoint(a,b)?.closest('.glass-setting__track') === el)
  })
  assert.deepEqual(edgePoints,[true,true,true,true],name+' finger target around the optical track')
  const whitePixels = () => lens.evaluate(el => {
    const copy = document.createElement('canvas')
    copy.width = el.width
    copy.height = el.height
    const ctx = copy.getContext('2d')
    ctx.drawImage(el,0,0)
    const bytes = ctx.getImageData(0,0,copy.width,copy.height).data
    let count = 0
    for (let i=0;i<bytes.length;i+=4) {
      if (bytes[i]>210 && bytes[i+1]>210 && bytes[i+2]>210 && bytes[i+3]>220) count++
    }
    return count
  })
  const white = await whitePixels()
  await pointer('touchStart', 12, -21)
  await page.waitForTimeout(420)
  const edge = await whitePixels()
  await pointer('touchCancel')
  await page.waitForTimeout(920)
  const restored = await whitePixels()
  if (reduced) {
    assert.ok(white>100 && edge>white*.9 && restored>white*.9,name+' reduced motion should keep the resting lens size')
  } else {
    assert.ok(white>100 && edge<white*.5 && restored>white*.9,name+' edge should lift and restore the lens')
  }
  assert.equal(await read(),'true')
  console.log(name,'switch edge hits',edgePoints,'white pixels',white,edge,restored)
  const rest = await capture('rest')
  await pointer('touchStart', 12)
  const held = await capture('held')
  assert.ok(!rest.equals(held), 'rest and held frames must differ')
  if (reduced) {
    const heldLens = await lens.evaluate(canvas=>canvas.toDataURL())
    await page.waitForTimeout(150)
    assert.equal(await lens.evaluate(canvas=>canvas.toDataURL())===heldLens,true,'unexpected motion while held')
  }
  await pointer('touchMove', 0)
  const middle = await capture('middle')
  assert.ok(!held.equals(middle), 'lens must follow the drag')
  await pointer('touchCancel')
  assert.equal(await read(), 'true')
  await pointer('touchStart', 12)
  await pointer('touchMove', -12)
  await pointer('touchEnd')
  await capture('off')
  assert.equal(await read(), 'false')
  const renderer = await initial.getAttribute('data-renderer')
  // Sample the actual switch on the settings page, including its master-off
  // transition. A CSS toggle or detaching the renderer will fail this test.
  await initial.evaluate(canvas => {
    // Start on the actual event, not before Playwright's actionability wait.
    canvas.parentElement.addEventListener('pointerdown', () => {
      const frames = new Set()
      canvas.playback = new Promise(resolve => {
        const start = performance.now()
        function sample() {
          frames.add(canvas.toDataURL())
          if (performance.now() - start < 1200) requestAnimationFrame(sample)
          else resolve([...frames])
        }
        sample()
      })
    }, {once:true})
  })
  await track.tap()
  const frames = await initial.evaluate(canvas => canvas.playback)
  if (reduced) assert.ok(frames?.length >= 2 && frames.length <= 3, name + ' expected only rest, optional press and commit')
  else assert.ok(frames?.length > 2, name + ' tap skipped the travelling lens')
  console.log(name, renderer, frames.length, 'unique tap frames')
  const strip = await initial.evaluate(async (canvas, shots) => {
    const strip = document.createElement('canvas')
    strip.width = 96*shots.length
    strip.height = 64
    const ctx = strip.getContext('2d')
    await Promise.all(shots.map(async (src,i) => {
      const image = new Image()
      image.src = src
      await image.decode()
      ctx.drawImage(image,i*96-12,-5,120,112)
    }))
    return strip.toDataURL()
  }, [0,.06,.12,.18,.25,.35,.5,1].map(t => frames[Math.round((frames.length-1)*t)]))
  writeFileSync(join(out,prefix+'-switch-tap.png'),Buffer.from(strip.split(',')[1],'base64'))
  await capture('on')
  assert.equal(await read(), 'true')
  await master.press('Space')
  assert.equal(await read(), 'false')
  await master.press('Space')
  assert.equal(await read(), 'true')
  // Only the driver renders MobileAppearanceOptions in this set of projects.
  if (name === 'driver' || await page.locator('.display-scale').count()) {
    await checkScale(page, name, session)
  } else {
    assert.equal(await page.locator('.glass-range[aria-label="字号百分比"]').count(), 0)
  }
  await session.detach()
  await initial.dispose()
  console.log('PASS', name, 'switch activation, drag, cancellation, re-enable and keyboard')
}

async function checkScale(page, name, session) {
  // The text must track real input before pointerup, while the page keeps
  // its original typography until a completed gesture commits the change.
  const scale = page.locator('.glass-range[aria-label="字号百分比"]')
  await scale.evaluate(el => el.scrollIntoView({block:'center'}))
  await page.waitForTimeout(400)
  const area = await scale.boundingBox()
  const scaleLabel = page.locator('.display-scale .scale-value').first()
  const initialLabel = await scaleLabel.innerText()
  const sampleSize = () => page.locator('.display-scale .scale-sample').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))
  const initialSample = await sampleSize()
  const typeSize = () => scale.evaluate(el => getComputedStyle(el.closest('.mobile-workspace') || el).getPropertyValue('--mobile-type-body'))
  const startSize = await typeSize()
  const moveScale = (type, ratio) => session.send('Input.dispatchTouchEvent',{
    type, touchPoints:ratio == null ? [] : [{x:area.x+ratio*area.width,y:area.y+area.height/2,id:16}]
  })
  await moveScale('touchStart',.83)
  await page.waitForTimeout(200)
  assert.equal(await scaleLabel.innerText(),'130%')
  assert.equal(await sampleSize(),23)
  assert.equal(await typeSize(),startSize)
  await moveScale('touchCancel')
  await page.waitForTimeout(180)
  assert.equal(await scaleLabel.innerText(),initialLabel)
  assert.equal(await sampleSize(),initialSample)
  await moveScale('touchStart',.83)
  await moveScale('touchMove',.68)
  await page.waitForTimeout(480)
  assert.equal(await scaleLabel.innerText(),'120%')
  assert.equal(await typeSize(),startSize)
  await page.screenshot({path:join(out,name+'-scale-held.png')})
  await moveScale('touchEnd')
  await page.waitForTimeout(420)
  assert.equal(await scaleLabel.innerText(),'120%')
  assert.notEqual(await typeSize(),startSize)
  await page.getByText('恢复系统字号',{exact:true}).first().tap()
  await page.locator('.mobile-confirm__submit:visible').tap()
  await page.waitForTimeout(360)
  assert.equal(await scaleLabel.innerText(),initialLabel)
  assert.equal(await typeSize(),startSize)
  console.log('PASS',name,'scale press 130%, cancel, preview 120%, commit and restore',initialLabel)
}

// The tick can finish its 210ms animation while its parent row is still
// fading in. Check the composited list and the last staggered option, too.
export async function waitForSelectedCity(page) {
  await page.waitForFunction(() => {
    const row = document.querySelector('.mobile-select__option--selected')
    const tick = row?.querySelector('.mobile-selection-mark__ink')
    const list = row?.closest('.mobile-sheet')
    const disabled = list?.querySelector('.mobile-select__option[aria-disabled=true]')
    return tick && list && disabled && tick.getBoundingClientRect().width > 0 &&
      [list, row, tick].every(el => getComputedStyle(el).opacity === '1') &&
      getComputedStyle(disabled).opacity === '0.4' &&
      tick.getAnimations().every(animation => animation.playState === 'finished')
  },null,{timeout:18000})
  const row = page.locator('.mobile-select__option--selected:visible')
  const metrics = await row.evaluate(el => {
    const box = el.getBoundingClientRect()
    const mark = el.querySelector('.mobile-check-mark').getBoundingClientRect()
    const label = el.querySelector('.mobile-select__option-label').getBoundingClientRect()
    return {dy:Math.abs(box.top + box.height/2 - mark.top - mark.height/2),
      right:box.right-mark.right, gap:mark.left-label.right,
      width:mark.width, text:el.innerText.trim(), opacity:getComputedStyle(el).opacity}
  })
  assert.ok(metrics.dy < 1 && Math.abs(metrics.right - 14) < 1 && metrics.gap >= 0,JSON.stringify(metrics))
  assert.ok(Math.abs(metrics.width - 22) < 1)
  return metrics
}

export async function exercise(page, theme, width, reduced, app = '') {
  const errors = []
  const onError = error => errors.push(error.stack || error.message)
  page.on('pageerror',onError)
  try {
    await exerciseGallery(page,theme,width,reduced,app)
    assert.deepEqual(errors,[],(app || 'preview') + ' runtime errors: ' + errors.join('\n'))
  } finally {
    page.off('pageerror',onError)
  }
}

async function exerciseGallery(page, theme, width, reduced, app) {
  const host = page.locator('.glass-examples').first()
  const mobile = host.getByText('移动场景', { exact: true })
  if (await mobile.isVisible()) await mobile.tap()
  const snapshot = id => page.screenshot({path:join(out,[app,theme,'control',id].filter(Boolean).join('-')+'.png')})
  const text = label => page.getByText(label, { exact: true }).filter({ visible: true }).first()
  const click = async label => {
    const target = text(label)
    // Let the settings scroller stop before dispatching a touch on its top segment.
    if (['输入','弹层','动效'].includes(label)) {
      await target.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await page.waitForTimeout(350)
    }
    await target.tap()
    await page.waitForTimeout(340)
  }
  const visible = selector => page.locator(selector + ':visible').first()
  async function capture(id) {
    console.log('Checking', theme, width, id)
    await page.waitForTimeout(650)
    const pageWidth = await page.evaluate(()=>document.documentElement.scrollWidth)
    if(pageWidth > width+1) {
      console.error('Overflow',id,pageWidth,width,await page.evaluate(w=>[...document.querySelectorAll('*')]
        .filter(el=>el.getBoundingClientRect().right>w+1 && el.clientWidth)
        .map(el=>[el.tagName,el.parentElement?.className?.toString().slice(0,65),Math.round(el.getBoundingClientRect().right)])
        .slice(-12),width))
    }
    assert.ok(pageWidth <= width + 1, id)
    await page.screenshot({ path: join(out, [app,theme,width,id].filter(Boolean).join('-') + '.png'), fullPage: !app })
  }
  const session = await page.context().newCDPSession(page)
  async function openPopup(id, control) {
    const trigger = host.locator('#glass-' + id)
    await trigger.evaluate(el => el.scrollIntoView({block:'center'}))
    await page.waitForTimeout(350)
    if (reduced) {
      await trigger.tap()
      await visible('.mobile-sheet').waitFor()
      assert.equal(await page.locator('[data-glass-popup]').count(), 0)
      return
    }
    await trigger.locator(':scope > canvas').waitFor()
    await page.waitForFunction(() => !document.querySelector('[data-glass-popup]'))
    assert.ok(await trigger.evaluate(el => el.hasAttribute('data-glass-ready')))
    {
      const rect = await trigger.boundingBox()
      const touchPoints = [{ x:rect.x + rect.width / 2, y:rect.y + rect.height / 2 }]
      await session.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints })
      await page.waitForTimeout(165)
      if (app) await snapshot(control+'-held')
      else await page.screenshot({path:join(out, theme + '-held-' + control + '.png')})
      // Taking a screenshot can outlast the OS long-press threshold on slow devices.
      await session.send('Input.dispatchTouchEvent', { type:'touchCancel', touchPoints:[] })
      const after = await trigger.boundingBox()
      assert.ok(Math.abs(after.y + after.height/2 - touchPoints[0].y) < 2, control + ' press centre moved from ' + touchPoints[0].y + ' to ' + (after.y + after.height/2))
      assert.equal(await page.locator('[data-glass-popup]').count(), 0)
    }
    await trigger.tap()
    const panel = visible('[data-glass-popup]')
    await panel.waitFor({timeout:10000}).catch(async error => {
      console.error(control, await trigger.evaluate(el => [el.getAttribute('aria-expanded'), el.getBoundingClientRect().y,
        document.querySelector('.mobile-sheet-frame--raised')?.className]))
      await page.screenshot({path:join(out, (app || theme) + '-failed-' + control + '.png')})
      throw error
    })
    await page.waitForTimeout(80)
    if (app) await snapshot(control+'-opening')
    else await page.screenshot({path:join(out, theme + '-opening-' + control + '.png')})
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-glass-popup]:not([data-glass-off])')
      const lens = el?.querySelector(':scope > canvas')
      return lens?.width > 1 && lens.height > 1 && Number(el.style.getPropertyValue('--glass-out')) >= .99
        && [...el.querySelectorAll('[data-glass-item]')].every(i => {
          const opacity = Number(getComputedStyle(i).opacity)
          return i.hasAttribute('disabled') ? Math.abs(opacity - .4) < .01 : opacity >= .99
        })
    }, null, { timeout:15000 })
    assert.equal(await page.locator('[data-glass-popup] > canvas').count(), 1)
  }
  async function frame(id, locator, press = false) {
    if (reduced) return
    await locator.evaluate(el => el.scrollIntoView({block:'center'}))
    await page.waitForTimeout(220)
    const rect = await locator.boundingBox()
    assert.ok(rect && rect.width > 0 && rect.height > 0, id)
    assert.ok(rect.x >= -1 && rect.x + rect.width <= width + 1, id + ' outside viewport')
    if (press) {
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
      await page.mouse.down()
      await page.waitForTimeout(190)
    }
    try {
      await snapshot(id)
    } finally {
      if (press) await page.mouse.up()
    }
  }
  async function drag(selector, from, to) {
    const target = host.locator(selector)
    await target.evaluate(el => el.scrollIntoView({ block: 'center' }))
    const box = await target.boundingBox()
    for (let i = 0; i <= 8; i++) {
      await session.send('Input.dispatchTouchEvent', {
        type: i ? 'touchMove' : 'touchStart',
        touchPoints: [{ x: box.x + box.width * (from + (to - from) * i / 8), y: box.y + box.height / 2, id: 1 }]
      })
      await page.waitForTimeout(24)
    }
    if (selector === '.glass-range') {
      await page.waitForTimeout(160)
      const readout = host.locator('.glass-examples__range-label .glass-counter')
      assert.equal(await readout.getAttribute('aria-label'), '100')
      assert.equal(await target.getAttribute('aria-valuenow'), '100')
      assert.equal(await target.locator('canvas').count(),1)
      const visibleDigits = await readout.evaluate(async el => {
        const cells = [...el.querySelectorAll('.t-reel-digit')]
        if (!cells.length) return el.innerText.trim()
        const deadline = performance.now() + 4800
        let settled
        do {
          await new Promise(resolve => requestAnimationFrame(resolve))
          settled = cells.filter(cell => cell.style.opacity === '1' && cell.style.transform === 'none')
            .map(cell => cell.textContent).join('')
        } while (settled !== '100' && performance.now() < deadline)
        return settled
      })
      assert.equal(visibleDigits, '100', 'the painted digits should settle before release')
      await page.screenshot({path:join(out,(app || theme+'-'+width)+'-range-held.png')})
      console.log('PASS',app || theme+'-'+width,'live readout and thumb at 100 before release')
    }
    if (selector === '.slide-confirm__track' && !reduced && to < .9) {
      const fill = target.locator('[data-glass-slide="fill"]')
      await fill.waitFor({state:'visible',timeout:6000})
      const sample = await target.evaluate(el=>{
        const fill=el.querySelector('[data-glass-slide="fill"]')
        return [Number(getComputedStyle(fill).opacity),fill.offsetWidth,el.querySelector('canvas')?.width,el.getAttribute('aria-valuenow')]
      })
      console.log('held slide',app || theme,sample)
      assert.ok(sample[0]>.9 && sample[1]>52 && sample[2]>0 && Number(sample[3])>0)
      if(app) await page.screenshot({path:join(out,app+'-held-slide.png')})
    }
    if (!reduced && to < .9) {
      await snapshot(selector === '.glass-range' ? 'range-slider' : 'slide-to-confirm')
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(350)
  }
  await visible('.mobile-workspace.mobile-appearance-' + theme).waitFor()
  const periods = host.locator('.glass-examples__hero .mobile-segmented')
  const items = periods.locator(':scope > [aria-pressed]')
  const pressedIndex = () => items.evaluateAll(list => list.findIndex(el => el.getAttribute('aria-pressed') === 'true'))
  await periods.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await page.waitForTimeout(380)
  if (!reduced) {
    const previous = await pressedIndex()
    const next = (previous + 1) % 4
    const touchTab = async (type, index) => {
      const box = index == null ? null : await items.nth(index).boundingBox()
      await session.send('Input.dispatchTouchEvent', {type, touchPoints:box ? [{id:1, x:box.x+box.width/2, y:box.y+box.height/2}] : []})
    }
    await touchTab('touchStart', next)
    await host.locator('.glass-examples__hero [data-glass-traveling]').waitFor({ timeout:5000 })
    await page.waitForTimeout(360)
    assert.equal(await pressedIndex(),previous,'hold must not commit')
    await snapshot('tabs-held')
    await touchTab('touchCancel')
    await host.locator('.glass-examples__hero [data-glass-moving]').waitFor({state:'detached',timeout:5000})
    assert.equal(await pressedIndex(),previous,'cancel must not commit')
    await touchTab('touchStart',previous)
    await touchTab('touchMove',next)
    await page.waitForTimeout(220)
    await touchTab('touchEnd')
    await page.waitForTimeout(220)
    assert.equal(await pressedIndex(),next,'release must commit once')
    for (const index of [0,3,previous]) await items.nth(index).tap()
    await page.waitForTimeout(550)
    assert.equal(await pressedIndex(),previous,'last tap wins')
    console.log('PASS',app || theme,'tabs hold, cancel, drag and rapid reversal')
  } else {
    assert.equal(await periods.locator('canvas').count(),0)
    await items.first().tap()
    assert.equal(await pressedIndex(),0)
    console.log('PASS',app || theme,'reduced-motion tabs')
  }
  const detailed = !reduced
  if (detailed) {
    for (const interval of ['日','周','月']) {
      await click(interval)
      await text(interval === '日' ? '今日时长' : '本' + interval + '时长').waitFor()
    }
  }
  await host.locator('.glass-counter').evaluate(el => el.scrollIntoView({block:'center'}))
  await click('年')
  if (!reduced) {
    await host.locator('.glass-counter .t-reel-col').nth(3).waitFor()
    await snapshot('counter')
  }
  await text('本年时长').waitFor()
  const yearHours = await page.evaluate(() => {
    const year = new Date().getFullYear()
    return new Date(year, 1, 29).getMonth() === 1 ? '8784h' : '8760h'
  })
  assert.equal(await host.locator('.glass-counter').getAttribute('aria-label'), yearHours)
  if (reduced) {
    // The actions pane has no tracks. Only badges and buttons retain their lenses.
    const badge = host.locator('.glass-badge')
    await badge.scrollIntoViewIfNeeded()
    const lens = badge.locator('canvas')
    await lens.waitFor({state:'visible'})
    assert.ok(await host.locator('canvas').evaluateAll(nodes=>nodes.every(canvas =>
      ['badge','button'].includes(canvas.parentElement.dataset.glassHost))))
    const before = await lens.evaluate(c=>c.toDataURL())
    await page.waitForTimeout(450)
    assert.equal(await lens.evaluate(c=>c.toDataURL())===before,true,'badge moved while motion was reduced')
  } else {
    for (const kind of ['badge', 'group', 'action', 'card']) {
      await host.locator('[data-glass-host="' + kind + '"] > canvas').waitFor({ state: 'attached' })
    }
  }
  await capture('actions')
  await frame('tabs', host.locator('.glass-examples__hero'))
  await frame('card', host.locator('.glass-examples__scene'))
  await frame('badge', host.locator('.glass-badge'))
  await frame('button-group', host.locator('.glass-buttons'))
  await click('增加')
  await text('当前计数　2').waitFor()
  if (detailed) {
    await click('减少')
    await text('当前计数　1').waitFor()
    await click('增加')
    await click('重置')
    await text('当前计数　1').waitFor()
  }
  await frame('action-button', host.locator('.glass-action'))
  await click('播放按钮动效')
  await text('已完成').waitFor()
  await drag('.slide-confirm__track', .07, .44)
  assert.equal(await text('已确认').count(), 0)
  await drag('.slide-confirm__track', .07, .96)
  await text('已确认').waitFor()
  if (detailed) {
    await click('重新体验')
    await text('播放按钮动效').waitFor()
  }

  await click('输入')
  await capture('fields')
  const input = host.locator('.mobile-field input')
  await input.fill('城')
  await text('请至少输入两个字').waitFor()
  await input.fill('城市')
  await frame('input', input)
  await text('请至少输入两个字').waitFor({ state: 'hidden' })
  await host.locator('.mobile-field__clear').evaluate(el => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(250)
  await host.locator('.mobile-field__clear').tap()
  await page.waitForFunction(() => !document.querySelector('.mobile-field input').value)
  await host.locator('.glass-search input').fill('杭州')
  await host.locator('.mobile-search__suggestion').nth(1).waitFor()
  await frame('search', host.locator('.glass-search'))
  if (detailed) assert.equal(await host.locator('.glass-search canvas').first().evaluate(e=>getComputedStyle(e).visibility),'hidden')
  if (detailed) {
    for (const label of ['站点','城市']) {
      const chip = host.locator('.glass-search__drop').filter({hasText:label})
      await chip.tap()
      await host.locator('.mobile-search__suggestion').nth(1).waitFor({state:'hidden'})
      assert.equal(await chip.getAttribute('aria-pressed'),'true')
      const option = host.locator('.mobile-search__suggestion').first()
      assert.match(await option.innerText(),label === '站点' ? /杭州东站/ : /杭州/)
      assert.match(await option.getAttribute('id'),/-suggestions-0$/)
      await chip.tap()
      await host.locator('.mobile-search__suggestion').nth(1).waitFor()
    }
  }
  await host.locator('.mobile-search__suggestion').first().tap()
  await host.locator('.mobile-search__clear').tap()
  await host.locator('.glass-search__layers').waitFor({ state:'hidden' })
  assert.equal(await host.locator('.glass-search input').inputValue(),'')
  if (detailed) {
    const input = host.locator('.glass-search input')
    await input.fill('杭')
    await host.locator('.mobile-search__rest').waitFor()
    assert.equal(await host.locator('.mobile-search__rest').textContent(), '州')
    await input.press('ArrowRight')
    await page.waitForFunction(()=>document.querySelector('.glass-search input')?.value==='杭州')
    await input.press('Escape')
    await page.waitForFunction(()=>document.querySelector('.glass-search input')?.value==='')
  }
  await frame('select-rest',host.locator('#glass-city'))
  await openPopup('city', 'select')
  await page.waitForTimeout(750)
  const unavailable = page.locator('.mobile-select__option[disabled]:visible')
  assert.equal(await unavailable.count(),1)
  await unavailable.evaluate(e => e.click())
  await unavailable.waitFor()
  const firstChoice = await visible('.mobile-select__option').boundingBox()
  assert.equal(firstChoice.height,40)
  await frame('select', visible('.mobile-select__option'))
  await text('南京').tap()
  await visible('.mobile-select__option').waitFor({ state: 'hidden' })
  await text('南京').waitFor()
  const city = host.locator('#glass-city')
  await city.tap()
  const selectedCity = visible('.mobile-select__option--selected')
  await selectedCity.waitFor()
  await waitForSelectedCity(page)
  assert.equal((await selectedCity.innerText()).trim(),'南京')
  const activeRow = await selectedCity.evaluate(e=>{
    const css=getComputedStyle(e)
    return [css.backgroundColor,css.fontWeight,css.borderRadius,e.offsetHeight]
  })
  assert.deepEqual(activeRow,[theme==='dark'?'rgba(255, 255, 255, 0.12)':'rgba(0, 0, 0, 0.08)','600','16px',40])
  const tick = selectedCity.locator('.mobile-selection-mark__ink')
  assert.equal(await tick.evaluate(el=>getComputedStyle(el).opacity),'1')
  assert.equal(await page.locator('.mobile-select__option:visible .mobile-selection-mark--selected').count(),1)
  await frame('select-checked', selectedCity)
  await page.keyboard.press('Escape')
  await selectedCity.waitFor({ state:'hidden' })
  const removeCity=host.locator('.mobile-select__clear')
  await removeCity.tap()
  assert.equal(await removeCity.count(),0)
  assert.match(await city.innerText(),/选择目的地/)
  await city.tap()
  await visible('.mobile-select__option').waitFor()
  assert.equal(await selectedCity.count(),0)
  await text('南京').tap()
  await visible('.mobile-select__option').waitFor({ state:'hidden' })
  assert.match(await city.innerText(),/南京/)
  const toggle = host.locator('[role=switch]')
  for (const surface of ['.glass-setting__track','.mobile-checkbox__indicator','.glass-range']) {
    const track = host.locator(surface + '[data-glass-track]')
    await track.waitFor()
    assert.equal(await track.locator('canvas').count(),1)
  }
  await frame('switch', toggle)
  await toggle.tap()
  await host.locator('.glass-range[aria-disabled=true]').waitFor()
  await toggle.tap()
  await host.locator('.glass-range[aria-disabled=false]').waitFor()
  await host.locator('.mobile-checkbox').tap()
  await host.locator('.mobile-checkbox[aria-checked=true]').waitFor()
  await frame('checkbox', host.locator('.mobile-checkbox'))
  await drag('.glass-range', .3, .83)
  const range = host.locator('.glass-range')
  assert.equal(await range.getAttribute('aria-valuenow'), '100')
  await range.press('Home')
  await host.locator('.glass-range[aria-valuenow="5"]').waitFor()
  const drum = host.locator('.glass-reel__drums')
  await drum.waitFor()
  assert.equal(await drum.locator('[data-reel]').count(),5)
  assert.equal(await drum.locator('[data-window]').first().evaluate(el=>el.offsetHeight),36)
  await host.locator('[role=spinbutton]').first().press('ArrowUp')
  await page.getByText(/2029-02-28/).first().waitFor()
  const wheels = host.locator('.glass-reel [role=spinbutton]')
  await wheels.last().press('ArrowUp')
  await page.getByText(/2029-02-28.*08:35/).first().waitFor()
  // Check the actual painted row. The accessible value changes before the spring lands.
  const landed = async () => {
    const caption = await host.locator('.glass-examples__section .glass-examples__caption').innerText()
    const expected = caption.match(/\d+/g)?.map(Number)
    assert.equal(expected?.length,5,caption)
    await page.waitForFunction(values => {
      const cols = Array.from(document.querySelectorAll('.glass-examples [data-reel]'))
      return cols.length === values.length && cols.every((col,i) => {
        if (Number(col.getAttribute('aria-valuenow')) !== values[i]) return false
        const window = col.querySelector('[data-window]')
        if (!window) return false
        const box = window.getBoundingClientRect()
        return Array.from(window.children).some(row => {
          if (row.style.opacity !== '1' || parseInt(row.textContent,10) !== values[i]) return false
          const item = row.getBoundingClientRect()
          return item.height > 35 && Math.abs(item.top + item.height/2 - box.top - box.height/2) < .1
        })
      })
    },expected,{timeout:10000})
    console.log('PASS',app || theme,'date-reel visible',caption)
  }
  await landed()
  await frame('date-reel', host.locator('.glass-reel'))
  const quick = host.locator('.glass-examples__quick')
  assert.equal(await quick.count(), 3)
  {
    await quick.nth(1).evaluate(el => el.scrollIntoView({block:'center'}))
    await page.waitForFunction(() => {
      const controls = Array.from(document.querySelectorAll('.glass-examples__quick'))
      return controls.length === 3 && controls.every(el => {
        const lens = el.querySelector(':scope > canvas')
        return el.hasAttribute('data-glass-paint') && lens?.width > 1 && lens.height > 1
      })
    },null,{timeout:20000})
    const buttons = await quick.evaluateAll(nodes=>nodes.map(el=>{
      const box=el.getBoundingClientRect()
      const canvas=el.querySelector(':scope > canvas')
      return {material:el.dataset.material,kind:el.dataset.glassHost,height:box.height,
        visible:getComputedStyle(canvas).visibility,width:canvas.width}
    }))
    console.log('date-reel materials',app,theme,JSON.stringify(buttons))
    assert.deepEqual(buttons.map(b=>b.material),['tinted','clear','tinted'])
    assert.ok(buttons.every(b=>b.kind==='button' && b.height>=44 && b.visible==='visible'))
    // Re-entering at the same position can reuse identical WebGL uniforms.
    // Check actual pixels after clipping, not just the dimensions of the canvas.
    const paintCounts = () => quick.evaluateAll(nodes => nodes.map(el => {
      const canvas = el.querySelector(':scope > canvas')
      if (!canvas || !el.hasAttribute('data-glass-paint')) return 0
      const {width,height} = canvas
      const pixels = canvas.getContext('2d').getImageData(0,0,width,height).data
      let count = 0
      for (let i=3; i<pixels.length; i+=4) if (pixels[i]>0) count++
      return count
    }))
    const beforeScroll = await paintCounts()
    assert.ok(beforeScroll.every(n=>n>0), 'empty initial button '+beforeScroll)
    for (let pass=0; pass<2; pass++) {
      await periods.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await page.waitForTimeout(300)
      assert.ok(await quick.first().evaluate(el=>el.getBoundingClientRect().top>innerHeight),'button must leave the viewport')
      await quick.nth(1).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await page.waitForTimeout(420)
      const afterScroll = await paintCounts()
      console.log('button pixels',app || theme,pass,beforeScroll,afterScroll)
      assert.ok(afterScroll.every((n,i)=>n>beforeScroll[i]*.8),'lost glass after scroll')
    }
    if (reduced) {
      // A stationary lens can refract its neighbours, but never follow a press.
      const target = quick.nth(1)
      const rect = await target.boundingBox()
      await page.waitForTimeout(280)
      const pixels = () => target.locator('canvas').evaluate(canvas=>canvas.toDataURL())
      const before = await pixels()
      const touchPoints = [{ x:rect.x+rect.width/2, y:rect.y+rect.height/2, id:3 }]
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints})
      try {
        await page.waitForTimeout(260)
        assert.deepEqual(await target.boundingBox(),rect,'stationary glass moved during a press')
        assert.ok(await pixels()===before,'stationary glass repainted a moving highlight')
      } finally {
        await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
      }
      console.log('PASS',app || theme,'stationary preset geometry and pixels')
      await snapshot('presets-reduced')
    } else await snapshot('presets')
  }
  assert.ok(await quick.evaluateAll(els => els.every(el => getComputedStyle(el).alignItems === 'center')))
  for (const label of ['下一整点','明天 9:00','周一 9:00']) {
    await click(label)
    const chosen = await host.locator('.glass-examples__section .glass-examples__caption').innerText()
    assert.match(chosen, label === '下一整点' ? /:00$/ : /09:00$/)
    if (label === '周一 9:00') assert.equal(new Date(chosen.slice(0,10)+'T09:00').getDay(),1)
    assert.equal(await wheels.last().getAttribute('aria-valuetext'),'00')
    await landed()
  }

  await click('弹层')
  await openPopup('drop', 'dropdown-menu')
  await frame('dropdown-menu', visible('#glass-drop-panel'))
  async function acknowledgeDropdown(expected) {
    const toast = visible('.glass-toast').filter({ hasText: expected })
    await toast.waitFor()
    await visible('#glass-drop-panel').waitFor({state:'hidden'})
    await toast.locator('.glass-toast__action').tap()
    await toast.waitFor({state:'hidden'})
  }
  await click('清空标题')
  await acknowledgeDropdown('标题已清空')
  if (detailed) {
    await host.locator('#glass-drop').tap()
    await click('清空时间')
    await acknowledgeDropdown('时间已清空')
  }
  await openPopup('pop', 'popover')
  await visible('#glass-pop-panel').waitFor()
  await capture('popover')
  await frame('popover', visible('#glass-pop-panel'))
  const reminderPanel = visible('#glass-pop-panel')
  if(await reminderPanel.locator('.mobile-sheet__close').isVisible()) await reminderPanel.locator('.mobile-sheet__close').tap()
  else await page.keyboard.press('Escape')
  await visible('#glass-pop-panel').waitFor({state:'hidden'})
  if (detailed) {
    for (const minutes of [5,15,30]) {
      await host.locator('#glass-pop').tap()
      const label = '提前 ' + minutes + ' 分钟'
      await visible('#glass-pop-panel').getByText(label,{exact:true}).tap()
      await visible('#glass-pop-panel').waitFor({state:'hidden'})
      const preset = host.locator('#glass-pop')
      assert.equal(await preset.getAttribute('aria-label'), label)
      await page.waitForFunction(() => {
        const el = document.getElementById('glass-pop')
        return el && !el.hasAttribute('data-glass-morphing')
          && [...el.querySelectorAll('[data-glass-char]')].every(ch => Number(getComputedStyle(ch).opacity) >= .99)
      }, null, {timeout:3000})
    }
    await host.locator('#glass-menu').tap()
    await visible('#glass-menu-panel').waitFor()
    await page.keyboard.press('Escape')
    await visible('#glass-menu-panel').waitFor({state:'hidden'})
    assert.equal(await page.locator('[data-glass-popup]').count(), 0)
  }
  await openPopup('menu', 'menu')
  await frame('menu', visible('#glass-menu-panel'))
  if (detailed) {
    await click('重复提醒')
    await click('切换城市')
    await click('武汉')
    await page.keyboard.press('ArrowLeft')
    await visible('#glass-menu-branch-0-1-panel').waitFor({state:'hidden'})
    assert.equal(await page.evaluate(() => document.activeElement?.id),'glass-menu-branch-0-1')
  }
  await click('切换城市')
  await click('杭州')
  await page.keyboard.press('Escape')
  await visible('#glass-menu-branch-0-1-panel').waitFor({state:'hidden'})
  assert.ok(await visible('#glass-menu-panel').isVisible())
  await page.keyboard.press('Escape')
  await visible('#glass-menu-panel').waitFor({state:'hidden'})
  await page.waitForTimeout(320)
  if (app && !reduced) await frame('button', text('预览对话框'))
  if (app || reduced) await click('预览对话框')
  else await frame('button', host.locator('.mobile-action--primary').first(), true)
  await visible('.mobile-confirm__submit').waitFor()
  await capture('dialog')
  await frame('dialog', visible('.mobile-confirm'))
  if (detailed) {
    await click('取消')
    await visible('.mobile-confirm').waitFor({state:'hidden'})
    await click('预览对话框')
  }
  await visible('.mobile-confirm__submit').waitFor()
  await visible('.mobile-confirm__submit').tap()
  await visible('.glass-toast .mobile-action').tap()
  await page.waitForTimeout(350)
  await click('显示通知')
  await frame('toast', visible('.glass-toast'))
  await visible('.glass-toast .mobile-action').tap()
  await visible('.glass-toast').waitFor({state:'hidden'})
  for (let n=0;n<3;n++) await click('显示通知')
  const stack = page.locator('.glass-toast:visible')
  await capture('toast-stack')
  const bounds = () => stack.evaluateAll(els => els.map(el => {
    const rect=el.getBoundingClientRect()
    return {x:rect.x,top:rect.top,bottom:rect.bottom,width:rect.width}
  }))
  const pile = await bounds()
  assert.equal(pile.length,3)
  assert.ok(Math.abs(pile[1].width/pile[0].width - .95)<.005)
  assert.ok(Math.abs(pile[2].bottom-pile[0].bottom-20)<1)
  await stack.first().locator('.glass-toast__copy').tap()
  await capture('toast-expanded')
  const rows = await bounds()
  assert.ok(rows.every((r,i) => r.x>=0 && r.x+r.width<=width+1 && (!i || Math.abs(r.top-rows[i-1].bottom-10)<1)))
  await page.locator('.glass-toaster__head [aria-label="收起"]').tap()
  await page.waitForTimeout(550)
  await stack.first().locator('.glass-toast__copy').tap()
  await page.locator('.glass-toaster__head [aria-label="全部清除"]').tap()
  await stack.first().waitFor({state:'hidden'})

  await click('动效')
  const carousel = host.locator('.glass-carousel')
  const dots = carousel.locator('.glass-carousel__step')
  const play = carousel.locator('.glass-carousel__play')
  await carousel.evaluate(el => el.scrollIntoView({block:'center'}))
  await page.waitForTimeout(540)
  if (!reduced) {
    await carousel.locator('.mobile-carousel-edge:visible').nth(1).waitFor()
    assert.equal(await carousel.locator('.mobile-carousel-edge').count(),2)
    assert.ok(await carousel.evaluate(el => el.hasAttribute('data-glass-carousel-bent')))
  } else assert.equal(await carousel.locator('.mobile-carousel-edge').count(),0)
  await frame('carousel',carousel)
  assert.equal(await dots.count(),7)
  assert.equal(await dots.nth(1).getAttribute('aria-pressed'),'true')
  await dots.nth(3).tap()
  await page.waitForTimeout(520)
  assert.equal(await dots.nth(3).getAttribute('aria-pressed'),'true')
  // The swiper has snapped, but the reference's softer spring is still
  // displaying a gap. Measure the face, not just the page index.
  const glide = await carousel.evaluate(el => {
    const slot = el.querySelector('.glass-carousel__face--current')
    const centre = node => { const b=node.getBoundingClientRect();return b.left+b.width/2 }
    const mid = centre(el.querySelector('.glass-carousel__window'))
    return {raw:centre(slot.parentElement)-mid,shown:centre(slot)-mid,
      opacity:Number(getComputedStyle(slot).opacity),active:el.hasAttribute('data-glass-carousel-glide')}
  })
  console.log('carousel glide',app || theme,JSON.stringify(glide))
  assert.equal(glide.active,!reduced)
  assert.ok(Math.abs(glide.raw)<1.5,'swiper has landed')
  if (reduced) assert.ok(Math.abs(glide.shown)<1.5,'reduced motion snaps directly')
  else assert.ok(glide.shown>2 && glide.opacity<1,'carousel keeps moving after the swiper lands')
  if (app) await page.screenshot({path:join(out,app+'-carousel-'+(reduced?'still':'glide')+'.png')})
  await play.tap()
  await carousel.locator('[aria-label="暂停轮播"]').waitFor()
  // Earlier pointer tests may have left a mouse over the scrolled gallery.
  // A real hover intentionally suspends rotation, even when play was tapped.
  const paused = () => carousel.locator('.glass-carousel__layout--paused').count()
  console.log('carousel prior hover',app || theme,await paused(),await carousel.evaluate(el=>el.matches(':hover')))
  const region = await carousel.boundingBox()
  await page.mouse.move(region.x+region.width/2,region.y+region.height/2)
  await carousel.locator('.glass-carousel__layout--paused').waitFor()
  await page.waitForTimeout(3200)
  assert.equal(await dots.nth(3).getAttribute('aria-pressed'),'true','no advance under the pointer')
  await page.mouse.move(1,1)
  await carousel.locator('.glass-carousel__layout--paused').waitFor({state:'detached'})
  console.log('PASS',app || theme,'hover holds rotation, mouse has exited')
  if (!app && !reduced) await page.screenshot({path:join(out,theme+'-playing-carousel.png')})
  await dots.nth(4).and(page.locator('[aria-pressed=true]')).waitFor({timeout:8500})
  await play.tap()
  await carousel.locator('[aria-label="播放轮播"]').waitFor()
  await page.waitForTimeout(500)
  await dots.nth(4).press('ArrowLeft')
  await dots.nth(3).and(page.locator('[aria-pressed=true]')).waitFor()
  if (detailed) {
    for (const i of [0,1,2,3,4,5,6]) {
      await dots.nth(i).tap()
      await page.waitForTimeout(510)
      assert.equal(await dots.nth(i).getAttribute('aria-pressed'),'true')
    }
    await dots.last().press('Home')
    await page.waitForTimeout(600)
    assert.equal(await dots.first().getAttribute('aria-pressed'),'true')
  }
  await click('纵向')
  const vertical = host.locator('.glass-carousel--vertical')
  const arrows = vertical.locator('.glass-carousel__arrows .mobile-action')
  await vertical.evaluate(el => el.scrollIntoView({block:'center'}))
  await page.waitForTimeout(600)
  await dots.nth(2).tap()
  await page.waitForTimeout(600)
  await arrows.last().tap()
  await dots.nth(3).and(page.locator('[aria-pressed=true]')).waitFor()
  await page.waitForTimeout(600)
  await arrows.first().tap()
  await dots.nth(2).and(page.locator('[aria-pressed=true]')).waitFor()
  await page.waitForTimeout(600)
  assert.equal(await vertical.locator('.mobile-carousel-edge').count(),reduced?0:2)
  await page.screenshot({path:join(out,(app || theme+'-'+width)+'-vertical-carousel.png')})
  await click('横向')
  await host.locator('.glass-carousel:not(.glass-carousel--vertical)').waitFor()
  const pills = host.locator('.glass-fold:not(.glass-fold--tiles)')
  const tiles = host.locator('.glass-fold--tiles')
  const controls = label => pills.locator('[aria-label="' + label + '"]')
  const heading = pills.locator('.glass-fold__head').first()
  const tile = tiles.locator('.glass-fold__trigger').first()
  // Both accordion variants can coexist on a single page. A repeated item
  // key must never point to a neighbouring accordion's disclosure panel.
  const references = await host.locator('[data-glass-accordion-item]').evaluateAll(rows=>rows.map(row=>{
    const trigger = row.querySelector('[aria-controls]')
    const panel = row.querySelector('[data-glass-accordion-panel]')
    return !!trigger?.id && !!panel?.id && panel.getAttribute('role') === 'region'
      && document.getElementById(trigger.getAttribute('aria-controls')) === panel
      && document.getElementById(panel.getAttribute('aria-labelledby')) === trigger
  }))
  assert.ok(references.length >= 4 && references.every(Boolean),'accordion region links')
  if (detailed) {
    await pills.locator('[data-glass-accordion-item]').first().evaluate(el => {
      const sizes = new Set()
      new MutationObserver(() => {
        if (el.style.width) sizes.add(el.style.width)
        el.dataset.auditFrames = String(sizes.size)
      }).observe(el, {attributes:true,attributeFilter:['style']})
    })
  }
  assert.equal(await tiles.locator('.glass-fold__answer').first().evaluate(el=>el.offsetHeight),0)
  await heading.tap()
  await controls('下一项').waitFor()
  await page.waitForTimeout(680)
  assert.equal(await controls('上一项').getAttribute('aria-disabled'), 'true')
  if (detailed) assert.ok(Number(await pills.locator('[data-audit-frames]').first().getAttribute('data-audit-frames')) > 1)
  await controls('下一项').tap()
  await pills.locator('[data-open] .glass-fold__detail').filter({ hasText: '开启系统' }).waitFor()
  await capture('motion')
  await frame('accordion', pills)
  await controls('上一项').tap()
  await page.waitForTimeout(650)
  await controls('收起面板').tap()
  await pills.locator('[data-open]').waitFor({state:'hidden'})
  await heading.focus()
  await page.keyboard.press('Enter')
  const foldRegion = pills.locator('[data-open] [role=region]').first()
  await foldRegion.waitFor()
  // A hidden trigger can retain focus during its first 150ms. Escape needs
  // to work after the card has settled, including with reduced motion.
  await page.waitForTimeout(reduced ? 150 : 650)
  assert.ok(await foldRegion.evaluate(el=>el===document.activeElement),'open card owns keyboard focus')
  await page.keyboard.press('Escape')
  await pills.locator('[data-open]').waitFor({state:'hidden'})
  await page.waitForTimeout(reduced ? 150 : 600)
  assert.ok(await heading.evaluate(el=>el===document.activeElement),'closed card restores focus')
  await tile.tap()
  await tiles.locator('[data-open]').waitFor()
  await page.waitForTimeout(850)
  await frame('accordion-tiles', tiles)
  const turn = tiles.locator('.glass-fold__trigger').nth(1)
  await turn.tap()
  await tile.tap()
  await page.waitForTimeout(reduced ? 80 : 850)
  assert.deepEqual(await tiles.locator('.glass-fold__trigger').evaluateAll(list=>list.map(el=>el.getAttribute('aria-expanded'))),['true','false'])
  const measured = await tiles.locator('.glass-fold__answer').evaluateAll(list=>list.map(el=>[el.offsetHeight,el.firstElementChild.offsetHeight,el.inert]))
  assert.equal(measured[0][0],measured[0][1],'open accordion must return to natural height')
  assert.equal(measured[1][0],0,'interrupted panel must finish closing')
  assert.deepEqual(measured.map(row=>row[2]),[false,true])
  console.log('Accordion reversal',theme,width,measured)
  if (detailed) {
    await tile.evaluate(el => {
      const panel = el.parentElement.querySelector('.glass-fold__answer')
      const original = panel.offsetHeight
      const observer = new MutationObserver(() => {
        if (panel.offsetHeight > 0 && panel.offsetHeight < original) {
          panel.dataset.auditShrink = 'true'
          observer.disconnect()
        }
      })
      observer.observe(panel, {attributes:true,attributeFilter:['style']})
    })
  }
  await tile.tap()
  await tiles.locator('[data-open]').waitFor({state:'detached'})
  const collapsed = await tiles.locator('.glass-fold__answer').first().evaluate(async el=>{
    const start=performance.now()
    let frames=0
    while (el.offsetHeight && performance.now()-start<4000) {
      await new Promise(requestAnimationFrame)
      frames++
    }
    return {height:el.offsetHeight, frames, ms:Math.round(performance.now()-start)}
  })
  console.log('Tile close',theme,width,collapsed)
  assert.equal(collapsed.height,0,'accordion must finish collapsing')
  if (detailed) assert.equal(await tiles.locator('[data-audit-shrink]').count(),1)
  await page.evaluate(() => {
    const root = document.documentElement
    const observer = new MutationObserver(() => {
      if (!root.hasAttribute('data-sweep')) return
      root.dataset.sweepObserved = '1'
      observer.disconnect()
    })
    observer.observe(root, { attributes: true, attributeFilter: ['data-sweep'] })
  })
  await text('切换方向').tap()
  if (!reduced) {
    await page.locator('html[data-sweep]').waitFor({state:'attached'})
    await page.waitForTimeout(220)
    await snapshot('sweep')
  }
  await text('从右到左').waitFor()
  await page.locator('html[data-sweep]').waitFor({ state: 'detached' })
  assert.equal(await page.locator('html[data-sweep-observed]').count(), reduced ? 0 : 1)
  if (app === 'fishing') {
    await page.emulateMedia({colorScheme:theme === 'dark' ? 'light' : 'dark'})
    await visible('.mobile-workspace.mobile-appearance-' + (theme === 'dark' ? 'light' : 'dark')).waitFor()
    await page.emulateMedia({colorScheme:theme})
    await visible('.mobile-workspace.mobile-appearance-' + theme).waitFor()
    return
  }
  await click(theme === 'dark' ? '亮色' : '暗色')
  await visible('.mobile-workspace.mobile-appearance-' + (theme === 'dark' ? 'light' : 'dark')).waitFor()
  await click('跟随系统')
  await visible('.mobile-workspace.mobile-appearance-' + theme).waitFor()
}
