// Run against the official React reference and the Pro H5 fixture.
// Playwright's clock controls rAF but not CSS transitions. Seek both timelines
// or React will unmount the outgoing tile before the spring has settled.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const output = join(import.meta.dirname,'../artifacts/glass-controls/fold-flow/paired')
mkdirSync(output,{recursive:true})
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const times = [16,48,96,160,224,320,400,512,624,768,960,1200]
function traceGlow() {
  const gl = WebGL2RenderingContext.prototype
  const location = gl.getUniformLocation
  const uniform = gl.uniform4f
  const glow = new WeakSet()
  window.lights = []
  window.glowProbe = { locations:0, sends:0, contexts:0 }
  gl.getUniformLocation = function(program,name) {
    const p = location.call(this,program,name)
    if (name === 'uGlow') {
      window.glowProbe.locations++
      if (p) {
        glow.add(p)
        window.glowProbe.contexts++
      }
    }
    return p
  }
  gl.uniform4f = function(p,x,y,r,a) {
    if (glow.has(p)) {
      window.glowProbe.sends++
      if (a > 0) window.lights.push([x,y,r,a])
    }
    return uniform.call(this,p,x,y,r,a)
  }
}

function measure(els) {
  const list = els.map(el => {
    const button = el.querySelector('button,[role=button]')
    const panel = el.querySelector('[data-glass-accordion-panel]')
    const {x,y,width,height} = el.getBoundingClientRect()
    const title = button.querySelector('uni-text') || button
    const style = getComputedStyle(title)
    const body = panel?.firstElementChild
    return {
      bounds:[x,y,width,height], open:button.getAttribute('aria-expanded')==='true',
      filter:getComputedStyle(el).filter, opacity:getComputedStyle(button).opacity,
      color:style.color, weight:style.fontWeight,
      body:body && getComputedStyle(body).color,
      connected:!!panel?.id && panel.id===button.getAttribute('aria-controls') &&
        panel.getAttribute('aria-labelledby')===button.id && panel.getAttribute('role')==='region',
    }
  })
  const controls = Array.from(document.querySelectorAll('[data-glass-accordion-control]'),el=>{
    const {x,y,width,height} = el.getBoundingClientRect()
    let opacity=1
    for(let p=el;p;p=p.parentElement) opacity*=Number(getComputedStyle(p).opacity)
    return {x,y,width,height,opacity}
  })
  return {list,controls,lights:window.lights.splice(0),probe:{...window.glowProbe}}
}

