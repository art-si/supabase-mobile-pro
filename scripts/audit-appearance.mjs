// Run with MOBILE_RENDER_H5 set to the local H5 output:
// node scripts/audit-tab-transition.mjs appearance
// The launcher supplies a fresh, network-blocked guest context for this pass.
import assert from 'node:assert/strict'
import { join } from 'node:path'

async function drag(page, track, cancel = false) {
  await track.scrollIntoViewIfNeeded()
  const area = await track.boundingBox()
  assert.ok(area && area.height >= 44)
  const cdp = await page.context().newCDPSession(page)
  const move = (type, x, y = .5) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: x == null ? [] : [{ x: area.x + x * area.width, y: area.y + y * area.height, id: 9 }]
  })
  try {
    await move('touchStart', .3, .4)
    await page.waitForTimeout(40)
    await move('touchMove', .5)
    await page.waitForTimeout(40)
    await move('touchMove', .76, .64)
    await page.waitForTimeout(40)
    await move(cancel ? 'touchCancel' : 'touchEnd')
  } finally { await cdp.detach() }
}

export async function auditAppearance(page, output, result) {
  // Offline routes are served from disk for each hard reload, including all
  // JS and font chunks. Keep this timeout separate from interaction deadlines.
  const reload = () => page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 })
  const snapshot = name => page.screenshot({ path: join(output, 'appearance-' + name + '.png') })
  const labelled = label => page.locator('[aria-label="' + label + '"]:visible')
  const group = label => page.locator('.appearance-choices[aria-label="' + label + '"]:visible')
  const chosen = (groupName, value) => group(groupName)
    .locator('.appearance-choice[aria-pressed="true"][aria-label="' + value + '"]').waitFor()
  const choose = async (groupName, value) => {
    await group(groupName).locator('.appearance-choice[aria-label="' + value + '"]').tap()
    await chosen(groupName, value)
  }
  const scheme = value => page.locator('html.mobile-appearance-' + value).waitFor({ state: 'attached' })
  const palette = page.locator('.theme-picker__current:visible')
  const selected = () => page.locator('.theme-picker__choice[aria-pressed="true"]:visible').getAttribute('aria-label')
  const field = page.locator('.color-editor__input input:visible')
  const apply = labelled('应用颜色')
  const values = () => page.locator('.color-editor__value:visible').allTextContents()
  const prompt = async (title, message, confirm) => {
    const dialog = page.locator('.mobile-confirm[aria-label="' + title + '"]:visible')
    await dialog.getByText(message, { exact: true }).waitFor()
    await dialog.getByRole('button', { name: confirm ? '恢复' : '取消', exact: true }).tap()
    await page.locator('.mobile-confirm__submit').waitFor({ state: 'hidden' })
  }
  await page.locator('.bottom-nav__item[aria-label="我的"]:visible').tap()
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-mobile-tab-turn'))
  await page.locator('.mine-settings:visible').tap()
  await labelled('外观设置').tap()
  await chosen('显示模式', '跟随系统')
  await page.emulateMedia({ colorScheme: 'dark' })
  await scheme('dark')
  await choose('显示模式', '亮色')
  await scheme('light')
  await snapshot('light')
  await page.emulateMedia({ colorScheme: 'light' })
  await choose('显示模式', '暗色')
  await scheme('dark')
  await snapshot('dark')
  result.appearanceModes = ['跟随系统', '亮色', '暗色']

  const baseline = await selected()
  assert.equal(await palette.innerText(), baseline)
  await labelled('自定义颜色').tap()
  await field.tap()
  const size = page.viewportSize()
  // A smaller viewport simulates keyboard occlusion. No real IME is opened.
  await page.setViewportSize({ ...size, height: 510 })
  await field.fill('#12zz')
  await page.waitForFunction(() => {
    const input = document.querySelector('.color-editor__input input')
    return document.activeElement === input && [input, document.querySelector('[aria-label="应用颜色"]')].every(el => {
      if (!el) return false
      const box = el.getBoundingClientRect()
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return box.top >= 0 && box.bottom <= innerHeight && el.contains(hit)
    })
  })
  result.simulatedKeyboardViewport = page.viewportSize()
  await snapshot('focused')
  await apply.tap()
  await page.getByText('请输入六位色值，例如 #C3FF22', { exact: true }).waitFor()
  await page.setViewportSize(size)
  await field.fill('c3ff22')
  assert.deepEqual(await values(), ['76°', '87%', '100%'])
  const hue = labelled('色相').locator('.color-track__input')
  await drag(page, hue, true)
  assert.deepEqual(await values(), ['76°', '87%', '100%'])
  for (const mode of ['网格', '光谱', '滑块']) {
    await page.locator('.color-editor__modes').getByText(mode, { exact: true }).tap()
    const before = await field.inputValue()
    const track = mode === '滑块' ? hue : page.locator('.color-track--' + (mode === '网格' ? 'grid' : 'spectrum') + ' .color-track__input')
    await drag(page, track)
    // Uni H5 may reflect the first pointer sample in the input until the
    // following rendering tick. Compare the actual HEX with the final thumb.
    await page.waitForFunction(mode => {
      const track = mode === '滑块' ? '.color-track[aria-label="亮度"]' : '.color-track'
      const thumb = document.querySelector(track + ' .color-track__thumb')
      if (!thumb) return false
      const channels = getComputedStyle(thumb).backgroundColor.match(/\d+/g)
      const hex = '#' + channels.slice(0, 3).map(v => Number(v).toString(16).padStart(2, '0')).join('').toUpperCase()
      return document.querySelector('.color-editor__input input').value === hex
    }, mode, { timeout: 4000 })
    const draft = await field.inputValue()
    assert.match(draft, /^#[0-9A-F]{6}$/)
    assert.notEqual(draft, before)
    result[mode] = draft
  }
  await snapshot('draft')
  await page.evaluate(() => {
    const start = performance.now()
    window.appearanceEvents = []
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'click']) {
      document.addEventListener(type, event => {
        const sample = { type, delay: performance.now() - start, cancel: !!event.target.closest('.color-editor__cancel') }
        window.appearanceEvents.push(sample)
        setTimeout(() => { sample.prevented = event.defaultPrevented }, 0)
      }, { capture: true, once: true, passive: true })
    }
  })
  const cancel = labelled('取消自定义颜色')
  // One finite touch contact, reusing the drag's pointer ID. A zero-duration
  // Playwright tap immediately after a drag can omit Chrome's click event.
  await cancel.tap({ trial: true })
  const area = await cancel.boundingBox()
  const cdp = await page.context().newCDPSession(page)
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart',
      touchPoints: [{ x: area.x + area.width / 2, y: area.y + area.height / 2, id: 9 }] })
    await page.waitForTimeout(80)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await field.waitFor({ state: 'hidden', timeout: 6000 })
  } finally {
    await cdp.detach()
    result.cancelEvents = await page.evaluate(() => window.appearanceEvents)
  }
  assert.equal(await selected(), baseline)
  await labelled('自定义颜色').tap()
  assert.notEqual(await field.inputValue(), result['滑块'])
  await field.fill('#c3ff22')
  await apply.tap()
  await field.waitFor({ state: 'hidden' })
  assert.equal(await selected(), '#C3FF22')
  await chosen('选项卡动画', '滑动')
  await choose('选项卡动画', '淡入')
  await chosen('液态玻璃', '标准')
  await choose('液态玻璃', '无')
  await choose('液态玻璃', '极致')
  await labelled('增大字号').tap()
  const scale = page.locator('.display-scale .scale-value:visible')
  assert.equal(await scale.innerText(), '105%')
  await reload()
  await chosen('显示模式', '暗色')
  await scheme('dark')
  await chosen('选项卡动画', '淡入')
  await chosen('液态玻璃', '极致')
  assert.equal(await selected(), '#C3FF22')
  assert.equal(await scale.innerText(), '105%')
  result.reloaded = true
  await labelled('恢复预设配色').tap()
  await prompt('恢复预设配色？', '将清除自定义颜色，配色风格恢复为「鲜明」。', false)
  assert.equal(await selected(), '#C3FF22')
  await labelled('恢复预设配色').tap()
  await prompt('恢复预设配色？', '将清除自定义颜色，配色风格恢复为「鲜明」。', true)
  assert.equal(await selected(), baseline)
  await chosen('选项卡动画', '淡入')
  await chosen('液态玻璃', '极致')
  await page.getByText('恢复系统字号', { exact: true }).tap()
  await prompt('恢复系统字号？', '文字大小将跟随系统，其他显示选项保持不变。', true)
  assert.equal(await scale.innerText(), '跟随系统')
  await page.locator('.display-reset:visible').tap()
  await prompt('恢复默认显示选项？', '配色、字号、底栏等将恢复默认设置。保留已选的主题预设和显示模式。', true)
  await reload()
  await chosen('选项卡动画', '滑动')
  await chosen('液态玻璃', '标准')
  await chosen('显示模式', '暗色')
  assert.equal(await scale.innerText(), '跟随系统')
  assert.equal(await selected(), baseline)
  await choose('显示模式', '跟随系统')
  await scheme('light')
  result.reset = ['palette', 'scale', 'display']
}
