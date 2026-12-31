// With the React + H5 reference preview running, node scripts/audit-glass-input.mjs.
// Measure the two-second hold on the page clock. CSS and Web Animations run
// on the compositor clock, so await their completion before measuring space.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const out = process.env.GLASS_AUDIT_DIR || 'artifacts/glass-controls/input'
const url = new URL(process.env.GLASS_PAIRS_URL || 'http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780))
url.searchParams.set('demo', 'glass-input-basic')
url.hash = 'input'
const timeout = Number(process.env.GLASS_TIMEOUT) || 60000
const rows = []
mkdirSync(out, { recursive:true })

function record(root) {
  const input = root.querySelector('input')
  const form = input.closest('form')
  if (!form) throw Error('Missing subscription form')
  const button = form.querySelector('button[type=submit],.subscribe')
  const field = input.closest('[data-slot="field"],.mobile-field') || input.closest('[data-glass-host]')
  const selector = form.matches('.subscription') ? '.mobile-field__error' : '[aria-hidden="true"] > span'
  const log = { keys:[], submits:[], pills:[], room:[], shakes:[], states:[] }
  const seen = new WeakSet()
  const now = () => Math.round(performance.now())
  const geometry = () => [field, input, button].map(node => {
    const box = node.getBoundingClientRect()
    return { top:box.top, height:box.height, border:getComputedStyle(node).borderTopWidth }
  })
  log.before = geometry()
  const top = () => button.getBoundingClientRect().top - input.getBoundingClientRect().top
  const initial = top()
  let space = false
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') log.keys.push({ at:now(), ime:event.isComposing })
  }, true)
  form.addEventListener('submit', () => log.submits.push(now()), true)

  function inspect() {
    const moved = form.classList.contains('invalid') || button.parentElement.classList.contains('@max-md:translate-y-11')
    if (moved !== space) {
      space = moved
      log.room.push({ at:now(), space })
    }
    // React keeps a separate screen reader message. Only count the visible
    // pills, including one replaced while the previous pill is leaving.
    for (const pill of form.querySelectorAll(selector)) {
      if (seen.has(pill) || pill.textContent.trim() !== 'Enter a valid email address.') continue
      seen.add(pill)
      log.pills.push(now())
    }
    for (const motion of field.getAnimations()) {
      if (seen.has(motion)) continue
      const frames = motion.effect.getKeyframes()
      if (!frames.some(frame => frame.transform?.includes('-2px'))) continue
      seen.add(motion)
      log.shakes.push({ at:now(), duration:motion.effect.getTiming().duration })
    }
  }
  const observer = new MutationObserver(inspect)
  observer.observe(form, { subtree:true, childList:true, attributes:true, attributeFilter:['class'] })
  return {
    log,
    async snapshot(name) {
      inspect()
      const moving = [button, button.parentElement].flatMap(el => el.getAnimations())
        .filter(a => a.playState === 'running' && a.effect.getTiming().iterations === 1)
      await Promise.allSettled(moving.map(a => a.finished))
      const state = { name, at:now(), space, offset:Math.round(top() - initial), focused:input === document.activeElement, geometry:geometry() }
      log.states.push(state)
      return state
    },
    stop() { observer.disconnect() },
  }
}

