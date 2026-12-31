// Run against the paired offline gallery via artifacts/glass-405/serve.mjs.
// Inspect the visible clipping edge, separately from the live option list.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const base = process.env.GLASS_AUDIT_DIR || join(import.meta.dirname, '../artifacts/glass-controls')
mkdirSync(base, { recursive: true })
const output = mkdtempSync(join(base, 'search-exit-'))
console.log('Evidence', output)
const timeout = Number(process.env.GLASS_TIMEOUT) || 90000
const origin = 'http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780)
const report = { fixture: process.env.GLASS_H5_RECEIPT, rows: [] }

function sample(input, local) {
  const host = input.closest(local ? '.mobile-search' : '[data-glass-host]')
  const clip = local ? host.parentElement : [...host.children].find(el => el.contains(input))
  const body = local ? clip : clip.lastElementChild
  const icon = local ? host.querySelector('.mobile-search__match')
    : clip.firstElementChild.querySelector(':scope > span:last-child svg')
  const picture = local ? body.querySelector('[data-glass-search-exit]')
    : body.querySelector('[aria-hidden=true] [data-highlighted]')?.parentElement
  // Reduced motion can use the CSS surface without a WebGL host.
  const reveal = local && clip.style.getPropertyValue('--search-reveal')
  const height = reveal ? parseFloat(reveal) : clip.getBoundingClientRect().height - 48
  return {
    value: input.value, focused: input === document.activeElement, icon: !!icon?.getBoundingClientRect().width,
    height, active: body.querySelectorAll('[role=option]').length,
    retained: picture?.textContent.trim() || '',
    chips: body.querySelectorAll(local ? '[data-glass-search-exit] .glass-search__drop' : '[data-glass-pick]').length,
    inert: !!picture && picture.getAttribute('aria-hidden') === 'true' &&
      !picture.querySelector('[id],[role=option],[tabindex="0"]') &&
      (!local || (picture.inert && getComputedStyle(picture).pointerEvents === 'none' &&
        Math.abs(picture.getBoundingClientRect().height - height) < 1)),
  }
}

async function exercise(page, row, side) {
  const local = side === 'right'
  const trace = row[local ? 'h5' : 'react'] = {}
  const frame = page.frameLocator('#' + side)
  const input = frame.locator('input').first()
  const option = frame.locator('[role=option]').first()
  const read = async name => trace[name] = await input.evaluate(sample, local)
  const bounds = await page.locator('#' + side).boundingBox()
  const shot = async label => {
    const name = [row.colorScheme, row.reducedMotion, side, label].join('-') + '.png'
    await page.screenshot({ path:join(output, name), clip:{ x:bounds.x, y:bounds.y + 150, width:393, height:390 } })
    row.shots.push(name)
  }
  const reduced = row.reducedMotion === 'reduce'
  await input.tap()
  if (!reduced) await frame.locator('[data-glass-drop]:not([aria-hidden=true])').last().waitFor()
  // Use the page's own clock. A slow screenshot must not consume the
  // droplet delay or the interval between a close and a new query.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + Math.max(timeout, 60000)))
  try {
    await input.fill('ca')
    await option.waitFor({state:'attached'})
    await page.clock.runFor(80)
    const early = await read('beforeMelt')
    if (!reduced) assert.equal(early.icon, false, 'Match icon overlaps returning droplets')
    await page.clock.runFor(48)
    assert.ok((await read('afterMelt')).icon, 'Match icon missing after the 91ms melt')
    await page.clock.runFor(reduced ? 64 : 1100)
    const open = await read('open')
    assert.ok(open.height >= 44 && open.active > 0)
    await input.press('Escape')
    await page.clock.runFor(160)
    const closing = await read('escape')
    assert.ok(closing.focused && !closing.value && !closing.active)
    if (reduced) {
      assert.ok(!closing.retained && closing.height < 1)
    } else {
      assert.ok(closing.retained.includes('Calendar') && closing.inert)
      assert.ok(closing.height > 0 && closing.height < open.height)
    }
    await shot('escape')
    await input.fill('ma')
    await option.waitFor({state:'attached'})
    await page.clock.runFor(1100)
    const reopened = await read('reopened')
    assert.ok(!reopened.retained && reopened.active === 3 && reopened.focused)
    assert.match(await option.innerText(), /Maps/)
    await input.fill('')
    await page.clock.runFor(160)
    const clear = await read('clear')
    assert.equal(clear.active, 0)
    if (reduced) {
      assert.ok(!clear.retained && clear.height < 1)
    } else {
      assert.ok(clear.retained.includes('Maps') && clear.chips > 1 && clear.inert)
      assert.ok(clear.height > 0 && clear.height < reopened.height)
    }
    await shot('clear')
  } finally {
    await page.clock.resume()
  }
  await frame.locator(local ? '[data-glass-search-exit]' :
    '[data-glass-host] [aria-hidden=true] [data-highlighted]').first().waitFor({state:'detached'})
  const closed = await read('closed')
  assert.ok(!closed.retained && !closed.active && closed.height < 1)
}

const browser = await chromium.launch({channel:process.env.GLASS_CHROME ? 'chrome' : undefined, timeout})
try {
  for (const colorScheme of ['light','dark']) for (const reducedMotion of ['no-preference','reduce']) {
    const row = { width:393, colorScheme, reducedMotion, errors:[], shots:[] }
    report.rows.push(row)
    const page = await browser.newPage({viewport:{width:1040,height:1000}, hasTouch:true, colorScheme, reducedMotion})
    page.setDefaultTimeout(timeout)
    page.on('pageerror', error => row.errors.push(error.message))
    try {
      await page.clock.install()
      await page.goto(origin + '/?demo=glass-search-basic#search', {waitUntil:'domcontentloaded'})
      await page.frameLocator('#right').locator(reducedMotion === 'reduce'
        ? '.mobile-search' : '.mobile-search[data-glass-paint]').waitFor()
      for (const side of ['left','right']) await exercise(page, row, side)
      for (const state of ['escape','clear']) {
        const a = row.react[state], b = row.h5[state]
        assert.equal(b.chips, a.chips, 'Different outgoing filters')
        const initial = state === 'escape' ? 'open' : 'reopened'
        assert.ok(Math.abs(a.height / row.react[initial].height - b.height / row.h5[initial].height) < .1,
          'Different visible fractions of the closing list')
      }
    } catch (error) {
      row.errors.push(error.stack)
    } finally {
      await page.close()
      row.ok = !row.errors.length
      console.log(row.ok ? 'PASS' : 'FAIL', colorScheme, reducedMotion, row.errors.join('\n'))
      writeFileSync(join(output,'summary.json'), JSON.stringify(report,null,2))
    }
  }
} finally { await browser.close() }
if (!report.rows.every(row => row.ok)) process.exitCode = 1