async function run(theme,variant) {
  const page = await browser.newPage({viewport:{width:1040,height:1000},colorScheme:theme,hasTouch:true})
  const errors = []
  page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT)||90000)
  page.on('pageerror',e=>errors.push(e.message))
  const id = theme+'-'+variant
  try {
    await page.addInitScript(traceGlow)
    await page.clock.install()
    await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT||18780)+'/?demo=glass-accordion-'+variant+'#accordion',{waitUntil:'domcontentloaded'})
    const items = ['#left','#right'].map(frame=>page.frameLocator(frame).locator('[data-glass-accordion-item]'))
    await Promise.all(items.map(l=>l.nth(2).locator('canvas').first().waitFor()))
    // The surfaces may be mounted before either renderer has linked its
    // shaders. Pause time only once the two items we will tap have painted.
    await Promise.all(items.map((l,i)=>l.nth(1).and(page.frameLocator(i?'#right':'#left')
      .locator(i?'[data-glass-paint]':'[data-glass-ready]')).waitFor()))
    await page.waitForTimeout(500)
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+30000))
    await page.clock.runFor(1100)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Animation.enable')
    await cdp.send('Animation.setPlaybackRate',{playbackRate:0})
    const left = await page.locator('#left').boundingBox()
    const right = await page.locator('#right').boundingBox()
    const clip = {x:left.x,y:left.y,width:right.x+right.width-left.x,height:560}
    const capture = () => Promise.all(items.map(l=>l.evaluateAll(measure)))
    const frames = {0:await capture()}
    for (const l of items) {
      const rect = await l.nth(1).locator('button,[role=button]').first().boundingBox()
      await page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2)
    }
    let last = 0
    for (const ms of times) {
      await page.clock.runFor(ms-last)
      last = ms
      await Promise.all(items.map(l=>l.first().evaluate((item,time)=>{
        // Include the arrows and Close, which are siblings of the list.
        for(const a of item.ownerDocument.getAnimations()) if(a instanceof CSSTransition) a.currentTime=time
      },ms)))
      frames[ms] = await capture()
      await page.screenshot({path:join(output,id+'-'+ms+'.png'),clip})
    }
    writeFileSync(join(output,id+'.json'),JSON.stringify(frames,null,2))
    let maxDelta=0, draws=0
    for (const ms of times) {
      const [a,b] = frames[ms]
      assert.equal(a.list.length,variant==='tiles'?4:5)
      assert.equal(a.list.length,b.list.length)
      if (variant === 'basic') {
        for (const [i,button] of a.controls.entries()) {
          const other = b.controls[i]
          assert.equal(button.opacity,other.opacity,'control opacity at '+ms)
          for (const key of ['x','y','width','height']) {
            maxDelta=Math.max(maxDelta,Math.abs(button[key]-other[key]))
          }
        }
      }
      if (variant === 'basic' && ms===1200) {
        for (const frame of [a,b]) {
          assert.equal(frame.controls.length,3)
          assert.ok(frame.controls.every(c=>c.opacity===1 && c.width===36 && c.height===36))
        }
      }
      for(const [i,row] of a.list.entries()) {
        const other = b.list[i]
        assert.equal(row.open,i===1)
        assert.equal(other.open,row.open)
        assert.equal(other.filter,'none','never flash the contents')
        if (variant==='tiles') assert.equal(other.opacity,row.opacity,'tile trigger opacity at '+ms)
        assert.equal(other.color,row.color)
        assert.equal(other.weight,row.weight)
        if(row.open) {
          assert.ok(other.connected && row.connected)
          assert.equal(other.body,row.body)
        }
        for (let k=0;k<4;k++) maxDelta=Math.max(maxDelta,Math.abs(row.bounds[k]-other.bounds[k]))
      }
      // In 4.0.5 lightGlass() runs, but non-swelling GlassLayer sets flash=0.
      // Verify active shader probes on both sides before comparing the vectors.
      for (const {probe} of [a,b]) assert.ok(probe.contexts>0 && probe.sends>0,id+' missing shader at '+ms)
      assert.equal(a.lights.length,0,id+' expected an unlit reference surface at '+ms)
      assert.deepEqual(b.lights,a.lights,id+' uGlow at '+ms)
      draws+=a.lights.length
    }
    assert.ok(maxDelta<=1/32,id+' geometry delta '+maxDelta)
    assert.deepEqual(errors,[])
    console.log('PASS',id,times.length,'samples,',draws,'matching glow vectors, max position/size difference',maxDelta)
  } finally {
    await page.close()
  }
}
async function checkKeyboard(reducedMotion) {
  const page = await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,reducedMotion})
  page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT)||90000)
  try {
    await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT||18780)+'/?demo=glass-accordion-basic#accordion',{waitUntil:'domcontentloaded'})
    for(const side of ['#left','#right']) {
      const item = page.frameLocator(side).locator('[data-glass-accordion-item]').nth(1)
      const heading = item.locator('button,[role=button]').first()
      await heading.waitFor()
      if(side==='#right' && reducedMotion!=='reduce') await item.locator('canvas').first().waitFor()
      await heading.focus()
      await page.keyboard.press('Enter')
      await page.waitForTimeout(950)
      assert.equal(await heading.getAttribute('aria-expanded'),'true')
      assert.ok(await item.locator('[role=region]').evaluate(el=>el===document.activeElement),side+' content focus')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(950)
      assert.equal(await heading.getAttribute('aria-expanded'),'false')
      assert.ok(await heading.evaluate(el=>el===document.activeElement),side+' restored focus')
      // A step that just reached an end stays focused, even though disabled.
      const fold = page.frameLocator(side)
      const controls = fold.locator('[data-glass-accordion-control]')
      for (const [index,edge] of [[0,0],[1,4]]) {
        await heading.focus()
        await page.keyboard.press('Enter')
        const control=controls.nth(index)
        await control.focus()
        for(let i=0;i<Math.abs(edge-1);i++) await page.keyboard.press('Enter')
        await page.waitForTimeout(950)
        const edgeHeading=fold.locator('[data-glass-accordion-item]').nth(edge).locator('button,[role=button]').first()
        assert.equal(await edgeHeading.getAttribute('aria-expanded'),'true')
        assert.equal(await control.getAttribute('aria-disabled'),'true')
        assert.ok(await control.evaluate(el=>el===document.activeElement),side+' first/last focus')
        await page.keyboard.press('Space')
        assert.equal(await edgeHeading.getAttribute('aria-expanded'),'true')
        await controls.last().click()
        await page.waitForTimeout(950)
      }
    }
    console.log('PASS',reducedMotion,'both sides Enter, settled focus, Escape, restored trigger')
  } finally {
    await page.close()
  }
}
try {
  for(const motion of ['no-preference','reduce']) await checkKeyboard(motion)
  for (const theme of ['light','dark']) for(const variant of ['basic','tiles']) {
    try { await run(theme,variant) }
    catch(error) { console.error('FAIL',theme,variant,error.message.slice(0,700));process.exitCode=1 }
  }
} finally { await browser.close() }
