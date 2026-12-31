// Inspect the actual WaveRenderer frames for each of the five official directions.
// Run through the local React + Pro H5 paired preview, with a single mobile page.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const out = process.env.GLASS_AUDIT_DIR || 'artifacts/glass-controls/wave-origin'
mkdirSync(out, {recursive:true})
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const samples = []
const errors = []
const timeout = Number(process.env.GLASS_TIMEOUT) || 60000
const reference = 'http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780)
async function compare(colorScheme) {
  const page = await browser.newPage({ viewport:{width:1040,height:1000}, hasTouch:true,
    serviceWorkers:'block', colorScheme, reducedMotion:'no-preference' })
  page.setDefaultTimeout(timeout)
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'
    ? route.continue() : route.abort())
  await page.addInitScript(()=>{
    const p = window.WebGL2RenderingContext?.prototype
    if (!p) return
    const locations = new WeakSet()
    const get = p.getUniformLocation, set = p.uniform1fv
    p.getUniformLocation = function(program,name) {
      const loc = get.call(this,program,name)
      if (loc && (name==='uF' || name==='uF[0]')) locations.add(loc)
      return loc
    }
    p.uniform1fv = function(loc,values,...rest) {
      const result = set.call(this,loc,values,...rest)
      const trace = window.waveFrames
      // WaveRenderer's uF is an array of values expressed in the virtual
      // phone coordinate space. Undo the flipped CSS transform of top/right.
      if (trace && locations.has(loc) && this.canvas.parentNode===document.body &&
          values[8]>0 && values[9]>0 && values[3]>0) {
        const transform = getComputedStyle(this.canvas).transform
        const flip = transform==='none' ? new DOMMatrix() : new DOMMatrix(transform)
        const point = (value,size,extent,sign) => (sign<0 ? 1-value/size : value/size)*extent
        trace.push({ x:point(values[0],values[8],innerWidth,flip.a),
          y:point(values[1],values[9],innerHeight,flip.d),
          time:values[5],radius:values[3],ring:!!values[15],launched:!!values[17] })
      }
      return result
    }
  })
  await page.goto(reference+'/?demo=glass-sweep-options#sweep',{waitUntil:'domcontentloaded'})
  for (const side of ['left','right']) {
    const frame = page.frameLocator('#'+side)
    const body = frame.locator('body')
    await frame.getByText('Page one',{exact:true}).first().waitFor()
    assert.equal(await body.evaluate(()=>matchMedia('(prefers-color-scheme: dark)').matches),colorScheme==='dark')
    for (const [index,label] of ['Top','Bottom','Left','Right','Button'].entries()) {
      const direction = frame.getByText(label,{exact:true}).first()
      await direction.tap()
      const play = frame.getByText(index%2?'Play it back':'Play',{exact:true}).first()
      await play.waitFor()
      const expected = await play.evaluate((el,label)=>{
        const rect = (el.closest('button,uni-button,[role="button"]')||el).getBoundingClientRect()
        window.waveFrames = []
        return {x:label==='Left'?0:label==='Right'?innerWidth:label==='Button'?rect.left+rect.width/2:innerWidth/2,
          y:label==='Top'?0:label==='Bottom'?innerHeight:label==='Button'?rect.top+rect.height/2:innerHeight/2}
      },label)
      await play.tap()
      await frame.getByText(index%2?'Page one':'Page two',{exact:true}).first().waitFor()
      await frame.locator('html[data-sweep], [data-sweep-kept], body > canvas:visible').first()
        .waitFor({state:'detached'})
      const frames = await body.evaluate(()=>window.waveFrames)
      const sample = {colorScheme,side,label,expected,frames}
      samples.push(sample)
      assert.ok(frames.length>0,side+' '+label+' missing WebGL2 wave frames')
      const start = frames[0]
      assert.ok(Math.hypot(start.x-expected.x,start.y-expected.y)<=1,
        side+' '+label+' '+JSON.stringify({start,expected}))
      if(side==='right'){
        const official = samples.find(row=>row.colorScheme===colorScheme&&row.side==='left'&&row.label===label).frames[0]
        assert.ok(Math.hypot(official.x-start.x,official.y-start.y)<=0.5,'Different '+label+' origins')
        assert.equal(start.ring,official.ring)
      }
      console.log('PASS',colorScheme,side,label,frames.length,start.x,start.y)
    }
  }
  await page.close()
}
try {
  for (const theme of ['light','dark']) await compare(theme)
  assert.deepEqual(errors,[])
} finally {
  writeFileSync(join(out,'frames.json'),JSON.stringify({samples,errors},null,2))
  await browser.close()
}
