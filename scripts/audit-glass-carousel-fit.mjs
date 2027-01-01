// Mobile Chrome touch and responsive sizing checks for the standalone paired H5 fixture.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const out = process.env.GLASS_AUDIT_DIR || join(import.meta.dirname,'../artifacts/glass-controls')
mkdirSync(out, {recursive:true})
const origin = 'http://127.0.0.1:' + (process.env.GLASS_KIT_PORT || 18774)
const timeout = Number(process.env.GLASS_TIMEOUT) || 70000
const browser = await chromium.launch({ ...(process.env.GLASS_CHROME ? {channel:'chrome'} : {}), timeout })
const report = []
try {
  for (const vertical of [false,true]) {
    const mode = vertical ? 'vertical' : 'basic'
    const page = await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,colorScheme:vertical?'dark':'light'})
    const cdp = await page.context().newCDPSession(page)
    const errors = []
    page.on('pageerror',err=>errors.push(err.message))
    page.setDefaultTimeout(timeout)
    await page.goto(origin+'/?component=carousel&example=glass-carousel-'+mode,{waitUntil:'domcontentloaded'})
    const host = page.locator('.glass-carousel')
    const steps = host.locator('.glass-carousel__step')
    const window = host.locator('.glass-carousel__window')
    const ready = async () => {
      await host.locator('.mobile-carousel-edge:visible').last().waitFor()
      // The edges and pager mount independently. The JS arrival spring
      // translates the entire row and is absent from getAnimations().
      // Measure exact DOMRects only after its fractional translation is gone.
      await host.locator('.glass-carousel__dots[data-glass-paint]').waitFor({state:'attached'})
      await host.locator('[data-glass-carousel-arriving]').first().waitFor({state:'detached'})
    }
    await ready()
    const selected = async () => steps.evaluateAll(nodes=>nodes.findIndex(n=>n.getAttribute('aria-pressed')==='true'))
    const measure = async () => host.evaluate(el=>{
      const box = selector => el.querySelector(selector).getBoundingClientRect()
      const {width:w,height:h,x,y}=box('.glass-carousel__window')
      const item=box('.glass-carousel__face--current .kit-fruit')
      const cell=el.querySelector('.glass-carousel__face--current').parentElement
      // Uni rounds its slide wrapper independently of the snapped picture.
      // Measure adjacent picture boxes, not the extra space in that wrapper.
      const vertical=el.classList.contains('glass-carousel--vertical')
      const css=getComputedStyle(cell)
      const gutters=vertical?[css.marginTop,css.marginBottom]:[css.marginLeft,css.marginRight]
      const boxes=Array.from(el.querySelectorAll('.glass-carousel__item'),node=>node.getBoundingClientRect())
      const index=Array.from(el.querySelectorAll('.glass-carousel__item')).indexOf(cell)
      const before=boxes[index-1], after=boxes[index]
      const gap=before && after ? vertical ? after.top-before.bottom : after.left-before.right : null
      const scroll=index*(after.height+16)
      const expectedTop=(h-after.height)/2+scroll-Math.round(scroll*devicePixelRatio)/devicePixelRatio
      const root=el.getBoundingClientRect()
      const size=s=>{const {width,height}=box(s);return [width,height]}
      const tabs=Array.from(el.querySelectorAll('[role=tablist] [role=tab]'))
      const pager=tabs.map(t=>[t.tabIndex,t.getAttribute('aria-selected'),
        document.getElementById(t.getAttribute('aria-controls'))?.getAttribute('role')])
      return {width:innerWidth,gap,gutters,container:root.width,w,h,pager,
        snapError:vertical?after.top-y-expectedTop:null,slideHeight:after.height,
        pill:size('.glass-carousel__dots'),target:size('.glass-carousel__step[aria-pressed=true]'),
        offset:item.x+item.width/2-x-w/2,artwork:[item.width,item.height],
        edgeCount:el.querySelectorAll('.mobile-carousel-edge').length,overflow:document.documentElement.scrollWidth-innerWidth,
        visible:box('.glass-carousel__controls').bottom<=innerHeight}
    })
    const swipe = async (direction,cancel=false)=>{
      const b=await window.boundingBox()
      const startX=b.x+b.width/2, startY=b.y+b.height/2
      async function touch(type,distance){
        const touchPoints=type==='touchCancel'||type==='touchEnd'?[]:[{
          x:startX+(vertical ? 0 : distance*b.width),
          y:startY+(vertical ? distance*b.height : 0)
        }]
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
      }
      await touch('touchStart',0)
      for(let k=1;k<=9;k++){
        await touch('touchMove',direction*k*(cancel ? .005 : .048))
        await page.waitForTimeout(25)
      }
      await touch(cancel?'touchCancel':'touchEnd',0)
      await page.waitForTimeout(820)
    }
    for (const width of [393,320,375,414,768,640,393]) {
      await page.setViewportSize({width,height:width===320?660:852})
      await host.evaluate(async el=>{
        // ResizeObserver changes the pager layout after the viewport event.
        // Wait for the dots' CSS transition, even if rendering was delayed.
        const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve))
        await nextPaint()
        await nextPaint()
        const dots=el.querySelector('.glass-carousel__dots')
        const transitions=dots.getAnimations({subtree:true}).filter(a=>a instanceof CSSTransition)
        await Promise.allSettled(transitions.map(a=>a.finished))
        await nextPaint()
      })
      const m=await measure()
      if (vertical && m.container<=340) {
        // Check real hit testing outside the painted circles, including the
        // shared boundary between the arrows and the spaces beside the dots.
        m.touch = await host.evaluate(el=>{
          const disc = [...el.querySelectorAll('.glass-carousel__play')]
          const dots = [...el.querySelectorAll('.glass-carousel__step')]
          const hit = (node,dx,dy)=>{
            const r = node.getBoundingClientRect()
            return node.contains(document.elementFromPoint(r.x+r.width/2+dx,r.y+r.height/2+dy))
          }
          return {
            discs:disc.map((node,i)=>{
              const r = node.getBoundingClientRect()
              const offset = i===2?2:-2
              return r.width===32 && r.height===32 &&
                [-21,0,21].every(dx=>[-21,0,21].every(dy=>hit(node,dx,dy+offset)))
            }),
            dots:dots.map(node=>[-21,0,21].every(dx=>hit(node,dx,0)))
          }
        })
        assert.deepEqual(m.touch.discs,[true,true,true], '44px targets for play, previous and next')
        assert.deepEqual(m.touch.dots,Array(7).fill(true),'each dot owns its entire row')
      }
      console.log(mode,JSON.stringify(m))
      report.push({mode,...m})
      assert.equal(m.width,width)
      const compact=vertical?m.container<=340:m.container<340
      assert.deepEqual(m.pill,vertical?(compact?[32,156]:[48,210]):(compact?[142,48]:[210,48]))
      assert.deepEqual(m.target,vertical?(compact?[32,30]:[48,40]):(compact?[32,48]:[40,48]))
      assert.deepEqual(m.pager,Array.from({length:7},(_,i)=>[i===1?0:-1,String(i===1),'tabpanel']))
      assert.equal(m.overflow,0)
      assert.deepEqual(m.gutters,['8px','8px'],'two half gutters match the official gap-4')
      assert.ok(m.gap!==null && Math.abs(m.gap-16)<=1/32,'adjacent picture boxes are 16px apart within two layout units')
      assert.equal(m.edgeCount,2)
      assert.equal(m.visible,true)
      assert.equal(await selected(),1)
      assert.ok(Math.abs(m.offset)<1.25,'centred after resize')
      if (!vertical) assert.ok(Math.abs(m.artwork[0]-Math.min(.72*m.container,308))<.15,'width must keep fractional margins')
      if (vertical) {
        assert.ok(Math.abs(m.slideHeight-Math.min(.6*m.h,308,m.container-52))<=1/64,'height follows the official slide basis')
        assert.ok(Math.abs(m.snapError)<=1/32,'vertical snap keeps the fractional slide offset')
      }
      await page.screenshot({path:join(out,'carousel-fit-'+mode+'-'+width+'.png')})
    }
    await swipe(-1,true)
    assert.equal(await selected(),1,'cancel must keep current item')
    await swipe(-1)
    assert.equal(await selected(),2,'advance on swipe')
    await swipe(1)
    assert.equal(await selected(),1,'reverse swipe')
    await steps.first().tap()
    await page.waitForTimeout(720)
    const viewport = host.locator('.glass-carousel__layout')
    await viewport.press(vertical?'ArrowUp':'ArrowLeft')
    await page.waitForTimeout(720)
    assert.equal(await selected(),0,'the reference stops on the first slide')
    const arrows=host.locator('.glass-carousel__arrows .glass-carousel__play')
    async function checkBoundary(index) {
      const arrow=arrows.nth(index)
      assert.equal(await arrow.getAttribute('aria-disabled'),'true')
      assert.equal(await arrow.evaluate(el=>el.tabIndex),0)
      assert.equal(await arrow.evaluate(el=>getComputedStyle(el).opacity),'0.4')
      assert.equal(await arrows.nth(1-index).getAttribute('aria-disabled'),'false')
    }
    if (vertical) await checkBoundary(0)
    await steps.first().press('End')
    await page.waitForTimeout(650)
    assert.equal(await selected(),6,'End selects last')
    assert.deepEqual((await measure()).pager.map(t=>t[0]),[-1,-1,-1,-1,-1,-1,0])
    assert.ok(await steps.last().evaluate(el=>el===document.activeElement))
    assert.ok(await steps.last().evaluate(el=>el.matches(':focus-visible') && getComputedStyle(el).boxShadow.includes('rgb(50, 145, 255)')))
    if (vertical) await checkBoundary(1)
    await viewport.press(vertical?'ArrowDown':'ArrowRight')
    await page.waitForTimeout(720)
    assert.equal(await selected(),6,'the reference stops on the last slide')
    const play = host.locator('.glass-carousel__controls .glass-carousel__play')
    await play.tap()
    if (vertical) {
      // Bypass Playwright's aria-disabled filter with an actual screen touch.
      const box=await arrows.last().boundingBox()
      await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
      assert.equal(await play.getAttribute('aria-label'),'暂停轮播')
    }
    await steps.first().and(page.locator('[aria-pressed=true]')).waitFor({timeout:8000})
    await play.tap()
    // Consumers can still opt into a circular swiper.
    await page.goto(origin+'/?component=carousel&example=glass-carousel-'+mode+'&loop',{waitUntil:'domcontentloaded'})
    await ready()
    await steps.first().tap()
    await page.waitForTimeout(720)
    await viewport.press(vertical?'ArrowUp':'ArrowLeft')
    await page.waitForTimeout(720)
    assert.equal(await selected(),6,'previous wraps at first with loop')
    if (vertical) assert.equal(await arrows.last().getAttribute('aria-disabled'),'false')
    await viewport.press(vertical?'ArrowDown':'ArrowRight')
    await page.waitForTimeout(720)
    assert.equal(await selected(),0,'next wraps at last with loop')
    assert.deepEqual(errors,[])
    console.log('PASS',mode,'5 sizes, cancelled touch, swipe both ways, limits and keyboard focus, autoplay wrap and optional loop')
    await page.close()
  }
} finally {
  writeFileSync(join(out,'carousel-fit.json'),JSON.stringify(report,null,2))
  await browser.close()
}
