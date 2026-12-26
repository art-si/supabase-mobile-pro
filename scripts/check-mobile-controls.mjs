import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { chromium } from 'playwright'

if (!process.argv[2]) throw Error('Pass the H5 output directory printed by pnpm preview:controls h5')
const root = resolve(process.argv[2])
const output = resolve(process.argv[3] || join(root, '..', 'evidence'))
assert.ok(existsSync(join(root, 'index.html')))
mkdirSync(output, { recursive: true })
const results = []
const errors = []
const reference = process.argv[4] ? JSON.parse(readFileSync(process.argv[4], 'utf8')) : undefined
if (reference) assert.deepEqual(reference.errors, [], 'H5 reference must pass before comparison')
function compareWithH5(actual) {
  const expected = reference.results.find(entry => entry.width === actual.width &&
    entry.height === actual.height && entry.scheme === actual.scheme)
  assert.ok(expected, 'missing H5 reference for ' + actual.width)
  for (const name of ['search', 'action', 'rail', 'login', 'submit']) {
    for (const key of ['x', 'y', 'width', 'height']) {
      const delta = Math.abs(actual[name][key] - expected[name][key])
      assert.ok(delta <= 1, name + '.' + key + ' differs from H5 by ' + delta + ' CSS pixels')
    }
  }
  for (const key of ['titleSize', 'actionStyle', 'submitStyle'])
    assert.deepEqual(actual[key], expected[key], key + ' differs from H5')
}
let browser
try {
  for (const [width, height, scheme] of [[375, 812, 'light'], [320, 568, 'light'], [440, 956, 'dark'], [812, 375, 'light']]) {
    // Isolate WebGL contexts across viewports, including a renderer timeout.
    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
    const page = await browser.newPage({
      viewport: { width, height }, isMobile: true, hasTouch: true, colorScheme: scheme, reducedMotion: 'reduce'
    })
    page.setDefaultTimeout(15000)
    page.on('pageerror', error => errors.push(error.message))
    const capture = name => page.screenshot({ path: join(output, width + '-' + name + '.png'), animations: 'disabled' })
    const item = selector => page.locator(selector).first()
    async function checkSearchCorners() {
      const paint = await item('.mobile-search').evaluate(surface => {
        const css = getComputedStyle(surface)
        const field = getComputedStyle(surface.querySelector('.mobile-search__field'))
        return {
          radius: [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomRightRadius, css.borderBottomLeftRadius],
          clipped: [css.overflowX, css.overflowY].every(value => ['hidden', 'clip'].includes(value)),
          input: field.backgroundColor
        }
      })
      assert.ok(paint.radius.every(value => value === paint.radius[0] && parseFloat(value) > 0), 'search corner radii')
      assert.ok(paint.clipped, 'input must not cover the rounded search surface')
      assert.equal(paint.input, 'rgba(0, 0, 0, 0)', 'search input must show the underlying surface')
    }
    const style = selector => item(selector).evaluate(el => {
      const face = getComputedStyle(el)
      const label = getComputedStyle(el.querySelector('uni-text, .login-form__workbench-submit-label, .mobile-action__label') || el)
      return { fill: face.backgroundColor, radius: face.borderTopLeftRadius, color: label.color, fontSize: label.fontSize }
    })
    const tap = selector => item(selector).tap()
    const visible = selector => item(selector).waitFor({ state: 'visible' })
    const geometry = async selector => {
      await visible(selector)
      const box = await item(selector).boundingBox()
      assert.ok(box.x >= -1 && box.x + box.width <= width + 1, selector + ' extends beyond screen')
      return box
    }
    // Never reach a real login service or a live app during a fixture run.
    await page.route('**/*', async route => {
      const url = new URL(route.request().url())
      const file = join(root, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname))
      if (url.origin !== 'http://localhost' || !file.startsWith(root + sep) || !existsSync(file)) return route.abort()
      await route.fulfill({ path: file })
    })
    try {
      await page.goto('http://localhost/')
      await item('.bottom-nav__item').waitFor({ state: 'visible', timeout: 45000 })
      await page.evaluate(() => document.fonts.ready)
      const search = await geometry('.mobile-search')
      await checkSearchCorners()
      const action = await geometry('.mobile-action--auth')
      const actionStyle = await style('.mobile-action--auth')
      const rail = await geometry('.bottom-nav__bar')
      assert.ok(rail.y + rail.height <= height && rail.y >= height - 110, 'navigation position')
      assert.ok(Math.abs(rail.x * 2 + rail.width - width) < 2, 'navigation centering')
      assert.ok(search.height >= 44 && action.height >= 44, 'control height')
      for (const selector of ['.bottom-nav__item', '.mobile-segmented__option', '.mobile-appearance-mode__item']) {
        const sizes = await page.locator(selector).evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().height))
        assert.equal(sizes.length, 3)
        assert.ok(sizes.every(h => h >= 43.9), selector + ' tap target ' + sizes)
      }
      await capture('controls')
      const nav = page.locator('.bottom-nav__item')
      if (width === 375) {
        await tap('.mobile-field input')
        await item('.mobile-field input').fill('王小明')
        assert.equal(await item('.mobile-field input').inputValue(), '王小明')
        const segment = page.locator('.mobile-segmented__option')
        for (const i of [1, 2]) {
          await segment.nth(i).tap()
          await visible(i === 1 ? '.mobile-action--busy, [aria-busy="true"]' : '.mobile-action--disabled, [aria-disabled="true"]')
          await capture(i === 1 ? 'loading' : 'disabled')
        }
        await segment.first().tap()
        await tap('.mobile-action--auth')
        await visible('.mobile-sheet__title')
        await capture('sheet')
        await tap('[aria-label="关闭详情"]')
        await item('.mobile-sheet__title').waitFor({ state: 'hidden' })
        await page.locator('.mobile-action--auth').nth(1).tap()
        await visible('.mobile-confirm__title')
        await capture('confirm')
        await tap('.mobile-confirm__submit')
        await page.getByText('已确认', { exact: true }).waitFor()
        await page.locator('.mobile-appearance-mode__item').last().tap()
        await capture('appearance')
      }
      await nav.last().tap()
      await visible('.mobile-row__label')
      await geometry('.mobile-row__label')
      const overflow = await page.locator('.preview-text').evaluateAll(nodes => nodes.some(n => n.scrollWidth > n.clientWidth + 1))
      assert.equal(overflow, false, 'record text overflow')
      await capture('records')
      const query = item('.mobile-search input')
      await query.fill('没有这样一条记录')
      await page.getByText('没有匹配的记录', { exact: true }).waitFor()
      await checkSearchCorners()
      await query.fill('')
      await visible('.mobile-row__label')
      await checkSearchCorners()
      await nav.nth(1).tap()
      await visible('.login-form')
      const login = await geometry('.login-form')
      const submit = await geometry('.login-form__button .mobile-action')
      const submitStyle = await style('.login-form__button .mobile-action')
      const heading = await geometry('.login-page__title')
      const titleSize = await item('.login-page__title').evaluate(el => parseFloat(getComputedStyle(el).fontSize))
      assert.ok(titleSize <= 36 && heading.height <= titleSize * 1.5, 'unexpected login title size ' + titleSize)
      await capture('login')
      const inputs = page.locator('.login-form input')
      await inputs.first().fill('test-only')
      await inputs.last().fill('preview-only')
      await tap('.login-form__button .mobile-action')
      await page.getByText('当前为离线预览，请检查输入后重试', { exact: true }).first().waitFor()
      const retry = item('.login-form__button .mobile-action')
      await retry.scrollIntoViewIfNeeded()
      // Playwright performs its hit test without submitting a second time.
      await retry.tap({ trial: true })
      const rect = await retry.boundingBox()
      assert.ok(rect.y >= 0 && rect.y + rect.height <= height + 1, 'retry action is obscured')
      await capture('error')
      await tap('.top-bar__icon--leading')
      await visible('.mobile-segmented__option')
      const result = { width, height, scheme, search, action, rail, login, titleSize, submit, actionStyle, submitStyle }
      results.push(result)
      if (reference) compareWithH5(result)
      console.log(width, height, 'passed')
    } catch (error) {
      await capture('failure').catch(() => {})
      errors.push(width + ' ' + error.message)
      console.error(width, error.message.slice(0, 440))
    } finally {
      await browser.close()
      browser = undefined
    }
  }
} finally {
  await browser?.close()
  writeFileSync(join(output, 'geometry.json'), JSON.stringify({ results, errors }, null, 2) + '\n')
}
if (errors.length) process.exitCode = 1
