// Run against scripts/preview-mobile-controls.mjs glass.
import { strict as assert } from 'node:assert'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { waitForReel } from './fixtures/wait-for-reel.mjs'

const dir = process.env.GLASS_AUDIT_DIR || 'artifacts/glass-controls/react-browser'
mkdirSync(dir, { recursive: true })
const ids = [...readFileSync('packages/mobile-core/src/web-glass-examples.ts', 'utf8')
  .matchAll(/id: '([^']+)'/g)].map(m => m[1])
const browser = await chromium.launch({
  ...(process.env.GLASS_CHROME ? { channel: 'chrome' } : {}),
  args: process.env.GLASS_FALLBACK ? ['--disable-webgl'] : [],
})
try {
  for (const [width, colorScheme] of [[393, 'light'], [320, 'dark']]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 640 : 852 }, colorScheme, hasTouch: true, isMobile: true,
    })
    const errors = []
    page.on('pageerror', e => { console.error(e.message); errors.push(e.message) })
    const shot = id => page.screenshot({ path: join(dir, colorScheme + '-' + id + '.png') })
    try {
      await page.goto(process.env.GLASS_PREVIEW || 'http://127.0.0.1:18774/', { waitUntil: 'domcontentloaded', timeout: 120000 })
      page.setDefaultTimeout(process.env.GLASS_FALLBACK ? 30000 : 150000)
      const scene = page.locator('.example-browser__scene')
      await scene.waitFor()
      const step = name => page.locator('.example-browser__controls').getByText(name, {exact:true}).tap()
      await step('上一个')
      await page.locator('.example-browser__scene.' + ids.at(-1)).waitFor()
      for (const id of ids) {
        await step('下一个')
        await page.locator('.example-browser__scene.' + id).waitFor()
        await scene.evaluate(node => node.scrollIntoView({block:'center'}))
        if (id === 'glass-date-reel-basic') await waitForReel(page, scene.locator('[role=spinbutton]'))
        else await page.waitForTimeout(780)
        const size = await scene.evaluate(el => [el.scrollWidth, el.clientWidth, document.documentElement.scrollWidth])
        if (id === 'glass-badge-dock') {
          const badge = await scene.locator('.kit-store').boundingBox()
          assert.ok(badge && badge.x >= 0 && badge.x + badge.width <= width, 'Dock badge outside viewport')
        }
        assert.ok(size[2] <= width+1, id + ' exceeds the viewport')
        await scene.screenshot({ path: join(dir, colorScheme + '-' + id + '.png') })
        console.log(colorScheme, id)
        if (id.startsWith('glass-tab-bar-')) {
          const bars = scene.locator('[role=tablist]')
          assert.equal(await bars.count(), id.endsWith('-lens') ? 2 : 1)
          for (const bar of await bars.all()) {
            const tabs = bar.locator('[role=tab]')
            await tabs.nth(1).tap()
            await tabs.nth(1).press('ArrowRight')
            assert.equal(await tabs.nth(2).getAttribute('aria-selected'), 'true')
          }
        }
        if (id === 'glass-select-search') {
          await scene.locator('#glass-cities').first().tap()
          const search = page.locator('.mobile-select__search input').last()
          await search.fill('Japan')
          const choices = page.locator('.mobile-select__option:visible')
          await choices.nth(2).waitFor()
          await page.getByText('Ankara',{exact:true}).waitFor({state:'hidden'})
          assert.deepEqual(await choices.allInnerTexts(), ['Kyoto','Osaka','Tokyo'])
          await search.fill('zzzz')
          await page.getByText('No city found',{exact:true}).waitFor()
          await search.fill('Berlin')
          await choices.first().tap()
          await scene.getByText('Berlin',{exact:true}).waitFor()
        }
        if (id === 'glass-select-basic') {
          const trigger = scene.locator('#glass-city').first()
          await trigger.tap()
          await page.getByText('Express',{exact:true}).last().tap()
          await page.waitForTimeout(700)
          await trigger.tap()
          await page.getByText('Standard',{exact:true}).last().waitFor()
          await page.waitForTimeout(560)
          await shot('selected')
          await page.getByText('Standard',{exact:true}).last().tap()
          await page.waitForTimeout(660)
          await scene.getByLabel('Clear delivery').first().tap()
          await scene.getByText('Choose a speed',{exact:true}).waitFor()
        }
        if (id === 'glass-input-basic') {
          await scene.locator('input').first().fill('demo@example.test')
          await page.waitForTimeout(280)
          await scene.getByText('Subscribe',{exact:true}).tap()
          await scene.getByText('Subscribed',{exact:true}).waitFor()
        }
      }
      assert.deepEqual(errors, [])
      console.log('PASS', colorScheme, ids.length)
    } catch (e) {
      console.error(e)
      await shot('error').catch(() => {})
      process.exitCode = 1
    } finally { await page.close() }
  }
} finally { await browser.close() }
