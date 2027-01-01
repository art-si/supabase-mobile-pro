import { strict as assert } from 'node:assert'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { waitForReel } from './fixtures/wait-for-reel.mjs'

const dir = process.env.GLASS_AUDIT_DIR || 'artifacts/glass-controls/react-browser'
mkdirSync(dir, { recursive: true })
const ids = [...readFileSync('packages/mobile-core/src/utils/glass/web/examples/web-glass-examples.ts', 'utf8')
  .matchAll(/id: '([^']+)'/g)].map(m => m[1])
const browser = await chromium.launch({
  ...(process.env.GLASS_CHROME ? { channel: 'chrome' } : {}),
  timeout: Math.max(180000, Number(process.env.GLASS_TIMEOUT) || 0),
  args: process.env.GLASS_FALLBACK ? ['--disable-webgl'] : [],
})
try {
  const profiles = process.env.GLASS_GALLERY_WIDE === '1' ? [[768, 'light'], [640, 'dark']] : [[393, 'light'], [320, 'dark']]
  for (const [width, colorScheme] of profiles) {
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 640 : 852 }, colorScheme, hasTouch: true, isMobile: true, serviceWorkers:'block',
    })
    const errors = []
    page.on('pageerror', e => { console.error(e.message); errors.push(e.message) })
    const shot = id => page.screenshot({ path: join(dir, colorScheme + '-' + id + '.png') })
    try {
      page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || (process.env.GLASS_FALLBACK ? 30000 : 150000))
      await page.goto(process.env.GLASS_PREVIEW || 'http://127.0.0.1:18774/', { waitUntil:'domcontentloaded', timeout:120000 })
      const scene = page.locator('.example-browser__scene')
      await scene.waitFor()
      const step = name => page.locator('.example-browser__controls').getByText(name, {exact:true}).tap()
      await step('上一个')
      await page.locator('.example-browser__scene.' + ids.at(-1)).waitFor()
      for (const id of ids) {
        await step('下一个')
        await page.locator('.example-browser__scene.' + id).waitFor()
        await scene.evaluate(node => node.scrollIntoView({block:'center'}))
        if (id === 'glass-button-group-basic' || id === 'glass-dropdown-menu-group') {
          // A viewport shift can put the preceding tap's emulated mouse over
          // a reveal button. Compare the collapsed toolbar only after leave.
          // Keeping the pointer inside the viewport lights every lens.
          await page.mouse.move(-1,-1)
          await scene.locator('.glass-buttons__item[data-revealed]').first().waitFor({state:'detached',timeout:4000})
        }
        if (id === 'glass-date-reel-basic') await waitForReel(page, scene.locator('[role=spinbutton]'))
        else await page.waitForTimeout(780)
        if (id.startsWith('glass-carousel-')) {
          await scene.locator('[data-glass-carousel-arriving]').first().waitFor({state:'detached'})
        }
        if (id.startsWith('glass-action-button-') || id === 'glass-sweep-basic') {
          const radii = await scene.locator('.glass-action').evaluateAll(els => els.map(el => [
            parseFloat(getComputedStyle(el).borderTopLeftRadius), el.offsetHeight / 2
          ]))
          assert.equal(radii.length, id === 'glass-action-button-reset' ? 2 : 1)
          assert.ok(radii.every(([radius, halfHeight]) => radius >= halfHeight), id + ' should have rounded end caps')
        }
        const size = await scene.evaluate(el => [el.scrollWidth, el.clientWidth, document.documentElement.scrollWidth])
        if (id === 'glass-sweep-options') {
          const colours = await scene.locator('.kit-wave-picks input[type=color]').evaluateAll(els=>els.map(el=>{
            const box=el.getBoundingClientRect()
            return [box.width,box.height,getComputedStyle(el).borderRadius]
          }))
          assert.deepEqual(colours,Array(4).fill([36,36,'50%']),'All native colour swatches are circular')
          const bounds = await scene.boundingBox()
          const directions = await scene.locator('.kit-wave .mobile-segmented').boundingBox()
          const code = await scene.locator('.kit-wave-code').boundingBox()
          assert.ok(directions.y >= bounds.y && code.y + code.height <= bounds.y + bounds.height + .5,
            'The full direction picker and code must be inside the Sweep example')
        }
        if (id === 'glass-accordion-tiles' || id === 'glass-search-basic' || id === 'glass-toast-types') {
          const [target,limit]=id==='glass-accordion-tiles'?['.glass-fold--tiles',448]:
            id==='glass-search-basic'?['.glass-search',448]:['.kit-types',384]
          const control=await scene.locator(target).boundingBox()
          const box=await scene.boundingBox()
          assert.ok(Math.abs(control.width-Math.min(limit,box.width-40))<=1,id+' width')
          assert.ok(Math.abs(control.x+control.width/2-box.x-box.width/2)<=1,id+' centring')
        }
        if (id === 'glass-accordion-basic') {
          const cut = await scene.locator('.glass-fold__head .glass-fold__title').evaluateAll(labels =>
            labels.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent))
          assert.deepEqual(cut, [], 'Every demo heading must be readable before expansion')
        }
        if (id === 'glass-badge-dock') {
          const badge = await scene.locator('.kit-store').boundingBox()
          assert.ok(badge && badge.x >= 0 && badge.x + badge.width <= width, 'Dock badge outside viewport')
        }
        assert.ok(size[2] <= width+1, id + ' exceeds the viewport')
        await scene.screenshot({ path: join(dir, colorScheme + '-' + id + '.png') })
        console.log(colorScheme, id)
        if (id === 'glass-button-group-vertical') {
          const map = scene.locator('.kit-map[data-glass-scene]')
          const group = map.getByRole('toolbar', {name:'Map'})
          assert.equal(await map.locator(':scope > [data-glass-decor][aria-hidden=true] > *').count(),7)
          const boxes = await group.evaluate(el => {
            const size = target => [target.offsetWidth,target.offsetHeight]
            return [size(el), ...Array.from(el.querySelectorAll('[role=button],[role=separator]'),size)]
          })
          assert.deepEqual(boxes,[[64,135],[54,40],[54,40],[34,1],[54,40]])
          assert.equal(await group.evaluate(el => getComputedStyle(el).borderTopLeftRadius),'24px')
          const closer = group.getByRole('button',{name:'Zoom in'})
          const farther = group.getByRole('button',{name:'Zoom out'})
          assert.equal(await map.getByText('Zoom 3',{exact:true}).count(),1)
          for (const [button,levels] of [[closer,[4,5]],[farther,[4,3,2,1]]]) {
            for (const level of levels) {
              await button.tap()
              await map.getByText('Zoom '+level,{exact:true}).waitFor()
            }
            assert.equal(await button.getAttribute('aria-disabled'),'true')
          }
          await group.getByRole('button',{name:'My location'}).tap()
          assert.equal(await map.getByText('Zoom 1',{exact:true}).count(),1)
        }
        if (id === 'glass-button-group-split') {
          const groups = scene.locator('.kit-split [role=toolbar]')
          assert.deepEqual(await groups.evaluateAll(list=>list.map(el=>el.offsetHeight)),[50,50,34,42,50])
          const offsets = await groups.evaluateAll(list=>list.slice(2).map(el=>{
            const box=el.getBoundingClientRect()
            return box.y+box.height/2
          }))
          for (let i=1; i<offsets.length; i++) {
            const dy = Math.abs(offsets[i]-offsets[i-1])
            assert.ok(dy<=.5 || dy>=34,'Size variants on the same row must share a centre line')
          }
          assert.ok(await groups.evaluateAll(list=>list.every(el=>parseFloat(getComputedStyle(el).borderTopLeftRadius)>=el.offsetHeight/2)))
        }
        if (id === 'glass-button-group-basic' || id === 'glass-dropdown-menu-group') {
          const dropdown = id === 'glass-dropdown-menu-group'
          const toolbar = scene.getByRole('toolbar',{name:'Message'})
          const expanded = await scene.evaluate(el => {
            const style = getComputedStyle(el)
            return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) >= 440
          })
          const geometry = await toolbar.evaluate(el => {
            const size = target => [target.offsetWidth,target.offsetHeight]
            return {
              toolbar:size(el),
              groups:Array.from(el.querySelectorAll(':scope > [role=group]'),size),
              buttons:Array.from(el.querySelectorAll('.glass-buttons__item[role=button],.glass-menu__trigger[role=button]'),size),
              words:Array.from(el.querySelectorAll('.glass-buttons__word,.glass-buttons__text'))
                .filter(word=>word.getBoundingClientRect().width>1).map(word=>word.textContent.trim()),
            }
          })
          if (expanded) {
            // At 440px the reference shows Archive and Report permanently.
            // The dropdown example also shows Snooze. Account for font metrics.
            assert.deepEqual(geometry.words,dropdown ? ['Archive','Report','Snooze'] : ['Archive','Report'])
            assert.equal(geometry.toolbar[1],42)
            assert.deepEqual(geometry.groups.map(box=>box[1]),[42,42,42,42])
            assert.deepEqual(geometry.buttons.map(box=>box[1]),[32,32,32,32,32])
            const [back,archive,report,snooze,more]=geometry.buttons.map(box=>box[0])
            assert.equal(back,dropdown?44:32)
            assert.ok(archive>80 && report>80 && (dropdown?snooze>80:snooze===32))
            assert.equal(more,44)
            const expected=[back+10,archive+report+10,snooze+10,more+10]
            assert.ok(geometry.groups.every(([w],i)=>Math.abs(w-expected[i])<=1))
            assert.ok(Math.abs(geometry.toolbar[0]-expected.reduce((sum,w)=>sum+w,24))<=2)
            assert.ok(geometry.toolbar[0]<=size[1])
          } else {
            assert.deepEqual(geometry.words,[])
            assert.deepEqual(geometry.toolbar,[dropdown ? 248 : 236,42])
            assert.deepEqual(geometry.groups,[[dropdown ? 54 : 42,42],[74,42],[42,42],[54,42]])
            assert.deepEqual(geometry.buttons,[[dropdown ? 44 : 32,32],[32,32],[32,32],[32,32],[44,32]])
          }
          if (!dropdown) {
            const label = expanded ? 'Snooze' : 'Report'
            const reveal = toolbar.getByRole('button',{name:label,exact:true})
            // Measure the hold in the page. On a busy host the next Playwright
            // command can arrive after a correctly timed reveal has already ended.
            await reveal.evaluate(el => {
              el.addEventListener('pointerleave', e => {
                if (e.pointerType !== 'touch') return
                el.dataset.auditTouchEnd = String(performance.now())
                if (!el.hasAttribute('data-revealed')) return
                const changes = new MutationObserver(() => {
                  if (el.hasAttribute('data-revealed')) return
                  el.dataset.auditHeld = String(performance.now() - Number(el.dataset.auditTouchEnd))
                  changes.disconnect()
                })
                changes.observe(el, { attributes:true, attributeFilter:['data-revealed'] })
              }, { once:true })
            })
            await reveal.tap()
            await toolbar.locator('[aria-label="'+label+'"][data-audit-held]').waitFor({timeout:30000})
            const held = Number(await reveal.getAttribute('data-audit-held'))
            console.log(label+' touch hold', colorScheme, held, 'ms')
            assert.ok(held >= 1180, label+' should remain expanded for 1200 ms after touch')
            await toolbar.locator('[data-revealed]').first().waitFor({state:'detached',timeout:30000})
            await page.waitForFunction(([el,w]) => el.offsetWidth === w, [await toolbar.elementHandle(),geometry.toolbar[0]], {timeout:30000})
          }
          // The background can be hidden from accessibility while the portal is open.
          const more = scene.locator('.kit-mail .glass-menu__trigger[aria-label="More"]')
          await more.tap()
          const option = page.locator('.glass-menu__option').filter({hasText:'Mark as read'}).last()
          await option.waitFor()
          assert.equal(await more.getAttribute('aria-expanded'),'true')
          await option.tap()
          await option.waitFor({state:'hidden'})
          assert.notEqual(await more.getAttribute('aria-expanded'),'true')
          assert.equal(await toolbar.evaluate(el=>el.offsetWidth),geometry.toolbar[0])
        }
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
          const popup = page.locator('.mobile-sheet-frame--menu .mobile-sheet-frame__surface:visible').filter({has:search})
          await popup.waitFor()
          const city = await scene.locator('#glass-cities').first().boundingBox()
          const placement = await popup.evaluate(el=>[el.offsetWidth,el.offsetTop,el.offsetHeight])
          assert.ok(Math.abs(placement[0]-city.width)<=1 && placement[1]>=0 && placement[1]+placement[2]<=page.viewportSize().height,
            'The city search stays attached to the field without clipping the bottom of the list')
          await search.fill('Japan')
          assert.equal(await search.evaluate(el=>getComputedStyle(el).fontSize), width >= 640 ? '15px' : '16px')
          const choices = page.locator('.mobile-select__option:visible')
          await choices.nth(2).waitFor()
          await page.getByText('Ankara',{exact:true}).waitFor({state:'hidden'})
          assert.deepEqual(await choices.allInnerTexts(), ['Kyoto','Osaka','Tokyo'])
          await search.fill('zzzz')
          const empty = page.locator('.mobile-select__empty:visible')
          await empty.waitFor()
          assert.equal((await empty.innerText()).trim(), 'No city found')
          assert.equal(await choices.count(), 0)
          await shot('city-empty')
          await search.fill('Berlin')
          await choices.getByText('Berlin', { exact: true }).first().waitFor()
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
          await trigger.getByText('Standard',{exact:true}).waitFor()
          assert.equal(await scene.locator('.mobile-select__clear:visible').count(),0)
        }
        if (id === 'glass-card-widgets') {
          const cards = scene.locator('.kit-widget-grid .glass-card:visible')
          assert.deepEqual(await cards.evaluateAll(nodes => nodes.map(node => node.innerText.replace(/\s/g,''))), [
            '420/600MOVE·KCAL',
            'Phone82%Earbuds64%Watch18%',
            'NOWPLAYINGSlowLiquidGlasswork1:12-2:04',
          ])
          assert.equal(await cards.first().getByRole('img').getAttribute('aria-label'), '70%')
          const levels = await cards.locator('.kit-progress > *').evaluateAll(bars => bars.map(bar =>
            Math.round(100 * bar.getBoundingClientRect().width / bar.parentElement.getBoundingClientRect().width)))
          assert.deepEqual(levels, [82, 64, 18, 38])
        }
        if (id === 'glass-input-basic') {
          const field = scene.locator('input').first()
          await field.fill('demo@example.test')
          await page.waitForTimeout(280)
          await scene.getByText('Subscribe',{exact:true}).tap()
          await scene.getByText('Subscribed',{exact:true}).waitFor()
          await field.fill('next@example.test')
          await scene.getByText('Subscribe',{exact:true}).waitFor()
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
