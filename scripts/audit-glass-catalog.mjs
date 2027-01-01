// Start the isolated preview with node scripts/preview-mobile-controls.mjs glass.
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const out = process.env.GLASS_AUDIT_DIR || join(import.meta.dirname, '../artifacts/glass-controls/catalog')
mkdirSync(out, { recursive: true })

export async function auditCatalog(page, name) {
  const wait = ms => page.waitForTimeout(ms)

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
    await target.tap()
    await wait(480)
  }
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
  const catalog = page.locator('.lg-catalog')
  await page.getByText('Vue 参考', { exact: true }).first().tap({ timeout: 95000 })
  await catalog.waitFor({ timeout: 95000 })
  const visited = new Set()
  const demo = id => page.locator('[data-demo="' + id + '"]')
  for (const group of ['展示', '表单', '操作', '反馈']) {
    if (group !== '展示') await tap(catalog.getByText(group, { exact: true }))
    await wait(600)
    const ids = await catalog.locator('[data-demo]').evaluateAll(els => els.map(e => e.dataset.demo))
    console.log(group, ids.join(' '))
    for (const id of ids) {
      if (visited.has(id)) continue
      const stage = demo(id)
      await center(stage)
      await wait(740)
      await stage.screenshot({ path:join(out,name+'-'+id+'.png') })
      const size = await stage.evaluate(el => [el.scrollWidth, el.clientWidth, document.documentElement.scrollWidth])
      if (size[0] > size[1] + 2) console.log('check width',id,size)
      assert.ok(size[2] <= page.viewportSize().width+1)
      visited.add(id)
      if (id === 'GlassCheckbox') {
        const box = stage.getByRole('checkbox')
        await box.tap()
        await wait(640)
        assert.equal(await box.getAttribute('aria-checked'),'true')
        await stage.screenshot({ path: join(out,name+'-checked.png') })
      }
      if (id === 'GlassRadioGroup') {
        const radio = stage.getByRole('radiogroup', {name:'循环播放'})
        const items = radio.getByRole('radio')
        const checked = () => items.evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-checked')))
        assert.equal(await radio.getAttribute('aria-orientation'), 'horizontal')
        assert.deepEqual(await checked(), ['false','true'])
        await tap(items.first())
        assert.deepEqual(await checked(), ['true','false'])
        await stage.screenshot({ path:join(out,name+'-radio-off.png') })
        await items.first().press('ArrowRight')
        await wait(380)
        assert.deepEqual(await checked(), ['false','true'])
        await items.last().press('Home')
        assert.deepEqual(await checked(), ['true','false'])
        await items.first().press('End')
        assert.deepEqual(await checked(), ['false','true'])
      }
      if (id === 'GlassSheet') {
        await stage.getByText('打开抽屉', {exact:true}).tap()
        await grip.waitFor({ timeout:30000 })
        await shot('drawer',1400)
        const top = (await grip.boundingBox()).y
        await drag(grip,0,-page.viewportSize().height*.26)
        await shot('expanded',950)
        assert.ok((await grip.boundingBox()).y < top-40)
        await page.keyboard.press('Escape')
        await grip.waitFor({state:'hidden'})
      }
      if (id === 'GlassButton') {
        await stage.getByText('点亮灵感').tap()
        await stage.getByRole('button',{name:'已点亮'}).waitFor()
      }
      if (id === 'GlassActionButton') {
        const submit=stage.getByRole('button',{name:'提交更改',exact:true})
        await tap(submit)
        const reset=stage.locator('.mobile-action--link').filter({hasText:'还原演示'})
        await reset.waitFor()
        assert.ok(await reset.evaluate(node=>{
          const style=getComputedStyle(node)
          const {width,height}=node.getBoundingClientRect()
          return width>=44 && height>=44 && style.backgroundColor==='rgba(0, 0, 0, 0)' &&
            style.backgroundImage==='none' && style.boxShadow==='none' && !node.querySelector('canvas')
        }))
        await wait(620)
        await stage.screenshot({path:join(out,name+'-action-reset.png')})
        await tap(reset)
        await reset.waitFor({state:'detached'})
        await submit.waitFor()
      }
      if (id === 'GlassInput') {
        const input=stage.getByPlaceholder('name@example.com')
        await input.fill('test')
        await stage.getByText('请包含 @ 符号').filter({visible:true}).last().waitFor()
        await stage.getByLabel('清空',{exact:true}).last().tap()
        assert.equal(await input.inputValue(),'')
      }
      if (id === 'GlassDialog') {
        await stage.getByRole('button',{name:'打开对话框'}).tap()
        await shot('dialog')
        await page.keyboard.press('Escape')
        await wait(760)
      }
      if (id === 'GlassToaster') {
        await stage.getByRole('button',{name:'显示提示'}).tap()
        await shot('toast')
      }
      if (id === 'sweepPage') {
        await stage.getByRole('button',{name:'切换场景'}).tap()
        await stage.getByText('场景二 · 黎明').waitFor()
      }
    }
  }
  assert.equal(visited.size,27)
  assert.ok(visited.has('GlassRadioGroup'))
  console.log('PASS', name, visited.size)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const browser = await chromium.launch(process.env.GLASS_CHROME ? { channel: 'chrome' } : {})
  try {
    for (const [width, colorScheme] of [[393, 'light'], [320, 'dark']]) {
      const page = await browser.newPage({ viewport: { width, height: width === 320 ? 640 : 852 }, colorScheme, isMobile: true, hasTouch: true })
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 35000)
      try {
        await page.goto(process.env.GLASS_PREVIEW || 'http://127.0.0.1:18774/', { waitUntil: 'domcontentloaded', timeout: 120000 })
        await page.locator('.glass-examples').first().waitFor({ timeout: 90000 })
        await auditCatalog(page, colorScheme + '-' + width)
        assert.deepEqual(errors, [])
      } catch (error) {
        await page.screenshot({ path: join(out, colorScheme + '-error.png') })
        console.error(error, errors)
        process.exitCode = 1
      } finally { await page.close() }
    }
  } finally { await browser.close() }
}
