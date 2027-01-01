// Start the React/Pro comparison page used by audit-glass-reel-motion.mjs first.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { waitForReel } from './fixtures/wait-for-reel.mjs'

const colorScheme = process.argv[2] ?? 'light'
assert.ok(['light', 'dark'].includes(colorScheme))
const out = join(process.env.GLASS_AUDIT_DIR || join(import.meta.dirname, '../artifacts/glass-controls/reel-edit'), colorScheme)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch(process.env.GLASS_CHROME ? { channel: 'chrome' } : {})
const page = await browser.newPage({
  viewport: { width: 1040, height: 1000 }, hasTouch: true, colorScheme,
  locale: 'zh-CN', timezoneId: 'Asia/Shanghai'
})
const errors = []
page.on('pageerror', e => errors.push(e.message))
const rows = []
try {
  await page.clock.install({ time: new Date('2028-02-28T14:20:00+08:00') })
  await page.goto('http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780) + '/#date-reel', { waitUntil: 'domcontentloaded' })
  const cols = ['#left', '#right'].map(id => page.frameLocator(id).locator('[role=spinbutton]'))
  await Promise.all(cols.map(f => f.last().waitFor({ timeout: 45000 })))
  await Promise.all(cols.map(f => f.first().evaluate(n => new Promise(resolve => {
    const test = () => n.closest('[data-reel-intro]') ? requestAnimationFrame(test) : resolve()
    test()
  }))))
  await page.waitForTimeout(720)
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 450))
  await page.clock.runFor(5500)
  await page.waitForTimeout(450)
  const bounds = await page.locator('#left').boundingBox()
  const clip = { x: bounds.x, y: bounds.y, width: 844, height: 560 }
  const shot = async phase => {
    await page.screenshot({ path: join(out, phase + '.png'), clip })
    const [official, pro] = await Promise.all(cols.map(f => waitForReel(page, f)))
    assert.deepEqual(pro, official, phase)
    console.log(phase, pro.join('/'))
  }
  const sample = f => f.evaluateAll(nodes => ({
    focus: nodes.indexOf(document.activeElement),
    values: nodes.map(n => n.getAttribute('aria-valuenow')),
    announcement: document.querySelector('[aria-live=polite]').textContent
  }))
  await shot('rest')
  const sequences = [
    [1, ['ArrowRight','ArrowLeft','PageUp','PageDown','Home','End']],
    [4, ['5','9','Tab']],
    [2, [...'15805']],
    [0, [...'20320229']],
    [1, ['Backspace','Delete','ArrowUp']],
    [4, ['End','ArrowUp','PageDown','PageUp','Home','ArrowDown']],
    [1, [...'3101035']],
    [3, [...'2358','ArrowLeft']],
    [0, Array(5).fill('ArrowRight')],
    [0, ['ArrowDown','PageUp','Tab','Tab']]
  ]
  for (const [index, keys] of sequences) {
    const results = []
    for (const f of cols) {
      await page.clock.runFor(1250)
      await f.nth(index).focus()
      const steps = []
      for (const key of keys) {
        await page.keyboard.press(key)
        await page.clock.runFor(112)
        steps.push(await sample(f))
      }
      // Only one iframe can own the keyboard. Capture each side while it
      // still has focus, including the ring outside the segment.
      await page.clock.runFor(2150)
      await waitForReel(page, f)
      const side = results.length ? 'right' : 'left'
      const edge = await page.locator('#' + side).boundingBox()
      const step = rows.length + keys.length
      await page.screenshot({
        path: join(out, side + '-' + step + '.png'),
        clip: { x: edge.x + 80, y: edge.y + 105, width: 234, height: 258 }
      })
      results.push(steps)
    }
    for (const [j, key] of keys.entries()) {
      const [official, pro] = results.map(a => a[j])
      rows.push({ index, key, official, pro })
      assert.deepEqual(pro, official, 'Step ' + rows.length + ' ' + key)
    }
    await shot('after' + rows.length)
  }
  assert.deepEqual(errors, [])
  console.log('PASS', colorScheme, rows.length, 'keyboard events')
} finally {
  writeFileSync(join(out, 'keys.json'), JSON.stringify(rows, null, 2))
  await browser.close()
}
