import { review } from './render-review.mjs'
// Compare the cached official React demo with the actual offline consumer app.
// Prepare the cache with preview-glass-reference.mjs and set MOBILE_RENDER_H5.
// No network, app patches, synthetic animation clocks or demo CSS overrides.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'
import { openReference } from './render-reference.mjs'

const h5 = resolve(process.env.MOBILE_RENDER_H5 || '')
assert.ok(process.env.MOBILE_RENDER_H5 && existsSync(join(h5, 'index.html')), 'Provide the offline consumer H5 path')
const checkout = resolve(process.argv[2] || join(import.meta.dirname, '../../liquid-glass'))
const cache = resolve(import.meta.dirname, '../artifacts/glass-controls/upstream')
const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim()
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const motion = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
const source = 'glass-tab-bar-motion.ts'
assert.equal(git('status', '--porcelain', '--', 'src'), '')
assert.equal(motion(join(checkout, 'src/components/liquid-glass', source)) ===
  motion(resolve(import.meta.dirname, '../packages/mobile-core/src/vendor/liquid-glass', source)), true,
  'Shared motion model diverges from React')
const files = {
  '/examples.html': join(import.meta.dirname, 'fixtures/glass-stage.html'),
  '/kit.css': join(cache, 'reference-kit.css'),
  '/examples.js': join(cache, 'reference-kit.js')
}
const report = {
  checkout: git('rev-parse', 'HEAD'), sameMotionSource: true,
  // The existing preview bundle has no embedded revision. Identify the
  // executable separately from the checkout used for the source comparison.
  preview: Object.fromEntries(Object.entries(files).map(([key, file]) => [key, hash(file)])),
  h5, runs: [], errors: []
}
assert.equal(report.checkout, '2107a389cc0afecacc98e94c3ebb935123eea4d9')
const dir = resolve(import.meta.dirname, '../artifacts/reference-dock')
mkdirSync(dir, { recursive: true })
const out = mkdtempSync(join(dir, 'run-'))
console.log(out)

async function openDemo(page) {
  page.on('pageerror', e => report.errors.push('React: ' + e.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    const file = files[url.pathname]
    if (url.origin !== 'http://localhost' || typeof file !== 'string') return route.abort()
    return route.fulfill({ path: file })
  })
  await page.goto('http://localhost/examples.html#glass-tab-bar-basic', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.getByRole('tablist').waitFor({ timeout: 120000 })
}

function sampleDock({ react, pixels }) {
  const rail = document.querySelector(react ? '[role="tablist"]' : '.bottom-nav__bar--tab-travel')
  if (!rail) return null
  const pill = rail.querySelector(react ? '[data-glass-highlight]' : '.bottom-nav__indicator')
  const lens = Array.from(rail.querySelectorAll(':scope > canvas')).at(-1)
  // The business dock removes its canvas for reduced motion. A motion
  // sample always requires a real canvas and painted pixels.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!pill || (!lens && (pixels || !reduced))) return null
  const box = rail.getBoundingClientRect()
  const frame = pill.getBoundingClientRect()
  const slots = [...rail.querySelectorAll(react ? '[role="tab"]' : '.bottom-nav__item')]
  const active = slots.findIndex(el => el.matches(react ? '[aria-selected="true"]' : '.bottom-nav__item--active'))
  const centers = slots.map(el => { const r = el.getBoundingClientRect(); return r.x + r.width / 2 })
  const sx = box.width / rail.offsetWidth, sy = box.height / rail.offsetHeight
  let painted = 0
  if (pixels) {
    const rgba = lens.getContext('2d').getImageData(0, 0, lens.width, lens.height).data
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 16) painted++
  }
  return {
    active, centers, reduced, canvas: !!lens, moving: rail.hasAttribute('data-glass-moving'),
    labelColors: slots.map(el => getComputedStyle(el.querySelector('.bottom-nav__label') || el).color),
    entering: document.documentElement.hasAttribute('data-mobile-tab-turn'),
    x: box.x, y: box.y, width: box.width, height: box.height, sx, sy,
    lens: { center: frame.x + frame.width / 2, w: frame.width / sx, h: frame.height / sy,
      opacity: lens ? Number(getComputedStyle(lens).opacity) : 0, painted }
  }
}

