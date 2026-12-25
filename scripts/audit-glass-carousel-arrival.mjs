// Run against the paired official / uni-app gallery. Hold only the visibility
// callback for the entering controls, so bundle load time does not skew the clock.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync,writeFileSync } from 'node:fs'
const out=join(import.meta.dirname,'../artifacts/glass-controls/carousel-focus')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
async function compare(mode,colorScheme) {
  const page=await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,colorScheme})
  const errors=[]
  page.on('pageerror',e=>{ errors.push(e.message); console.log('error',e.message.slice(0,200)) })
  page.setDefaultTimeout(45000)
  const key=mode+'-'+colorScheme
  try {
    await page.clock.install()
    await page.addInitScript(()=>{
      const native=window.IntersectionObserver
      const pending=new Map()
      window.releaseControls=()=>{ for(const fire of pending.values()) fire();pending.clear() }
      window.IntersectionObserver=class extends native {
        constructor(fn,opts) {
          super((list,o)=>{
            if (opts?.threshold===.6 && list.some(e=>e.isIntersecting && e.target.hasAttribute('data-glass-carousel-arriving')))
              pending.set(o,()=>fn(list,o))
            else fn(list,o)
          },opts)
        }
        disconnect(){ pending.delete(this);super.disconnect() }
      }
    })
    await page.goto('http://127.0.0.1:18780/?demo=glass-carousel-'+mode+'#carousel',{waitUntil:'domcontentloaded'})
    const sides=['#left','#right'].map(s=>page.frameLocator(s))
    const selectors=['[data-glass-carousel-controls]','.glass-carousel__controls,.glass-carousel__arrows']
    const rows=sides.map((s,i)=>s.locator(selectors[i]))
    await Promise.all(rows.map(r=>r.last().waitFor()))
    await page.waitForTimeout(800)
    const box=await page.locator('#left').boundingBox()
    const clip={x:box.x,y:box.y,width:844,height:560}
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+800))
    const phase=await page.evaluate(()=>performance.now()%16)
    await page.clock.runFor(32-phase)
    const sample=async ms=> {
      const data=await Promise.all(rows.map(r=>r.evaluateAll(nodes=>nodes.map(n=>{
        const a=n.querySelector('[data-glass-drop] [style*="opacity"]') ?? n.querySelector('[data-carousel-bud] svg')
        const original=n.querySelector('[data-carousel-bud] > [data-glass-lens]')
        return {original:original?+getComputedStyle(original).opacity:null,moving:n.hasAttribute('data-glass-carousel-arriving'),translate:n.style.translate,
          opacity:+getComputedStyle(n).opacity,icon:a?+getComputedStyle(a).opacity:null}
      }))))
      console.log(key,ms,JSON.stringify(data))
      if ([160,320,416,496,640,1920].includes(ms)) await page.screenshot({clip,path:join(out,key+'-'+ms+'.png')})
      return {ms,data}
    }
    const measurements=[await sample(0)]
    await Promise.all(rows.map(r=>r.first().evaluate(()=>window.releaseControls())))
    let now=0
    for(const ms of [16,80,160,240,320,416,496,560,640,960,1280,1920]){
      await page.clock.runFor(ms-now)
      now=ms
      measurements.push(await sample(ms))
    }
    writeFileSync(join(out,key+'-arrival.json'),JSON.stringify(measurements,null,2))
    assert.deepEqual(errors,[])
    assert.ok(measurements.find(r=>r.ms===640).data[1].every(n=>n.icon>0 && n.icon<1))
    for(const {ms,data} of measurements) {
      for(let i=0;i<data[0].length;i++) {
        const a=data[0][i], b=data[1][i]
        assert.equal(b.translate,a.translate,key+' '+ms+' position')
        assert.ok(Math.abs(b.opacity-a.opacity)<.002,key+' '+ms+' opacity')
        if (ms>0 && ms<1280) {
          assert.equal(b.original,0,key+' shows a single lens')
          assert.ok(a.icon!==null && b.icon!==null && Math.abs(a.icon-b.icon)<.005,key+' '+ms+' icon')
        }
      }
      for(const side of data) {
        assert.equal(side.length,mode==='vertical'?2:1)
        for(const item of side){
          if(ms<640) assert.ok(item.moving)
          if(item.original!==null) assert.equal(item.original,0,'only the merged lens paints during entry')
          if(ms===1920) { assert.ok(!item.moving);assert.equal(item.opacity,1);assert.equal(item.translate,'') }
        }
      }
    }
  } finally { await page.close() }
}
// Touch the moving control before the two lenses finish separating.
// The interrupt may move the target between press and release.
async function interrupt(mode) {
  const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(80000)
  try {
    await page.clock.install()
    await page.addInitScript(()=>{
      const native=window.IntersectionObserver
      window.IntersectionObserver=class extends native {
        constructor(fn,opts) {
          super((list,o)=>{
            if (opts?.threshold===.6 && list.some(e=>e.isIntersecting && e.target.classList.contains('glass-carousel__controls')))
              window.releasePager=()=>fn(list,o)
            else fn(list,o)
          },opts)
        }
      }
    })
    await page.goto('http://127.0.0.1:18774/?component=carousel&example=glass-carousel-'+mode,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>typeof window.releasePager==='function')
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+750))
    const row=page.locator('.glass-carousel__controls')
    await page.evaluate(()=>{
      // The app's orientation button owns focus when the vertical pager
      // appears. Reproduce the blur that happens before the next focusin.
      document.body.tabIndex=-1
      document.body.focus({preventScroll:true})
      window.releasePager()
    })
    await page.clock.runFor(160)
    const tab=row.getByRole('tab').nth(3)
    let box=await tab.boundingBox()
    if(process.argv.includes('--hold')) {
      const cdp=await page.context().newCDPSession(page)
      const x=box.x+box.width/2,y=box.y+box.height/2
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
      await page.clock.runFor(288)
      assert.deepEqual(await tab.boundingBox(),box,'held tab must not move away from the finger')
      await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
      await page.clock.runFor(48)
      await cdp.detach()
      assert.equal(await row.getByRole('tab').nth(1).getAttribute('aria-selected'),'true','cancel must keep the original selection')
      const resumed=await tab.boundingBox()
      assert.ok(resumed.y<box.y,'rise resumes after cancellation')
      box=resumed
    }
    assert.ok(await row.evaluate(el=>el.hasAttribute('data-glass-carousel-arriving') && el.style.translate!==''))
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
    await page.clock.runFor(160)
    assert.equal(await tab.getAttribute('aria-selected'),'true','touch during entrance must select the correct slide')
    await page.clock.runFor(1600)
    assert.equal(await tab.getAttribute('aria-selected'),'true')
    assert.ok(await row.evaluate(el=>!el.hasAttribute('data-glass-carousel-arriving') &&
      !el.querySelector('[data-carousel-bud]') && !el.style.translate && !el.style.opacity))
    assert.deepEqual(errors,[])
    console.log('PASS',mode,process.argv.includes('--hold')?'hold at 160ms, cancel, move and retry':'touch at 160ms','selected slide four and left no hidden controls')
  } finally { await page.close() }
}
try {
  if (process.argv.includes('--interrupt')) {
    for(const mode of ['basic','vertical']) await interrupt(mode)
  } else for(const mode of process.argv[2]?[process.argv[2]]:['basic','vertical'])
    for(const theme of process.argv[3]?[process.argv[3]]:['light','dark']) await compare(mode,theme)
} finally { await browser.close() }
