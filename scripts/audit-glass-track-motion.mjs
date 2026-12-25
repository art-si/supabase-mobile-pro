// Both iframes receive the same pointer coordinates at the same phase of
// the browser animation clock. Do not use this run to measure device FPS.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'

// --taps isolates the switch from long-press tests. Include a tap shorter
// than one frame and a second tap while the lens is still travelling.
const colors = process.argv.includes('--colors')
const taps = colors || process.argv.includes('--taps')
const variants = ['switch-blue','switch-green','switch-orange','switch-pink']
const output = join(import.meta.dirname,'../artifacts/glass-controls',
  colors ? 'switch-color-taps' : taps ? 'switch-taps' : 'track-motion')
mkdirSync(output,{recursive:true})
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const records = []
async function sample(component, colorScheme, reducedMotion) {
  const reduced = reducedMotion === 'reduce'
  const check = component.startsWith('checkbox')
  const example = colors ? '?demo=switch-colors#switch' : '#' + (check ? 'checkbox' : component)
  const index = colors ? variants.indexOf(component) : component === 'checkbox-circle' ? 1 : 0
  const keyFor = (phase, ms) => [component,colorScheme,phase,ms,...(reduced ? ['reduced'] : [])].join('-')
  const page = await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,colorScheme,reducedMotion})
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.install()
  await page.goto('http://127.0.0.1:18780/'+example,{waitUntil:'domcontentloaded'})
  const slider = component === 'range-slider'
  const left = page.frameLocator('#left'), right = page.frameLocator('#right')
  const selector = check ? '.mobile-checkbox__indicator' : slider ? '.glass-range' : '.glass-setting__track'
  const lenses = [left.locator('#root canvas').nth(index),right.locator(selector+' canvas').nth(index)]
  await Promise.all(lenses.map(el => el.waitFor({timeout:30000})))
  await page.waitForTimeout(700)
  assert.equal(await lenses[1].getAttribute('data-renderer'),'webgl2')
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()) + 1200))
  await page.clock.runFor(1600)
  const session = await page.context().newCDPSession(page)
  const ref = {}
  for (const [side,el] of lenses.entries()) {
    const samples = {}
    const area = await el.locator('..').boundingBox()
    const x = area.x + area.width/2, y = area.y + area.height/2
    const event = (type,offset) => session.send('Input.dispatchTouchEvent',{type,
      touchPoints:offset == null ? [] : [{x:x+offset,y,id:13}]})
    const actions = taps ? [
      ['instant', 'tap', 12, 0, 'false'],
      ['short', 'tap', -12, 48, 'true'],
      ['out', 'tap', 12, 32, 'false'],
      ['reverse', 'tap', -12, 16, 'true'],
    ] : check ? [
      ['press','touchStart',0],
      ['release','touchEnd',null],
    ] : [
      ['press','touchStart',slider ? -.1*area.width : 12],
      ['move','touchMove',slider ? .3*area.width : -8],
      ['release','touchEnd',null],
    ]
    const initial = await el.evaluate(canvas=>canvas.toDataURL())
    for (const [phase,type,offset,hold,expected] of actions) {
      if (taps) {
        await event('touchStart',offset)
        if (hold) await page.clock.runFor(hold)
        await event('touchEnd',null)
      } else await event(type,offset)
      let cursor = 0
      const times = taps ? (phase==='out' ? [16,32,64,96] : [16,32,64,96,128,160,224,288,384,544,768,1024]) : [16,48,96,160,256,400,768]
      for(const ms of times){
        await page.clock.runFor(ms-cursor)
        cursor=ms
        const key = keyFor(phase,ms)
        const png=await el.evaluate(canvas=>canvas.toDataURL())
        samples[key]=png
        writeFileSync(join(output,key+'-'+side+'.png'),Buffer.from(png.split(',')[1],'base64'))
        if(!side){ ref[key]=png; continue }
        const result = await page.evaluate(async urls=>{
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
          if(first.width!==second.width || first.height!==second.height)throw Error('canvas dimensions differ')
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
        },[ref[key],png])
        console.log(key,result)
        records.push({component,colorScheme,reducedMotion,phase,ms,...result})
        assert.ok(result.painted>500)
        if(result.mean>=1 || result.changed/result.painted>=.01)process.exitCode=1
      }
      if (taps) {
        const current=await el.evaluate(canvas=>canvas.closest('[role=switch]').getAttribute('aria-checked'))
        assert.equal(current,expected,phase+' committed the wrong state')
        const images = times.map(ms=>samples[keyFor(phase,ms)])
        if (!reduced) assert.ok(new Set(images).size>=3,phase+' missing lens animation')
        else assert.equal(new Set(images.slice(2)).size,1,phase+' did not respect reduced motion')
      }
      if (phase!=='out') await page.clock.runFor(832)
    }
    if (taps) continue
    assert.ok(samples[keyFor('press',768)]!==initial, component+' no pressed change')
    assert.ok(samples[keyFor('release',768)]!==initial,component+' not committed')
    for (const [phase] of actions) {
      const shots=[16,48,96,160,256,400,768].map(ms=>samples[keyFor(phase,ms)])
      if (reduced) assert.equal(new Set(shots.slice(2)).size,1,component+' '+phase+' did not settle immediately')
      else assert.ok(new Set(shots).size>=3,phase+' animation missing')
    }
  }
  assert.deepEqual(errors,[])
  await page.close()
}
try {
  const components = colors ? variants : taps ? ['switch'] : ['switch','range-slider','checkbox','checkbox-circle']
  for (const component of components)
    for (const theme of ['light','dark'])
      for (const motion of ['no-preference','reduce']) await sample(component,theme,motion)
} finally {
  writeFileSync(join(output,'frames.json'),JSON.stringify(records,null,2))
  await browser.close()
}
