import { review } from './render-review.mjs'
// MOBILE_RENDER_H5 points to the offline consumer build from prepare:render.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'
import { openReference, tabs } from './render-reference.mjs'
import { auditAppearance } from './audit-appearance.mjs'

const apps = [
  { name: review.name, root: process.env.MOBILE_RENDER_H5, labels: tabs },
  { name: 'appearance', root: process.env.MOBILE_RENDER_H5 }
].filter(app => !process.argv[2] || process.argv[2] === app.name)
assert.ok(apps.length, 'Expected ' + review.name + ' or appearance')
for (const app of apps) assert.ok(app.root && existsSync(join(app.root, 'index.html')), 'Missing H5 build for ' + app.name)
const parent = resolve('artifacts/tab-transition')
mkdirSync(parent, { recursive: true })
const output = mkdtempSync(join(parent, 'run-'))
console.log(output)

async function audit(page, { labels, name }, result) {
  const last = labels.length - 1
  const buttons = page.locator('.bottom-nav__item:visible')
  async function settled(index) {
    await page.waitForFunction(label => {
      const active = Array.from(document.querySelectorAll('.bottom-nav__item--active')).filter(el => el.getClientRects().length)
      return active.length === 1 && active[0].getAttribute('aria-label') === label &&
        !document.documentElement.hasAttribute('data-mobile-tab-turn')
    }, labels[index])
    assert.deepEqual(await buttons.evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label'))), labels)
  }
  await settled(0)
  const points = await buttons.evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect()
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, width: box.width, height: box.height }
  }))
  assert.ok(points.every(p => p.width >= 44 && p.height >= 44))
  const tap = i => page.touchscreen.tap(points[i].x, points[i].y)

  // One JS task deliberately puts both activations before the browser's old
  // frame capture. Exercise the real buttons, handlers and router in the build.
  const burst = indices => buttons.evaluateAll((nodes, indices) => indices.map(index => {
    nodes[index].click()
    return document.documentElement.dataset.mobileTabTurn || 'idle'
  }), indices)
  result.sameFrameReturn = await burst([1, 0])
  assert.deepEqual(result.sameFrameReturn, ['next', 'idle'])
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await settled(0)
  result.sameFrameSkip = await burst([1, last])
  assert.deepEqual(result.sameFrameSkip, ['next', 'next'])
  await settled(last)
  await page.exposeFunction('tapLiveDock', () => tap(last))
  await page.evaluate(() => {
    const log = window.tabAudit = { touches: [], animations: [] }
    // Trigger at arrival instead of waiting for a selector poll. On a busy
    // builder one polling interval can span the whole transition.
    const root = document.documentElement
    const arrival = new MutationObserver(() => {
      if (root.dataset.mobileTabTurn !== 'previous' || !root.hasAttribute('data-mobile-tab-arrived')) return
      arrival.disconnect()
      log.arrived = performance.now()
      void window.tapLiveDock()
    })
    arrival.observe(root, { attributes: true, attributeFilter: ['data-mobile-tab-arrived'] })
    document.addEventListener('touchstart', event => {
      const node = event.target.closest('.bottom-nav__item')
      if (node) log.touches.push({
        label: node.getAttribute('aria-label'),
        during: document.documentElement.hasAttribute('data-mobile-tab-arrived'),
        time: performance.now(),
        frames: document.getAnimations().filter(a => a.animationName?.startsWith('mobile-tab-'))
          .map(a => ({ name: a.animationName, elapsed: a.currentTime, state: a.playState }))
      })
    }, { capture: true, passive: true })
    document.addEventListener('animationstart', event => {
      if (event.animationName.includes('mobile-tab-')) log.animations.push(event.animationName)
    })
  })
  // The second physical browser touch must land on a live dock during the
  // first 300ms slide, not on a snapshot or after the slide is complete.
  await tap(0)
  await page.waitForFunction(() => window.tabAudit.touches.length >= 2)
  await settled(last)
  result.reversal = await page.evaluate(() => window.tabAudit)
  assert.deepEqual(result.reversal.touches.map(t => t.label), [labels[0], labels[last]])
  assert.ok(result.reversal.touches[1].during, 'Reverse tap missed the live transition')
  result.reverseDelayMs = result.reversal.touches[1].time - result.reversal.arrived
  assert.ok(result.reversal.animations.some(animation => animation.includes('mobile-tab-in')))
  assert.ok(result.reversal.animations.some(animation => animation.includes('mobile-tab-out')))
  await page.screenshot({ path: join(output, name + '-reversed.png') })
  if (name === review.name) {
    await tap(2)
    await settled(2)
    const route = new URL(page.url()).hash.slice(1)
    assert.ok(route === review.routes[2].path || route.startsWith(review.routes[2].path + '&'))
    await tap(0)
    await settled(0)
    assert.equal(new URL(page.url()).hash.split('?')[0], '#' + review.routes[0].path)
    result.reportRoundTrip = true
  }
  const before = await page.evaluate(() => window.tabAudit.animations.length)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await tap(1)
  await settled(1)
  const count = await page.evaluate(() => window.tabAudit.animations.length)
  assert.equal(count, before, 'Slide ran despite reduced motion')
  result.reducedMotion = labels[1]
  assert.ok(result.reverseDelayMs >= 0 && result.reverseDelayMs < 300, 'Reverse tap missed the 300ms entry')
}

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
const results = []
try {
  for (const app of apps) {
    const result = { app: app.name, errors: [] }
    results.push(result)
    const page = await browser.newPage({
      viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, hasTouch: true,
      isMobile: true, reducedMotion: 'no-preference', serviceWorkers: 'block'
    })
    page.setDefaultTimeout(25000)
    try {
      await openReference(page, resolve(app.root), app.name, result.errors)
      if (app.name === 'appearance') await auditAppearance(page, output, result)
      else await audit(page, app, result)
    } catch (error) {
      result.errors.push(error.message)
      await page.screenshot({ path: join(output, app.name + '-failed.png') }).catch(() => {})
    } finally { await page.close() }
    console.log(JSON.stringify(result))
    if (result.errors.length) process.exitCode = 1
  }
} finally {
  writeFileSync(join(output, 'report.json'), JSON.stringify(results, null, 2))
  await browser.close()
}
