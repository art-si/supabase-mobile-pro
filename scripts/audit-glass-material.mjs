// Live H5 tests. Run both local preview servers before this audit.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
const output=join(import.meta.dirname,'../artifacts/glass-controls/material')
mkdirSync(output,{recursive:true})
const browser=await chromium.launch(process.env.GLASS_CHROME?{channel:'chrome'}:{})
const results=[]
try {
  for (const colorScheme of ['light','dark']) {
    const page=await browser.newPage({viewport:{width:1040,height:1000},colorScheme,hasTouch:true,reducedMotion:'reduce'})
    const errors=[]
    page.setDefaultTimeout(65000)
    page.on('pageerror',e=>errors.push(e.message))
    // Observe the text actually submitted to the lens texture, not the DOM fallback.
    await page.addInitScript(()=>{
      window.badgeInk=[]
      window.staticBadges={}
      const proto=CanvasRenderingContext2D.prototype
      const paint=proto.fillText
      proto.fillText=function(...args) {
        if (['Open','Sale','Soon','Beta','Pro','New'].includes(args[0]) && this.textAlign==='center') {
          window.staticBadges[args[0]]=[args[1],args[2]]
        }
        if (args[0]==='Open') {
          window.badgeInk.push([this.textAlign,args[1],args[2]])
          if (window.badgeInk.length>150) window.badgeInk.shift()
        }
        return paint.apply(this,args)
      }
    })
    await page.goto('http://127.0.0.1:18780/',{waitUntil:'domcontentloaded'})
    const left=page.frameLocator('#left'), right=page.frameLocator('#right')
    const a=await page.locator('#left').boundingBox(), b=await page.locator('#right').boundingBox()
    async function shot(name) {
      await page.screenshot({path:join(output,colorScheme+'-'+name+'.png'),
        clip:{x:a.x,y:a.y,width:b.x+b.width-a.x,height:Math.min(a.height,740)}})
    }
    await page.selectOption('#choose','badge')
    await page.selectOption('#demo','glass-badge-palette')
    const badges=[left.locator('#root [data-glass-host] > canvas'),right.locator('.glass-badge > canvas')]
    const ink=canvas=>canvas.evaluate(c=>c.ownerDocument.defaultView.badgeInk.at(-1))
    const pixels=canvas=>canvas.evaluate(c=>c.toDataURL())
    const first=badges.map(nodes=>nodes.first())
    for(const nodes of badges) await nodes.nth(5).waitFor()
    await page.waitForTimeout(1100)
    const still=await Promise.all(first.map(pixels))
    await page.waitForTimeout(300)
    for(const [i,c] of first.entries()) {
      assert.deepEqual(await ink(c),['center',32,11.5])
      const centers=await c.evaluate(el=>el.ownerDocument.defaultView.staticBadges)
      assert.deepEqual(Object.keys(centers).sort(),['Beta','New','Open','Pro','Sale','Soon'])
      for(const point of Object.values(centers)) assert.deepEqual(point,[32,11.5])
      assert.equal((await pixels(c))===still[i],true,'stationary paint moved')
    }
    await shot('centered')
    await page.emulateMedia({reducedMotion:'no-preference'})
    // Both renderers receive a pointer event when the preference changes.
    await page.mouse.move(a.x+66,a.y+172)
    await page.mouse.move(b.x+66,b.y+172,{steps:8})
    await page.waitForTimeout(550)
    const moving=await Promise.all(first.map(pixels))
    await page.waitForTimeout(420)
    for(const [i,c] of first.entries()) {
      assert.equal((await ink(c))[0],'left')
      assert.equal((await pixels(c))!==moving[i],true,'badge must scroll')
    }
    await shot('scrolling')
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.waitForTimeout(950)
    assert.deepEqual(await ink(first[1]),['center',32,11.5])
    await shot('stopped')
    // A contrast request has priority over the static badge renderer.
    const labels=right.locator('.glass-badge__label')
    await labels.evaluateAll(nodes=>{
      const w=nodes[0].ownerDocument.defaultView
      w.blankFrames=[]
      function sample(){
        for (const el of nodes) {
          if (getComputedStyle(el).opacity==='0' && !el.parentElement.querySelector('canvas')?.width) {
            w.blankFrames.push(el.textContent)
          }
        }
        w.badgeFrame=requestAnimationFrame(sample)
      }
      sample()
    })
    await page.emulateMedia({reducedMotion:'reduce',forcedColors:'active'})
    await badges[1].first().waitFor({state:'detached'})
    await page.waitForTimeout(650)
    const forced=await right.locator('.glass-badge__label').evaluateAll(labels=>labels.map(el=>{
      const s=getComputedStyle(el)
      return [s.opacity,s.visibility,el.parentElement.hasAttribute('data-glass-moving'),el.parentElement.querySelectorAll('canvas').length]
    }))
    console.log('forced',colorScheme,JSON.stringify(forced))
    await shot('forced')
    assert.equal(forced.length,6)
    for (const row of forced) assert.deepEqual(row,['1','visible',false,0])
    await page.emulateMedia({reducedMotion:'reduce',forcedColors:'none'})
    await badges[1].nth(5).waitFor()
    await page.waitForTimeout(550)
    assert.deepEqual(await ink(first[1]),['center',32,11.5])
    const blank=await labels.first().evaluate(el=>{
      const w=el.ownerDocument.defaultView
      cancelAnimationFrame(w.badgeFrame)
      return w.blankFrames
    })
    assert.deepEqual(blank,[])
    console.log('PASS',colorScheme,'6 badges / side, stationary centre, resume, stop and forced colours, no blank frames')
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.selectOption('#choose','button')
    await page.selectOption('#demo','glass-button-props')
    const samples=right.locator('.kit-props .mobile-action')
    const clear=samples.first().locator('canvas')
    const peer=samples.nth(1)
    await clear.waitFor()
    await page.mouse.move(0,0)
    await page.waitForTimeout(1500)
    const rim=()=>clear.evaluate(c=>{
      const host=c.parentElement.getBoundingClientRect(), box=c.getBoundingClientRect()
      const x=Math.floor((host.right-8-box.x)*c.width/box.width)
      const y=Math.floor((host.y+host.height/2-10-box.y)*c.height/box.height)
      const d=c.getContext('2d').getImageData(x,y,8,20).data
      let red=0,blue=0
      for(let i=0;i<d.length;i+=4){red+=d[i];blue+=d[i+2]}
      return [red/160,blue/160]
    })
    // MIRROR.fade takes 600ms, and the engine defers picture reads when busy.
    async function settled(){
      let last, same=0
      for(let i=0;i<50;i++){
        await page.waitForTimeout(180)
        const next=await pixels(clear)
        same=last===next?same+1:0
        if(i>=7&&same>=3)return next
        last=next
      }
      assert.fail('moving highlight never settled')
    }
    await settled()
    const initial=await rim()
    await shot('blue')
    const replace=async color=>{
      await peer.evaluate((el,x)=>el.style.setProperty('background-color',x,'important'),color)
      await settled()
      return rim()
    }
    const red=await replace('rgb(255 0 0)')
    await shot('red')
    assert.ok(red[0]>initial[0]+1&&red[1]<initial[1]-1,'same-row pigment should reach the rim')
    const keep=await settled()
    await peer.evaluate(el=>{
      const child=document.createElement('span')
      child.textContent='Unrelated label'
      child.style.cssText='position:absolute;inset:0;color:lime'
      el.append(child)
      el.style.setProperty('background-image','linear-gradient(lime,lime)','important')
    })
    const changed=await settled()
    console.log(colorScheme,'rim samples',initial,red,await rim())
    const diff=await clear.evaluate(async (c,[before,after])=>{
      const frames=await Promise.all([before,after].map(async data=>{
        const image=new Image()
        image.src=data
        await image.decode()
        const copy=document.createElement('canvas')
        copy.width=image.width
        copy.height=image.height
        const ctx=copy.getContext('2d')
        ctx.drawImage(image,0,0)
        return ctx.getImageData(0,0,image.width,image.height).data
      }))
      const [a,b]=frames
      let count=0,max=0,green=0
      for(let i=0;i<a.length;i++){
        const d=Math.abs(a[i]-b[i])
        if(d)count++
        max=Math.max(max,d)
        if(i%4===1)green=Math.max(green,b[i]-a[i])
      }
      return {count,max,green}
    },[keep,changed])
    console.log('solid pigment versus added label and gradient',diff)
    assert.equal(diff.count,0,'sibling label or image affected the isolated lens')
    await peer.evaluate(el=>el.setAttribute('data-glass-skip',''))
    await settled()
    const skip=await rim()
    assert.ok(skip[0]<red[0]-1,'skipped tint remained')
    await peer.evaluate(el=>el.removeAttribute('data-glass-skip'))
    await settled()
    const restored=await rim()
    assert.ok(restored[0]>skip[0]+1,'failed to recover tint')
    await peer.evaluate(el=>el.remove())
    await settled()
    const removed=await rim()
    assert.notDeepEqual(removed,restored,'old tint remains after the peer was removed')
    await shot('removed')
    assert.deepEqual(errors,[])
    results.push({colorScheme,initial,red,skip,restored,removed})
    console.log('PASS',colorScheme,'colour only, ignore text and images, skip, restore, remove',JSON.stringify(results.at(-1)))
    await page.close()
  }
} finally {
  writeFileSync(join(output,'results.json'),JSON.stringify(results,null,2))
  await browser.close()
}
