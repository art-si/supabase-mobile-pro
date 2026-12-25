// Touch-test both live array-based selects and draft-based editable choices.
import { strict as assert } from 'node:assert'
import { join } from 'node:path'
import { chromium } from 'playwright'

const out = join(import.meta.dirname,'../artifacts/glass-controls')
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
try {
  for (const [colorScheme,width,reduced] of [['light',393,false],['dark',393,false],['dark',320,true]]) {
    const page = await browser.newPage({viewport:{width,height:width===320?640:852},isMobile:true,hasTouch:true,
      colorScheme,reducedMotion:reduced?'reduce':'no-preference'})
    const tag = colorScheme+'-'+width
    const errors = []
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(35000)
    const wait = ms=>page.waitForTimeout(ms)
    const snapshot = name=>page.screenshot({path:join(out,'selection-'+tag+'-'+name+'.png')})
    const sheet = page.locator('.mobile-sheet:visible').last()
    const open = async id=>{
      const target = page.locator('#glass-'+id)
      await target.evaluate(el=>el.scrollIntoView({block:'center'}))
      await wait(450)
      await target.tap()
      await sheet.waitFor({timeout:75000})
      await wait(700)
    }
    const closed = async ()=>{
      await sheet.waitFor({state:'hidden'})
      await wait(400)
    }
    const row = name=>sheet.locator('.mobile-tree__select,.mobile-multi-choice__option').filter({hasText:name})
    async function check(names) {
      // Wait on the actual row animations, including late frames on a busy device.
      await sheet.locator('.mobile-selection-mark__ink').first().waitFor({state:'attached'})
      await sheet.locator('.mobile-selection-mark__ink').evaluateAll(async marks=>{
        const running=marks.flatMap(el=>el.getAnimations())
        await Promise.allSettled(running.map(a=>a.finished))
      })
      // The sheet can still be scaling after a row has finished its own tick.
      // Measure the final touch target, with no change to the 52px threshold.
      await sheet.evaluate(async panel=>{
        const start = performance.now()
        let previous
        for (;;) {
          await new Promise(requestAnimationFrame)
          const box = panel.getBoundingClientRect()
          const position = [box.x,box.y,box.width,box.height].join()
          if (position === previous && Math.abs(box.width-panel.offsetWidth)<0.5 &&
              Math.abs(box.height-panel.offsetHeight)<0.5) return
          if (performance.now()-start>6000) throw Error('Sheet did not settle ' + position)
          previous = position
        }
      })
      const rows = await sheet.locator('.mobile-tree__select,.mobile-multi-choice__option').evaluateAll(els=>els.map(el=>{
        const tick=el.querySelector('.mobile-selection-mark__ink')
        const box=tick.getBoundingClientRect(), rect=el.getBoundingClientRect()
        return {name:el.innerText.trim(), checked:(el.getAttribute('aria-pressed')??el.getAttribute('aria-checked'))==='true',
          tree:el.classList.contains('mobile-tree__select'), padding:getComputedStyle(el).paddingRight,
          radius:getComputedStyle(el.closest('.mobile-tree__row')||el).borderTopLeftRadius,
          opacity:Number(getComputedStyle(tick).opacity), right:rect.right-box.right, height:rect.height,
          center:Math.abs(rect.top+rect.height/2-box.top-box.height/2), motion:getComputedStyle(tick).animationName}
      }))
      assert.ok(rows.length)
      assert.deepEqual(rows.filter(r=>r.checked).map(r=>r.name),names)
      for(const item of rows) {
        if(item.tree) {
          assert.ok(item.height>=52,JSON.stringify(item))
          assert.equal(item.padding,'16px')
          assert.equal(item.radius,'16px')
        }
        assert.equal(item.opacity,Number(item.checked))
        assert.ok(item.height>=44 && item.center<=1 && item.right>=0 && item.right<=32,JSON.stringify(item))
        if(item.checked) assert.equal(item.motion==='none',reduced)
      }
    }
    try {
      await page.goto('http://127.0.0.1:18774/',{waitUntil:'domcontentloaded',timeout:120000})
      await page.locator('.glass-examples').getByText('移动场景',{exact:true}).first().tap({timeout:90000})
      await page.locator('.glass-examples').getByText('输入',{exact:true}).first().tap({timeout:90000})
      await open('stops')
      await check([])
      if (!reduced) {
        const grip=sheet.locator('.glass-sheet-handle')
        await grip.waitFor({ timeout: 15000 })
        const top=(await grip.boundingBox()).y
        await grip.tap()
        await wait(1050)
        assert.ok(Math.abs((await grip.boundingBox()).y-top)>40)
        await sheet.locator('.mobile-selection-mark--multiple[data-glass-track] canvas').first().waitFor()
      }
      const before=await row('杭州').boundingBox()
      await row('杭州').evaluate(el=>{
        el.addEventListener('animationstart',e=>{
          if(e.target.classList.contains('mobile-selection-mark__ink')) el.dataset.tickStarted='yes'
        })
      })
      await row('杭州').tap()
      await row('武汉').tap()
      await check(['杭州','武汉'])
      assert.deepEqual(await row('杭州').boundingBox(),before)
      assert.equal(await row('杭州').getAttribute('data-tick-started'),reduced?null:'yes')
      await snapshot('cities')
      const search=sheet.locator('input:visible').first()
      await search.fill('武')
      await wait(450)
      await check(['武汉'])
      await row('武汉').tap()
      await check([])
      await search.fill('')
      await wait(450)
      await check(['杭州'])
      await sheet.getByText('完成（1）',{exact:true}).tap()
      await closed()
      await open('stops')
      await check(['杭州'])
      await sheet.getByText('清空',{exact:true}).tap()
      await check([])
      await sheet.getByText('完成（0）',{exact:true}).tap()
      await closed()
      await open('luggage')
      await row('证件').tap()
      await row('充电器').tap()
      await check(['证件','充电器'])
      await snapshot('custom')
      await sheet.getByText(/确定.*已选 2 项/).last().tap()
      await closed()
      await open('luggage')
      await check(['证件','充电器'])
      await row('证件').tap()
      await check(['充电器'])
      const longItem='备用移动电源和双口快充适配器收纳包'
      const custom=sheet.locator('.mobile-multi-choice__input input:visible')
      // The root portal lives outside the page's CSS ancestry. An opaque
      // native editor used to cover the lens even when data-glass-paint was set.
      async function checkEditor(filled) {
        const box=await custom.evaluate(input=>{
          const frame=input.closest('.mobile-field__input-wrap')
          const editor=input.closest('.mobile-field__control')
          const clear=frame.querySelector('.mobile-field__clear')?.getBoundingClientRect()
          return {
            height:frame.offsetHeight,
            radius:parseFloat(getComputedStyle(frame).borderTopLeftRadius),
            border:getComputedStyle(editor).borderTopWidth,
            fill:getComputedStyle(editor).backgroundColor,
            clearWidth:clear?.width ?? 0,
            fits:!clear || clear.right<=frame.getBoundingClientRect().right+1
          }
        })
        assert.ok(box.height>=48 && box.radius>=box.height/2,JSON.stringify(box))
        assert.equal(box.border,'0px')
        assert.equal(box.fill,'rgba(0, 0, 0, 0)')
        assert.ok(box.fits && (filled ? box.clearWidth>=44 : !box.clearWidth),JSON.stringify(box))
      }
      await checkEditor(false)
      await custom.tap()
      await custom.fill('出行证件')
      const clear=sheet.locator('.mobile-multi-choice__input .mobile-field__clear')
      await clear.waitFor()
      await wait(500)
      await checkEditor(true)
      await snapshot('filled')
      await clear.tap()
      await clear.waitFor({state:'hidden'})
      assert.equal(await custom.inputValue(),'')
      await checkEditor(false)
      await custom.fill(longItem)
      await sheet.getByText('添加',{exact:true}).tap()
      await check(['充电器',longItem])
      await page.waitForFunction(()=>document.querySelector('.mobile-multi-choice__input input')?.value==='',null,{timeout:6000})
      await row(longItem).scrollIntoViewIfNeeded()
      await wait(400)
      await snapshot('long')
      await row(longItem).tap()
      await check(['充电器'])
      await page.keyboard.press('Escape')
      await closed()
      await open('luggage')
      await check(['证件','充电器'])
      await page.keyboard.press('Escape')
      await closed()
      assert.deepEqual(errors,[])
      console.log('PASS',tag,'multi, filter, clear, confirm, cancel, reopen')
    } catch(e) {
      await snapshot('failure')
      console.error(tag,errors,(await page.locator('body').innerText()).slice(-370))
      throw e
    } finally { await page.close() }
  }
} finally { await browser.close() }
