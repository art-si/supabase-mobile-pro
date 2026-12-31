// Compare a React preview with Uni H5 under the same animation clock.
// Both preview servers must already be running. Browser touch is exercised in audit-mobile-glass.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'

const out = join(import.meta.dirname, '../artifacts/glass-controls/tabs-motion')
mkdirSync(out,{recursive:true})
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const rows = []
const errors = []
async function compare(colorScheme, variant) {
  const key = colorScheme + '-' + variant
  const page = await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,colorScheme})
  page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 60000)
  page.on('pageerror',e=>errors.push(e.message))
  try {
    await page.clock.install()
    await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT||18780)+'/#tabs',{waitUntil:'domcontentloaded'})
    if (variant !== 'basic') await page.selectOption('#demo','glass-tabs-'+variant)
    const left = page.frameLocator('#left')
    const right = page.frameLocator('#right')
    if (variant !== 'basic') await right.locator('.paired.glass-tabs-'+variant).waitFor()
    const groups = [left.locator('[role=radiogroup]').first(),right.locator('.mobile-segmented').first()]
    await Promise.all(groups.map(h=>h.waitFor()))
    // The hybrid track paints its own background. A second, raised lens
    // moves on top of it. An opaque track must never count as a moving lens.
    await Promise.all(groups.map(h=>h.locator(':scope > canvas').nth(1).waitFor({state:'attached'})))
    await page.waitForTimeout(1100)
    const advance = ms=>page.clock.runFor(ms)
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+30000))
    await advance(720)
    const options = groups.map((h,i)=>h.locator(i ? ':scope > [aria-pressed]' : '[role=radio]'))
    const length = await options[0].count()
    const selected = items=>items.evaluateAll(list=>list.findIndex(el=>el.matches('[aria-pressed=true],[aria-checked=true]')))
    const initial = await selected(options[0])
    const next = (initial+1)%length
    const event = (type,index)=>Promise.all(options.map(items=>items.nth(index).evaluate((el,type)=>{
      const rect = el.getBoundingClientRect()
      const props = {bubbles:true, cancelable:true, pointerId:7, pointerType:'touch', isPrimary:true,
        buttons:type==='pointerup'||type==='pointercancel'?0:1, clientX:rect.left+rect.width/2, clientY:rect.top+rect.height/2}
      el.dispatchEvent(new PointerEvent(type,props))
    },type)))
    async function sample(name, ms, expected, capture = true) {
      await advance(ms)
      const pair = await Promise.all(groups.map(h=>h.evaluate(el=>{
        const layers=el.querySelectorAll(':scope > canvas')
        const [track,c]=layers
        if(layers.length!==2 || getComputedStyle(c).zIndex!=='30') throw Error('Missing hybrid track or raised lens')
        const data=c.getContext('2d').getImageData(0,0,c.width||1,c.height||1).data
        const base=track.getContext('2d').getImageData(0,0,track.width,track.height).data
        let surfacePixels=0, x0=track.width, x1=-1, y0=track.height, y1=-1
        for(let j=3;j<base.length;j+=4) if(base[j]) {
          const p=(j-3)/4, x=p%track.width, y=Math.floor(p/track.width)
          x0=Math.min(x0,x); x1=Math.max(x1,x)
          y0=Math.min(y0,y); y1=Math.max(y1,y)
          surfacePixels++
        }
        let l=c.width, r=-1, t=c.height, b=-1, count=0
        for(let j=3;j<data.length;j+=4) if(data[j]>120) {
          const x=(j-3)/4%c.width, y=Math.floor((j-3)/4/c.width)
          l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);count++
        }
        const moving=el.hasAttribute('data-glass-moving')
        return {moving,travel:el.hasAttribute('data-glass-traveling'),count,surfacePixels,
          // The two canvases reserve different transparent padding for the
          // lens. Compare the actual painted bounds in the control's space.
          surface:[x0+track.offsetLeft,y0+track.offsetTop,x1+track.offsetLeft,y1+track.offsetTop],
          buffer:[track.width,track.height],
          edges:count ? [l+c.offsetLeft,r+c.offsetLeft,t+c.offsetTop,b+c.offsetTop] : [],
          size:[el.offsetWidth,el.offsetHeight]}
      })))
      const states = await Promise.all(options.map(selected))
      const [a,b]=pair
      const delta=a.edges.length===b.edges.length ? Math.max(0,...a.edges.map((x,i)=>Math.abs(x-b.edges[i]))) : Infinity
      const row={key,name,states,pair,delta,capture}
      rows.push(row)
      if (capture) {
        const urls=[]
        for (const [i,h] of groups.entries()) {
          if(name==='key') await options[i].nth(expected).focus()
          const box=await h.boundingBox()
          const clip={x:Math.floor(box.x)-20,y:Math.floor(box.y)-20,width:Math.round(box.width)+40,height:Math.round(box.height)+56}
          const png=await page.screenshot({path:join(out,[key,name,i].join('-')+'.png'),clip})
          urls.push('data:image/png;base64,'+png.toString('base64'))
        }
        row.pixels = await page.evaluate(async urls=>{
          const [first,second]=await Promise.all(urls.map(async url=>{
            const image=new Image()
            image.src=url
            await image.decode()
            const canvas=document.createElement('canvas')
            canvas.width=image.width
            canvas.height=image.height
            const ctx=canvas.getContext('2d')
            ctx.drawImage(image,0,0)
            return ctx.getImageData(0,0,image.width,image.height)
          }))
          if(first.width!==second.width || first.height!==second.height) throw Error('capture dimensions differ')
          let changed=0,painted=0,max=0,sum=0
          for(let i=0;i<first.data.length;i+=4){
            if(!first.data[i+3] && !second.data[i+3])continue
            painted++
            let diff=0
            for(let c=0;c<4;c++){
              const delta=Math.abs(first.data[i+c]-second.data[i+c])
              diff=Math.max(diff,delta)
              sum+=delta
            }
            max=Math.max(diff,max)
            if(diff>2)changed++
          }
          return {changed,painted,max,mean:sum/(painted*4)}
        },urls)
      }
      const detail=JSON.stringify(row)
      assert.deepEqual(states,[expected,expected],detail)
      assert.deepEqual(a.size,b.size,detail)
      assert.deepEqual(a.surface,b.surface,detail)
      assert.equal(a.surfacePixels,b.surfacePixels,detail)
      assert.ok(a.surfacePixels>0 && b.surfacePixels>0,detail)
      assert.equal(a.moving,b.moving,detail)
      assert.equal(a.travel,b.travel,detail)
      assert.ok(delta<=1,detail)
      if (['hold','drag','slide'].includes(name)) assert.ok(a.count>10 && b.count>10,detail)
      if (['rest','cancelled','settled','key'].includes(name)) assert.ok(!a.moving && !b.moving,detail)
    }
    await sample('rest',160,initial)
    await event('pointerdown',next)
    await sample('delay',80,initial,false)
    await sample('bud',112,initial)
    await sample('hold',400,initial)
    await event('pointercancel',next)
    await sample('retract',96,initial)
    await sample('cancelled',1008,initial,false)
    await event('pointerdown',initial)
    await sample('press',320,initial)
    await event('pointermove',next)
    await sample('drag',224,initial)
    await event('pointerup',next)
    await sample('settled',1440,next)
    const tap = async index=>{
      await event('pointerdown',index)
      await advance(32)
      await event('pointerup',index)
      await Promise.all(options.map(items=>items.nth(index).evaluate(el=>el.click())))
    }
    await tap(initial)
    await sample('slide',80,initial)
    await tap(next)
    await sample('reverse',96,next)
    await sample('land',1504,next,false)
    for(const items of options) {
      await items.nth(next).focus()
      assert.ok(await items.nth(next).evaluate(el=>document.activeElement===el))
      await page.keyboard.press(variant==='vertical'?'ArrowDown':'ArrowRight')
      await advance(64)
    }
    await sample('key',224,(next+1)%length)
    console.log('PASS', key)
  } finally {await page.close()}
}
try {
  for (const theme of ['light','dark']) for(const variant of ['basic','vertical','icons']) {
    try { await compare(theme,variant) }
    catch(e) { console.error(theme,variant,e.message.slice(0,650));process.exitCode=1 }
  }
  assert.deepEqual(errors,[])
} finally {
  writeFileSync(join(out,'frames.json'),JSON.stringify(rows,null,2))
  await browser.close()
}
