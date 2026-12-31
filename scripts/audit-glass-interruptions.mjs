// Paired local previews, one page at a time. Optional arguments: [light|dark] [demo ...].
// The link navigates within its iframe, to a response fulfilled entirely by Playwright.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const cases = {
  'glass-button-link': link,
  'glass-slide-to-confirm-mirror': mirror,
  'glass-dialog-inline': album,
  'glass-dropdown-menu-basic': menu,
  'glass-dropdown-menu-stretch': menu,
}
const args = process.argv.slice(2)
const themes = ['light','dark'].includes(args[0]) ? [args.shift()] : ['light','dark']
const demos = args.length ? args : Object.keys(cases)
for (const name of demos) assert.ok(Object.hasOwn(cases,name), 'Unknown demo ' + name)
const dir = process.env.GLASS_AUDIT_DIR || 'artifacts/glass-controls/interruptions'
const origin = 'http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780)
const kit = 'http://127.0.0.1:' + (process.env.GLASS_KIT_PORT || 18774)
const docs = 'https://liquidglass.onemorethink.dev/docs'
const timeout = Number(process.env.GLASS_TIMEOUT) || 60000
mkdirSync(dir, { recursive:true })

async function offline(context, result) {
  await context.routeWebSocket(/.*/, socket => socket.close())
  await context.route('**/*', route => {
    const req = route.request()
    const url = new URL(req.url())
    if (req.method() === 'GET') {
      if (req.isNavigationRequest() && [origin + '/docs', docs].includes(url.href)) {
        result.docs.push(url.href)
        return route.fulfill({ contentType:'text/html',
          body:'<!doctype html><title>Offline docs</title><main id="offline-docs">Offline docs</main>' })
      }
      if (url.origin === origin || url.origin === kit) return route.continue()
    }
    result.blocked.push([req.method(), url.origin, url.pathname])
    return route.abort()
  })
}

async function focus(target) {
  return target.evaluate(async node => {
    // Let the focus trap release the previous control on the renderer's own frames.
    for (let i=0; i<3; i++) await new Promise(requestAnimationFrame)
    const active = document.activeElement
    if (node.contains(active)) return 'trigger'
    return active === document.body ? 'body' : 'other'
  })
}

async function link({ page, frame, scene, local, data, result }) {
  const anchor = scene.locator('a[href]').filter({ hasText:'Read the docs' })
  const expected = local ? docs : origin + '/docs'
  const original = await anchor.evaluate(a => ({ destination:a.href, url:location.href, tab:a.tabIndex, target:a.target }))
  data.original = original
  assert.equal(original.destination,expected)
  assert.equal(original.tab,0)
  assert.ok(!original.target || original.target === '_self')
  const baseline = result.docs.length
  await anchor.press('Space')
  assert.equal(await focus(anchor),'trigger')
  assert.equal(result.docs.length,baseline,'Space must not follow a native link')
  const returned = data.returned = []
  const parent = page.url()
  const session = await page.context().newCDPSession(page)
  const trips = data.history = []
  const transitions = data.navigations = []
  const log = child => transitions.push({ main:child === page.mainFrame(), url:child.url() })
  const entry = async () => {
    const { currentIndex, entries } = await session.send('Page.getNavigationHistory')
    return { index:currentIndex, id:entries[currentIndex].id, top:page.url() }
  }
  page.on('framenavigated', log)
  try {
    await page.waitForLoadState('load')
    for (let visit=1; visit<=2; visit++) {
      if (visit === 2) await anchor.focus()
      const trip = { visit, before:await entry() }
      trips.push(trip)
      await page.keyboard.press('Enter')
      const marker = frame.locator('main#offline-docs')
      await marker.waitFor()
      assert.equal(await marker.evaluate(() => location.href),expected)
      assert.equal(result.docs.length,baseline+visit,'One offline navigation per Enter')
      assert.equal(result.docs.at(-1),expected)
      trip.docs = await entry()
      assert.equal(trip.docs.top,parent,'The link must only navigate its own frame')
      assert.equal(trip.docs.index,trip.before.index+1,'Enter must create exactly one browser history entry')
      // Back belongs to the tab's joint history. The mocked HTTPS page runs
      // in a third-party child process on the H5 side. It must not be the
      // document responsible for driving a cross-origin history traversal.
      await page.evaluate(() => window.history.back())
      await marker.waitFor({ state:'hidden' })
      await anchor.waitFor()
      trip.back = await entry()
      assert.equal(trip.back.top,parent)
      assert.equal(trip.back.index,trip.before.index,'Back did not traverse exactly one history entry')
      assert.equal(await anchor.evaluate(() => location.href),original.url)
      assert.equal(await anchor.evaluate(a => a.href),expected)
      assert.equal(result.docs.length,baseline+visit,'Back must not follow the link again')
      returned.push(await focus(anchor))
    }
  } finally {
    page.off('framenavigated', log)
    data.finalFrames = page.frames().map(child => child.url())
    await session.detach()
  }
  return returned
}