async function exercise(page, run) {
  const react = run.app === 'React'
  if (react) await openDemo(page)
  else await openReference(page, h5, review.name, report.errors)
  page.setDefaultTimeout(120000)
  const host = page.locator(react ? '[role="tablist"]' : '.bottom-nav__bar--tab-travel[data-glass-host="dock"]')
  await host.locator('canvas').last().waitFor({ state: 'attached' })
  if (react) assert.equal(await host.getAttribute('aria-label'), 'Music library')
  await page.evaluate(() => document.fonts.ready)
  const cdp = await page.context().newCDPSession(page)
  const sample = (pixels = false) => page.evaluate(sampleDock, { react, pixels })
  const initial = run.rest = await sample()
  assert.equal(initial.active, 0)
  assert.equal(initial.centers.length, 4)
  const [first, second, , last] = initial.centers
  const y = initial.y + initial.height / 2
  const edge = Math.min(392, initial.x + initial.width + 8)
  assert.ok(edge > initial.x + initial.width)
  const send = (type, x) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: x == null ? [] : [{ x, y, id: 1 }]
  })
  const move = async x => {
    await send('touchMove', x)
    await page.waitForTimeout(55)
  }
  const still = async (name, expected) => {
    const start = Date.now()
    while (true) {
      const frame = await sample()
      if (frame && frame.active === expected && !frame.entering && !frame.moving &&
          Math.abs(frame.lens.center - frame.centers[expected]) < 1.5 && Math.abs(frame.sx - 1) < .002) {
        run[name] = frame
        break
      }
      if (Date.now() - start > 12000) throw Error(name + ' failed to settle: ' + JSON.stringify(frame))
      await page.waitForTimeout(90)
    }
  }
  const capture = async name => {
    await host.evaluate(rail => {
      if (rail.hasAttribute('data-glass-moving')) return
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { observer.disconnect(); reject(Error('No live lens')) }, 45000)
        const observer = new MutationObserver(() => {
          if (!rail.hasAttribute('data-glass-moving')) return
          observer.disconnect()
          clearTimeout(timer)
          resolve()
        })
        observer.observe(rail, { attributeFilter: ['data-glass-moving'] })
      })
    })
    await page.waitForTimeout(1100)
    const frame = run[name] = await sample(true)
    assert.ok(frame.moving && frame.lens.opacity > .95 && frame.lens.painted > 300, JSON.stringify(frame))
    await page.screenshot({ path: join(out, run.app + '-' + name + '.png'),
      clip: { x: 0, y: Math.floor(y - 62), width: 393, height: 118 } })
    return frame
  }
  try {
    await send('touchStart', first)
    const pressed = await capture('pressed')
    run.lift = [pressed.lens.w - initial.lens.w, pressed.lens.h - initial.lens.h]
    await send('touchCancel')
    await still('firstCancel', 0)
    await page.waitForTimeout(500)
    await send('touchStart', second)
    await page.waitForTimeout(80)
    await send('touchEnd')
    await still('tap', 1)
    await send('touchStart', second)
    await move((second + last) / 2)
    await move(last)
    await move(edge)
    const stretched = await capture('edge')
    assert.ok(stretched.lens.center > last && stretched.width > initial.width)
    await send('touchEnd')
    await still('drag', 3)
    await send('touchStart', last)
    await move(second)
    await move(first)
    await capture('left')
    await move(second)
    await send('touchEnd')
    await still('reverse', 1)
    await send('touchStart', second)
    await move(last)
    await capture('beforeCancel')
    await send('touchCancel')
    await still('cancel', 1)
    await page.waitForTimeout(500)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.touchscreen.tap(first, y)
    await still('reduced', 0)
    assert.ok(run.reduced.reduced && run.reduced.lens.opacity === 0)
    assert.ok(run.lift.every(px => Math.abs(px - 16) < 1.25), 'Unexpected lift ' + run.lift)
  } finally {
    await cdp.detach()
  }
}

const channel = process.env.PLAYWRIGHT_CHANNEL || 'chrome'
const args = ['--disable-partial-raster']
const browser = await chromium.launch({ channel, args })
report.browser = { channel, args, version: browser.version() }
try {
  for (const app of ['React', review.name]) {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true,
      deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'no-preference', serviceWorkers: 'block' })
    const run = { app }
    report.runs.push(run)
    try {
      await exercise(page, run)
      console.log('PASS', app, run.lift)
    } catch (error) {
      report.errors.push(app + ' ' + error.message)
      console.error(app, error.message)
      run.diagnostic = await page.evaluate(() => ({
        canvases: document.querySelectorAll('canvas').length, tablists: document.querySelectorAll('[role="tablist"]').length,
        docks: [...document.querySelectorAll('.bottom-nav__bar')].map(bar => [bar.className, bar.dataset.glassHost]),
      })).catch(() => null)
      await page.screenshot({ path: join(out, app + '-failed.png'), timeout: 60000 }).catch(() => {})
    } finally {
      await page.close()
      writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2))
    }
  }
} finally { await browser.close() }
assert.deepEqual(report.errors, [])
