// Start the isolated preview with node scripts/preview-mobile-controls.mjs glass.
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const out = process.env.GLASS_AUDIT_DIR || join(import.meta.dirname, '../artifacts/glass-controls/vue')
mkdirSync(out, { recursive: true })

export async function reviewVueKit(page, name) {
  const kit = page.locator('.mobile-vue-example')
  const wait = ms => page.waitForTimeout(ms)
  const text = label => page.getByText(label, { exact: true }).filter({ visible: true }).last()
  const shot = async (step, settle = 600) => {
    await wait(settle)
    await page.screenshot({ path: join(out, name + '-' + step + '.png') })
    const width = await page.evaluate(() => document.documentElement.scrollWidth)
    assert.ok(width <= page.viewportSize().width + 1, step + ' overflow ' + width)
    console.log(name, step)
  }
  const center = async target => {
    await target.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await wait(340)
  }
  const tap = async target => {
    await center(target)
    await target.tap({ timeout: Number(process.env.GLASS_TIMEOUT) || 6500 })
    await wait(480)
  }
  const category = async label => {
    await tap(kit.locator('.glass-tab-bar button').filter({ hasText: label }))
    await kit.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
  }
  const pause = async label => { await tap(text(label)); await shot(label) }
  const grip = page.locator('.glass-sheet-handle')
  const drag = async (locator, dx, dy) => {
    const box = await locator.boundingBox()
    const x = box.x + (dx > 0 ? 20 : box.width / 2)
    const y = box.y + box.height / 2
    const session = await page.context().newCDPSession(page)
    try {
      for (let i = 0; i <= 12; i++) {
        await session.send('Input.dispatchTouchEvent', {
          type: i ? 'touchMove' : 'touchStart',
          touchPoints: [{ x: x + dx * i / 12, y: y + dy * i / 12, id: 1 }],
        })
        await wait(24)
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await wait(1050)
    } finally { await session.detach() }
  }
  await tap(text('移动场景'))
  await tap(page.locator('.glass-examples').getByText('Vue', { exact: true }))
  await kit.waitFor({ timeout: 90000 })
  await kit.evaluate(el => el.scrollIntoView({ block: 'start' }))
  await shot('preview', 1200)
  await tap(kit.getByText('时间', { exact: true }))
  await kit.getByText('尚未选择时间').waitFor()
  await tap(kit.getByLabel('下一张', { exact: true }))
  await pause('卡片内容')
  assert.match(await kit.innerText(), /在设置中输入标题并选择城市，返回预览即可查看。/)
  await category('设置')
  await shot('fields', 2600)
  const field = kit.getByPlaceholder('输入卡片标题')
  assert.equal(await field.inputValue(), '')
  await field.fill('卡片标题')
  await tap(kit.getByLabel('清空卡片标题', { exact: true }))
  assert.equal(await field.inputValue(), '')
  await field.fill('预览标题')
  const search = kit.getByPlaceholder('搜索城市')
  await search.fill('武汉')
  await shot('search')
  await tap(text('武汉'))
  await page.keyboard.press('Escape')
  await tap(kit.getByRole('combobox').filter({ hasText: '武汉' }))
  await shot('select')
  await tap(text('南京'))
  const spin = kit.getByRole('spinbutton').first()
  await spin.press('ArrowUp')
  const slider = kit.getByRole('slider').first()
  await slider.press('ArrowRight')
  await tap(text('提醒开关'))
  await tap(text('每周重复'))
  await shot('controls')
  await category('操作')
  await shot('actions')
  await tap(kit.locator('button').filter({ hasText: '播放按钮动效' }).first())
  await shot('saved')
  await tap(text('减小'))
  const slide = kit.locator('[role=slider]')
  await center(slide)
  await drag(slide, (await slide.boundingBox()).width - 42, 0)
  await shot('slide', 0)
  await pause('切换城市')
  await tap(text('杭州'))
  await pause('更多')
  await tap(text('城市'))
  const row = kit.locator('.glass-swipe-card').first()
  await center(row)
  await drag(row, -128, 0)
  await shot('swipe')
  await tap(kit.locator('.glass-swipe-actions').first().getByText('移除'))
  const restore = kit.locator('.mobile-action--link').filter({hasText:'恢复列表'})
  await restore.waitFor()
  await center(restore)
  assert.ok(await restore.evaluate(node=>{
    const style = getComputedStyle(node)
    const box = node.getBoundingClientRect()
    return box.height >= 44 && box.width >= 44 && style.backgroundColor === 'rgba(0, 0, 0, 0)' &&
      style.backgroundImage === 'none' && style.boxShadow === 'none' && !node.querySelector('canvas')
  }))
  await shot('restore')
  await tap(restore)
  await restore.waitFor({state:'detached'})
  await category('反馈')
  await shot('feedback')
  await tap(text('打开底部抽屉'))
  await grip.waitFor()
  const ratios = []
  for (let i = 0; i < 3; i++) {
    await shot('snap-' + i, 1050)
    const frame = await page.locator('.glass-sheet-frame').boundingBox()
    const footer = await page.locator('.glass-sheet-footer').boundingBox()
    const height = page.viewportSize().height
    ratios.push(Math.round(frame.height / height * 10))
    assert.ok(footer.y + footer.height <= height + 2 && footer.y >= frame.y)
    await grip.tap()
  }
  assert.deepEqual(ratios.sort(), [3, 6, 9])
  await wait(900)
  const before = (await grip.boundingBox()).y
  await drag(grip, 0, -page.viewportSize().height * .26)
  assert.ok((await grip.boundingBox()).y < before - 40)
  await tap(text('提前 5 分钟'))
  await page.locator('.glass-sheet-body').evaluate(el => { el.scrollTop = el.scrollHeight })
  await shot('sheet-bottom')
  await text('完成').tap()
  await grip.waitFor({ state: 'hidden' })
  await pause('打开对话框')
  await text('取消').tap()
  await wait(600)
  await pause('稍后提醒')
  await text('一小时后').tap()
  await wait(500)
  await pause('显示通知')
  await center(text('转场返回预览'))
  await page.evaluate(() => {
    window.sweepSeen = false
    const observer = new MutationObserver(() => {
      if (document.documentElement.hasAttribute('data-sweep')) {
        window.sweepSeen = true
        observer.disconnect()
      }
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-sweep'] })
  })
  await text('转场返回预览').tap()
  await shot('sweep', 270)
  await kit.getByText('预览标题', { exact: true }).waitFor()
  await kit.getByText('杭州', { exact: true }).waitFor()
  await shot('returned', 1300)
  console.log(name, 'sweep observed', await page.evaluate(() => window.sweepSeen))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const browser = await chromium.launch(process.env.GLASS_CHROME ? { channel: 'chrome' } : {})
  try {
    for (const [width, colorScheme] of [[393, 'light'], [320, 'dark']]) {
      const page = await browser.newPage({ viewport: { width, height: width === 320 ? 640 : 852 }, colorScheme, isMobile: true, hasTouch: true })
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 12000)
      try {
        await page.goto(process.env.GLASS_PREVIEW || 'http://127.0.0.1:18774/', { waitUntil: 'domcontentloaded', timeout: 120000 })
        await page.locator('.glass-examples').first().waitFor({ timeout: 90000 })
        await reviewVueKit(page, colorScheme + '-' + width)
        assert.deepEqual(errors, [])
      } catch (error) {
        console.error(error, errors)
        await page.screenshot({ path: join(out, colorScheme + '-error.png') }).catch(() => {})
        process.exitCode = 1
      } finally { await page.close() }
    }
  } finally { await browser.close() }
}