async function mirror({ page, scene, data }) {
  const track = scene.locator('[data-glass-value][data-state]').first()
  const thumb = track.locator('[data-glass-slide="thumb"]')
  await thumb.waitFor()
  await track.scrollIntoViewIfNeeded()
  const box = await track.boundingBox()
  assert.equal(box.height,96)
  const travel = box.width - box.height
  assert.ok(travel > 0)
  const states = await track.evaluateHandle(el => {
    const history = { phases:[], events:[] }
    const observer = new MutationObserver(changes => {
      for (const record of changes) history.phases.push([record.oldValue,el.dataset.state])
    })
    observer.observe(el,{ attributeOldValue:true, attributeFilter:['data-state'] })
    for (const type of ['pointerdown','pointerup','pointercancel']) {
      el.addEventListener(type, event => history.events.push([event.type,event.pointerType]))
    }
    return () => { observer.disconnect(); return history }
  })
  const session = await page.context().newCDPSession(page)
  const touch = (type,at) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints:at === undefined ? [] : [{ id:1, x:box.x+48+at*travel, y:box.y+48 }],
  })
  const samples = data.samples = []
  async function sample(percent) {
    const state = await track.evaluate(async (el, { percent, timeout }) => {
      const start = performance.now()
      const thumb = el.querySelector('[data-glass-slide="thumb"]')
      const fill = el.querySelector('[data-glass-slide="fill"]')
      let stable = 0
      while (performance.now() - start < timeout) {
        await new Promise(requestAnimationFrame)
        const value = Number(el.dataset.glassValue)
        if (el.dataset.state !== 'idle') throw Error('Unexpected confirmation ' + el.dataset.state)
        // The spring can overshoot the start while the progress is clamped to zero.
        const x = thumb.getBoundingClientRect().left - el.getBoundingClientRect().left
        const reached = percent ? Math.abs(value-percent)<=1 : value===0 && Math.abs(x-4)<=1
        stable = reached ? stable+1 : 0
        // glass-slide-to-confirm.tsx allows a flick from 50% for at most 2 × 80ms.
        if (stable < 4 || performance.now() - start < 180) continue
        return { percent, value, x, bare:getComputedStyle(fill).visibility === 'hidden',
          focused:el.contains(document.activeElement), ms:Math.round(performance.now()-start) }
      }
      throw Error('Thumb did not settle at ' + percent + '%. Last value ' + el.dataset.glassValue)
    }, { percent, timeout })
    samples.push(state)
    assert.ok(state.bare, 'Mirror track filled')
    assert.ok(Math.abs(state.x-(4+travel*percent/100))<=2, 'Thumb and progress differ ' + state.x)
  }
  try {
    // Stop the initial idle nudge before measuring the displacement.
    await touch('touchStart',0)
    await touch('touchCancel')
    await sample(0)
    for (const [percent,end] of [[50,'touchEnd'],[92,'touchCancel'],[50,'touchEnd']]) {
      await touch('touchStart',0)
      for (let i=1; i<=6; i++) await touch('touchMove',percent*i/600)
      await sample(percent)
      await touch(end)
      await sample(0)
    }
  } finally {
    data.history = await states.evaluate(read => read())
    await states.dispose()
    await session.detach()
  }
  assert.deepEqual(data.history.phases,[], 'A release or cancellation started the alarm action')
  const events = ['pointercancel','pointerup','pointercancel','pointerup'].flatMap(end => ['pointerdown',end])
  assert.deepEqual(data.history.events,events.map(e => [e,'touch']))
  return samples.map(s => [s.percent,s.focused,s.bare])
}

