// Run against the paired upstream demo and the isolated Pro H5 starter.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { join } from 'node:path'
const out=join(import.meta.dirname,'../artifacts/glass-controls')
const browser=await chromium.launch(process.env.GLASS_CHROME?{channel:'chrome'}:{})
try {
  for(const colorScheme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,colorScheme})
    page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 30000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const wait=ms=>page.waitForTimeout(ms)
    const session=await page.context().newCDPSession(page)
    const seen=[]
    await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT || 18780)+'/?demo=glass-slide-to-confirm-compact#slide-to-confirm',{waitUntil:'domcontentloaded'})
    for(const side of ['left','right','release']){
      if(side==='release'){
        await page.locator('#right').evaluate(el=>{
          const url=new URL(el.src)
          url.searchParams.set('releaseOnly','1')
          el.src=url.href
        })
      }
      const frame=page.frameLocator(side==='left'?'#left':'#right')
      const track=frame.locator(side==='release'?'#send-message[role=button][data-state]':'[data-glass-value][data-state]').first()
      const slider=side==='left' ? track.locator('input[type=range]') : track
      await track.waitFor()
      await wait(600)
      let rect=await track.boundingBox()
      assert.equal(rect.width,256)
      assert.equal(rect.height,96)
      const touch=(type,x)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:['touchEnd','touchCancel'].includes(type)?[]:[{x:rect.x+48+x,y:rect.y+48,id:1}]})
      const start=async x=>{
        await touch('touchStart',0)
        for(let i=1;i<=8;i++){await touch('touchMove',x*i/8);await wait(22)}
      }
      const shot=state=>page.screenshot({path:join(out,'slide-'+colorScheme+'-'+side+'-'+state+'.png'),clip:{x:rect.x-62,y:rect.y-72,width:380,height:240}})
      const state=()=>track.getAttribute('data-state')
      const atRest=()=>frame.locator('[data-state="idle"][data-glass-value="0"] [data-glass-slide="thumb"]').first().waitFor({state:'attached'})
      // The upstream hold advances by at most 1/30 s per animation frame.
      // A slow renderer needs enough wall time to deliver at least 27 frames.
      const until=async target=>frame.locator('[data-state="'+target+'"] [data-glass-slide="thumb"]').first().waitFor({state:'attached'})
      await track.evaluate(el=>{
        el.history=[]
        new MutationObserver(()=>el.history.push(el.dataset.state)).observe(el,{attributes:true,attributeFilter:['data-state']})
      })
      // A first contact cancels the periodic nudge on both sides. Compare
      // from settled rest, independent of each iframe's first paint time.
      await touch('touchStart',0)
      await touch('touchCancel')
      await wait(1050)
      await start(74)
      await wait(520)
      await shot('held')
      const metrics=await track.evaluate(el=>{
        const part=name=>el.querySelector('[data-glass-slide="'+name+'"]')
        const track=el.getBoundingClientRect(),thumb=part('thumb').getBoundingClientRect()
        const fill=part('fill')
        return [thumb.x-track.x,thumb.width,fill.offsetWidth,getComputedStyle(fill).backgroundColor,el.querySelector('canvas').width,getComputedStyle(fill).visibility,Number(getComputedStyle(fill).opacity)]
      })
      console.log(colorScheme,side,'held',metrics)
      assert.ok(metrics[0]>75 && metrics[0]<82 && metrics[4]>256)
      assert.deepEqual(metrics.slice(-2),['visible',1])
      seen.push(metrics)
      await touch('touchCancel')
      await atRest()
      assert.equal(await state(),'idle')
      assert.equal(await track.getAttribute('data-glass-value'),'0')
      await shot('rest')
      await start(36)
      await touch('touchEnd')
      await atRest()
      assert.equal(await state(),'idle')
      if(side==='release'){
        await start(162)
        await wait(500)
        assert.equal(await state(),'idle')
        await touch('touchCancel')
        await atRest()
        assert.equal(await state(),'idle')
        await track.press('Enter')
        const dialog=frame.locator('.mobile-confirm:visible')
        await dialog.waitFor()
        await dialog.getByText('返回检查',{exact:true}).tap()
        await dialog.waitFor({state:'hidden'})
        await wait(640)
        rect=await track.boundingBox()
        assert.equal(await track.getAttribute('aria-valuenow'),'0')
      }
      await start(162)
      if(side==='release') {
        await wait(450)
        assert.equal(await state(),'idle')
        assert.equal(await track.getAttribute('aria-valuenow'),'100')
      }
      await touch('touchEnd')
      await until('pending')
      await wait(540)
      await shot('pending')
      await until('success')
      await wait(710)
      await shot('success')
      await until('idle')
      await atRest()
      assert.equal(await track.getAttribute('data-glass-value'),'0')
      assert.deepEqual(await track.evaluate(el=>el.history),['pending','success','idle'])
      if(side!=='release'){
        await slider.focus()
        await page.keyboard.down('Space')
        await until('pending')
        await page.keyboard.up('Space')
        await until('success')
      }
      console.log('PASS',colorScheme,side)
    }
    assert.deepEqual(seen[0].slice(1),seen[1].slice(1))
    assert.deepEqual(seen[1].slice(1),seen[2].slice(1))
    assert.deepEqual(errors,[])
    await session.detach()
    await page.close()
  }
} finally { await browser.close() }