async function exercise(page, side, row) {
  const scene = page.frameLocator('#' + side).locator(side === 'left' ? '#root' : '.paired.glass-input-basic')
  const input = scene.locator('input:visible').first()
  const label = text => scene.getByText(text, { exact:true }).filter({ visible:true }).first()
  await input.waitFor()
  await label('Subscribe').waitFor()
  // The field's first canvas frame may arrive after the input is mounted.
  // Sample the two renderers from the same painted state.
  if (row.reducedMotion !== 'reduce') await scene.locator('canvas').nth(1).waitFor({ state:'attached' })
  await scene.evaluate(async () => {
    await document.fonts.ready
    for (let n=0; n<3; n++) await new Promise(requestAnimationFrame)
  })
  const probe = await scene.evaluateHandle(record)
  const snapshot = name => probe.evaluate((p, key) => p.snapshot(key), name)
  let paused = false
  try {
    await input.fill('candidate@example.test')
    await input.evaluate(el => {
      const emit = event => el.dispatchEvent(event)
      emit(new CompositionEvent('compositionstart', { bubbles:true }))
      emit(new KeyboardEvent('keydown', { key:'Enter', code:'Enter', bubbles:true, isComposing:true }))
      emit(new CompositionEvent('compositionend', { bubbles:true }))
      emit(new KeyboardEvent('keyup', { key:'Enter', code:'Enter', bubbles:true }))
    })
    const ime = await snapshot('ime')
    assert.ok(ime.focused && !ime.space, 'IME confirmation dismissed the editor or validated the field')
    assert.equal(await probe.evaluate(p => p.log.submits.length), 0, 'IME confirmation submitted the form')
    assert.equal(await label('Subscribed').count(), 0)

    await input.fill('person@-domain.test')
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 30000))
    paused = true
    await page.keyboard.press('Enter')
    await page.clock.runFor(64)
    await page.clock.fastForward(700)
    const first = await snapshot('first')
    assert.ok(first.focused && first.space, 'Missing first failure or lost focus')
    assert.equal(first.offset, 44, 'Incorrect button displacement ' + first.offset)

    // Send the second key to the current focus, without refocusing via a locator.
    await page.keyboard.press('Enter')
    await page.clock.runFor(64)
    await page.clock.fastForward(1800)
    const repeated = await snapshot('repeated')
    assert.ok(repeated.focused && repeated.space, 'First timer dismissed the repeated failure')
    assert.equal(repeated.offset, first.offset)
    await page.clock.runFor(200)
    const leaving = await snapshot('leaving')
    assert.ok(!leaving.space && Math.abs(leaving.offset) <= 1, 'Button did not return as the pill left')
    await page.clock.fastForward(500)
    await page.clock.resume()
    paused = false
    await scene.locator('.mobile-field__error,[aria-hidden="true"] > span')
      .filter({ hasText:'Enter a valid email address.' }).first().waitFor({ state:'hidden' })
    const log = await probe.evaluate(p => p.log)
    for (const state of log.states) {
      assert.deepEqual(state.geometry[1], log.before[1], state.name + ' changed the input box')
    }
    assert.deepEqual(log.keys.map(k => k.ime), [true,false,false])
    assert.equal(log.pills.length, 2, 'A repeated error must start a fresh pill')
    assert.deepEqual(log.room.map(s => s.space), [true,false])
    row.hold = log.room[1].at - log.keys[2].at
    assert.ok(row.hold >= 2000 && row.hold <= 2100, 'Unexpected hold ' + row.hold)
    assert.deepEqual(log.shakes.map(s => s.duration), row.reducedMotion === 'reduce' ? [] : [200,200])

    await input.fill('person+glass@example.test')
    await label('Subscribe').tap()
    await label('Subscribed').waitFor()
    await input.fill('next@example.test')
    await label('Subscribe').waitFor()
    row.touch = true
  } finally {
    if (paused) await page.clock.resume()
    row.events = await probe.evaluate(p => { p.stop(); return p.log })
    await probe.dispose()
  }
}

const browser = await chromium.launch({ ...(process.env.GLASS_CHROME ? { channel:'chrome' } : {}), timeout })
try {
  for (const [width, colorScheme, reducedMotion] of [[393,'light','no-preference'], [320,'dark','reduce']]) {
    const page = await browser.newPage({ viewport:{ width:1040, height:1000 }, hasTouch:true, colorScheme, reducedMotion })
    page.setDefaultTimeout(timeout)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    try {
      await page.clock.install()
      await page.goto(url.href, { waitUntil:'domcontentloaded' })
      await page.addStyleTag({ content:'iframe { width:' + width + 'px }' })
      let expected
      for (const side of ['left','right']) {
        const row = { width, colorScheme, reducedMotion, side, passed:false }
        rows.push(row)
        try {
          await exercise(page, side, row)
          assert.deepEqual(errors, [])
          const geometry = row.events.states.map(s => [s.name,s.space,s.offset])
          if (side === 'left') expected = geometry
          else assert.deepEqual(geometry, expected, 'H5 and React button movement differ')
          row.passed = true
          console.log('PASS', width, colorScheme, reducedMotion, side, row.hold, 'ms', geometry)
        } catch (error) {
          row.error = error.stack
          row.errors = [...errors]
          console.error('FAIL', width, colorScheme, side, error.message)
          process.exitCode = 1
        } finally {
          writeFileSync(join(out,'input.json'), JSON.stringify(rows,null,2))
        }
      }
    } finally { await page.close() }
  }
} finally { await browser.close() }