async function album({ page, frame, scene, local, data }) {
  const box = scene.locator(local ? '.kit-album' : ':scope > div').first()
  const trigger = box.locator(local ? '.sample-btn' : 'button').first()
  const dialog = frame.locator('[role=dialog]:visible')
  const overflow = () => frame.locator('body').evaluate(body => body.style.overflow)
  const initial = await overflow()
  const active = data.active = []
  async function open() {
    await trigger.tap()
    await dialog.waitFor()
    assert.equal(await dialog.getAttribute('aria-modal'),null)
    assert.equal(await overflow(),initial)
    active.push(await dialog.evaluate(async el => {
      for (let i=0; i<3; i++) await new Promise(requestAnimationFrame)
      const a = document.activeElement
      return el === a ? 'panel' : el.contains(a) ? a.innerText.trim() : 'outside'
    }))
  }
  async function closed(text) {
    await dialog.waitFor({ state:'hidden' })
    await trigger.filter({ hasText:text }).waitFor()
    active.push(await focus(trigger))
    assert.equal(await overflow(),initial)
  }
  await open()
  const target = await box.evaluate(el => {
    const r = el.getBoundingClientRect(), x = r.left+r.width/2, y = r.top+32
    const hit = document.elementFromPoint(x,y)
    const covered = hit.getBoundingClientRect()
    return { hit:hit.className, withinDialog:!!hit.closest('[role=dialog]'),
      width:covered.width, height:covered.height, albumWidth:r.width, albumHeight:r.height,
      coversOutside:hit.contains(document.elementFromPoint(x,r.top-8)) }
  })
  data.backdrop = target
  assert.ok(!target.withinDialog && !target.coversOutside,'Inline backdrop escaped the album')
  assert.ok(Math.abs(target.width-target.albumWidth)<=1 && Math.abs(target.height-target.albumHeight)<=1,
    'Backdrop bounds do not match the album')
  const rect = await box.boundingBox()
  await page.touchscreen.tap(rect.x+rect.width/2,rect.y+32)
  await closed('Share album')
  assert.equal(await trigger.filter({hasText:'Link copied'}).count(),0)
  await open()
  await dialog.getByText('Copy Link',{exact:true}).tap()
  await closed('Link copied')
  return active
}

function menuState(el) {
  const panel = document.querySelector('[data-glass-popup]')
  const list = panel?.querySelector('[data-glass-list],[role=menu]')
  const rows = [...document.querySelectorAll('[role^=menuitem],.glass-menu__option')].filter(n => n.offsetHeight)
  const selected = rows.find(n => n.contains(document.activeElement) || n.hasAttribute('data-highlighted'))
  return { expanded:el.getAttribute('aria-expanded')==='true', hasPanel:!!panel,
    closing:!!panel?.hasAttribute('data-ending-style'), arriving:!!panel?.hasAttribute('data-glass-arriving'),
    reveal:panel?.style.getPropertyValue('--glass-items'), listOpacity:list ? Number(getComputedStyle(list).opacity) : 0,
    rows:rows.length, order:rows.map(n => getComputedStyle(n).getPropertyValue('--glass-i').trim()),
    active:el.contains(document.activeElement) ? 'trigger' : selected?.innerText.trim() || 'other',
    opacity:rows.map(n => Number(getComputedStyle(n).opacity)) }
}

async function interruptStretch(page, trigger, data) {
  // Both GlassPopup engines intentionally snap an opening/closing key
  // straight to the end. A real pointer is what starts the staggered reveal.
  const bounds = await trigger.boundingBox()
  assert.ok(bounds, 'Stretch trigger missing')
  const samples = []
  const pointer = data.pointer = { samples }
  await page.touchscreen.tap(bounds.x + bounds.width/2, bounds.y + bounds.height/2)
  // Stop on an observed partial frame, before Delete has finished entering.
  // The glass emerges before any row fades, so opacity=0 alone is insufficient.
  for (let elapsed=32; elapsed<=1200; elapsed+=32) {
    await page.clock.runFor(32)
    const state = await trigger.evaluate(menuState)
    samples.push({ elapsed, ...state })
    if (!state.expanded || !state.hasPanel || !state.arriving || state.closing ||
      state.rows !== 4 || state.listOpacity <= 0 || !(Number(state.reveal) > 0)) continue
    const first = state.opacity[0], last = state.opacity.at(-1)
    if (first > last && last < 1 && state.opacity.some(value => value > 0 && value < 1)) {
      pointer.interruptedAt = elapsed
      pointer.order = state.order
      break
    }
  }
  assert.ok(pointer.interruptedAt,'No interruptible staggered stretch motion after touch')
  await page.keyboard.press('Escape')
  await page.clock.runFor(32)
  const closing = pointer.retract = await trigger.evaluate(menuState)
  assert.ok(!closing.expanded && (!closing.hasPanel || closing.closing),'Escape did not interrupt the touch opening')
  await page.clock.runFor(800)
  const closed = pointer.closed = await trigger.evaluate(menuState)
  assert.ok(!closed.expanded && !closed.hasPanel && !closed.rows,'Interrupted stretch left an orphaned panel')
  assert.equal(closed.active,'trigger','Escape must hand focus back to the trigger')
}

async function menu({ page, frame, scene, local, data, result }) {
  const trigger = scene.locator(local ? '.glass-menu__trigger' : 'button').first()
  const rows = frame.locator(local ? '.glass-menu__option:visible' : '[role^=menuitem]:visible')
  const active = frame.locator('[role^=menuitem]:is(:focus,[data-highlighted]),.glass-menu__option:focus')
  await scene.locator(local ? '.glass-menu__trigger[data-glass-ready]' : 'button[data-glass-ready]').first().waitFor()
  await trigger.focus()
  const trace = data.trace = {}
  const snap = async key => trace[key] = await trigger.evaluate(menuState)
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 30000))
  try {
    await page.keyboard.press('ArrowDown')
    await page.clock.runFor(160)
    const opening = await snap('opening')
    assert.ok(opening.expanded && opening.hasPanel && opening.rows===4, 'Missing menu')
    if (result.demo.endsWith('-stretch')) {
      assert.ok(!opening.arriving && opening.listOpacity === 1 && opening.opacity.every(value => value === 1),
        'Keyboard opening must skip stretch motion')
      assert.equal(opening.active,'Rename','ArrowDown must start at the first action')
    }
    await page.keyboard.press('Escape')
    await page.clock.runFor(32)
    const retract = await snap('retract')
    assert.ok(!retract.expanded && (!retract.hasPanel || retract.closing), 'Escape did not start retraction')
    // Do not move focus for the application. An immediate key belongs to
    // whichever control actually received focus as the menu closed.
    await page.keyboard.press('ArrowUp')
    await page.clock.runFor(800)
    await snap('reentry')
  } finally { await page.clock.resume() }
  if (trace.reentry.expanded) await page.keyboard.press('Escape')
  await rows.first().waitFor({ state:'hidden' })
  assert.equal(await focus(trigger),'trigger')
  await snap('closed')
  await page.keyboard.press('ArrowDown')
  await active.filter({ hasText:'Rename' }).first().waitFor()
  await page.keyboard.press('End')
  await active.filter({ hasText:'Delete' }).first().waitFor()
  await snap('reopened')
  await page.keyboard.press('Escape')
  await rows.first().waitFor({ state:'hidden' })
  assert.equal(await focus(trigger),'trigger')
  const end = await snap('end')
  assert.ok(!end.expanded && !end.rows && !end.hasPanel,'Orphaned menu after re-entry')
  const steps = Object.entries(trace).map(([name,s]) => [name,s.expanded,s.active,s.rows])
  if (result.demo.endsWith('-stretch')) {
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 30000))
    try { await interruptStretch(page,trigger,data) } finally { await page.clock.resume() }
    steps.push(['touch-interrupted',data.pointer.order,data.pointer.closed.active])
  }
  return steps
}

const browser = await chromium.launch({
  ...(process.env.GLASS_CHROME ? { channel:'chrome' } : {}), timeout,
  args:['--disable-background-networking','--dns-prefetch-disable','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
})
try {
  for (const colorScheme of themes) {
    const report = []
    for (const demo of demos) {
      const result = { demo, colorScheme, docs:[], blocked:[], errors:[], sides:{}, passed:false }
      report.push(result)
      const page = await browser.newPage({ viewport:{width:1040,height:1000}, hasTouch:true, colorScheme, serviceWorkers:'block' })
      page.setDefaultTimeout(timeout)
      page.on('pageerror', e => result.errors.push(e.message))
      try {
        await offline(page.context(),result)
        if (cases[demo] === menu) await page.clock.install()
        const component = demo.slice(6,demo.lastIndexOf('-'))
        await page.goto(origin+'/?demo='+demo+'#'+component, { waitUntil:'domcontentloaded' })
        await page.frameLocator('#right').locator('.paired.'+demo).waitFor()
        for (const side of ['left','right']) {
          const local = side === 'right'
          const frame = page.frameLocator('#'+side)
          const scene = frame.locator(local ? '.paired.'+demo : '#root')
          const data = result.sides[side] = {}
          try {
            await scene.locator(':scope > *').first().waitFor({state:'attached'})
            if (!local) assert.equal(await scene.evaluate(() => location.hash),'#'+demo)
            data.steps = await cases[demo]({ page, frame, scene, local, data, result })
          } catch (error) { result.errors.push(side+' '+error.stack) }
        }
        assert.equal(page.context().pages().length,1,'Unexpected popup window')
        assert.deepEqual(result.errors,[])
        assert.deepEqual(result.sides.right.steps,result.sides.left.steps,'React and H5 differed')
        result.passed = true
      } catch (error) {
        if (!result.errors.length) result.errors.push(error.stack)
      } finally {
        await page.close()
        result.passed = result.passed && !result.errors.length
        writeFileSync(join(dir,colorScheme+'-interruptions.json'),JSON.stringify(report,null,2))
        console.log(result.passed?'PASS':'FAIL',colorScheme,demo,result.errors.join(' ').slice(0,650))
        if (!result.passed) process.exitCode = 1
      }
    }
  }
} finally { await browser.close() }
