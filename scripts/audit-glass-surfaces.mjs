// Compare actual host geometry and painted lenses, not only the screenshot of the page.
// Requires preview-mobile-controls glass and preview-glass-reference on their default ports.
import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
const out = process.env.GLASS_SURFACES_DIR || join(import.meta.dirname,'../artifacts/glass-controls')
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const report = {}
const item = '[data-glass-accordion-item]'
async function check(colorScheme, fallback) {
  const name = colorScheme+(fallback ? '-fallback' : '')
  const page = await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,colorScheme,
    reducedMotion:fallback?'reduce':'no-preference'})
  page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 70000)
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  if (fallback) await page.addInitScript(()=>{
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function(type,...args) {
      return type.startsWith('webgl') ? null : get.call(this,type,...args)
    }
  })
  await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT || '18780')+'/#card',{waitUntil:'domcontentloaded'})
  const sides = ['left','right'].map(s=>page.frameLocator('#'+s))
  const data = report[name] = {}
  async function scene(demo) {
    const component = demo.slice(0,demo.lastIndexOf('-'))
    await page.selectOption('#choose',component)
    await page.selectOption('#demo','glass-'+demo)
    await sides[1].locator('.paired.glass-'+demo).waitFor()
    await sides[0].locator('#root > *').first().waitFor()
    await page.waitForTimeout(1050)
  }
  const sizes = async loc => loc.evaluateAll(els=>els.map(el=>{
    const {x,y,width,height}=el.getBoundingClientRect()
    return [x,y,width,height].map(v=>Math.round(v))
  }))
  async function geometry(key, hosts, tolerance=1) {
    const [a,b] = data[key] = await Promise.all(hosts.map(sizes))
    console.log(name,key,JSON.stringify([a,b]))
    assert.ok(a.length && a.length===b.length,key+' host count')
    for(let i=0;i<a.length;i++) for(let j=0;j<4;j++)
      assert.ok(Math.abs(a[i][j]-b[i][j])<=tolerance,key+' '+i+' axis '+j)
    assert.equal(await hosts[1].first().evaluate(el=>el.ownerDocument.documentElement.scrollWidth-el.ownerDocument.documentElement.clientWidth),0)
  }
  async function painted(hosts) {
    if (!fallback) await hosts.last().locator(':scope > canvas[data-glass-lens]').waitFor()
    const checks = await hosts.evaluateAll(els=>els.map(el=>{
      const c = el.querySelector(':scope > canvas[data-glass-lens]')
      if (!c) return getComputedStyle(el).backgroundColor
      const context=c.getContext('2d')
      const a=c.getBoundingClientRect(), b=el.getBoundingClientRect()
      return [el.hasAttribute('data-glass-paint'),getComputedStyle(c).pointerEvents,
        context.getImageData((b.x+b.width/2-a.x)*c.width/a.width,(b.y+b.height/2-a.y)*c.height/a.height,1,1).data[3]]
    }))
    for(const result of checks) {
      if(fallback) assert.ok(typeof result==='string' && !/^rgba\(0, 0, 0, 0\)$/.test(result))
      else assert.ok(result[0] && result[1]==='none' && result[2]>100,JSON.stringify(checks))
    }
    return checks
  }
  async function shot(state) {
    const box = await page.locator('#left').boundingBox()
    await page.screenshot({path:join(out,'surface-'+name+'-'+state+'.png'),clip:{x:box.x,y:box.y,width:846,height:560}})
  }
  await scene('card-widgets')
  const cards=[sides[0].locator('#root [data-glass-host]'),sides[1].locator('.glass-card')]
  await geometry('cards',cards)
  data.cardPaint = await painted(cards[1])
  await shot('cards')
  await scene('accordion-basic')
  const rows = sides.map(f=>f.locator(item))
  const controls = (a,b)=>[sides[0].locator('[aria-label="'+a+'"]'),sides[1].locator('[aria-label="'+b+'"]')]
  const close = controls('Close','收起面板')
  const taps = async locs=>{for(const el of locs)await el.tap()}
  const settle = async index=>{
    for(const list of rows) {
      if (index>=0) await list.nth(index).evaluate(el=>{if(!el.hasAttribute('data-open')) throw Error('accordion has not opened')})
    }
    // Springs advance per animation frame. On a busy machine the nominal
    // transition time can elapse while only a few frames have been painted.
    await Promise.all(rows.map(list=>list.evaluateAll(async els=>{
      const deadline=performance.now()+60000
      let previous, stable=0
      do {
        await new Promise(requestAnimationFrame)
        const bounds=els.map(el=>{
          const b=el.getBoundingClientRect()
          return [b.x,b.y,b.width,b.height].join(',')
        }).join('/')
        stable=previous===bounds ? stable+1 : 0
        previous=bounds
        if(stable>=8 && els.every(el=>el.getAnimations().every(a=>a.playState!=='running')))return
      }while(performance.now()<deadline)
      throw Error('Accordion bounds did not settle: '+previous)
    })))
  }
  await geometry('idle',rows)
  data.pillPaint = await painted(rows[1])
  await shot('idle')
  for(const r of rows) await r.first().evaluate(el=>{
    const sample=el.motionSample=[]
    el.addEventListener('glass-measure',()=>sample.push([el.offsetWidth,el.offsetHeight]))
  })
  await taps(sides.map(f=>f.getByText('Shahada',{exact:true}).first()))
  await settle(0)
  data.motion=await Promise.all(rows.map(r=>r.first().evaluate(el=>el.motionSample)))
  console.log('measured frames',name,data.motion.map(x=>x.length))
  if (!fallback) assert.ok(data.motion.every(v=>new Set(v.map(r=>r.join())).size>=3),'opening should animate')
  await geometry('expanded',rows)
  await geometry('close-control',close)
  await painted(rows[1])
  await shot('open')
  await taps(controls('Next pillar','下一项'))
  await settle(1)
  await geometry('next',rows)
  await shot('next')
  await taps(controls('Previous pillar','上一项'))
  await settle(0)
  await taps(close)
  await settle(-1)
  await geometry('closed',rows)
  await shot('closed')
  for(const r of rows)assert.equal(await r.first().getAttribute('data-open'),null)
  await scene('accordion-tiles')
  const groups=sides.map(f=>f.locator(item))
  await geometry('tiles',groups)
  data.tilePaint=await painted(groups[1])
  // Both samples begin with "hours" open. Switch rather than just closing it.
  const tileButtons=[sides[0].locator('button[aria-expanded]'),sides[1].locator('.glass-fold__trigger')]
  for(const buttons of tileButtons) assert.equal(await buttons.first().getAttribute('aria-expanded'),'true')
  await taps(tileButtons.map(list=>list.nth(1)))
  await settle(1)
  await geometry('answer',groups)
  await painted(groups[1])
  await shot('answer')
  await taps(tileButtons.map(list=>list.nth(1)))
  await settle(-1)
  await geometry('all-collapsed',groups)
  for(const f of sides)assert.equal(await f.locator(item+'[data-open]').count(),0)
  assert.deepEqual(errors,[])
  console.log('PASS',name)
  await page.close()
}
try {
  for(const mode of process.argv.length>2?process.argv.slice(2):['light','dark','dark-fallback'])
    await check(mode.split('-')[0],mode.endsWith('-fallback'))
} finally {
  writeFileSync(join(out,'surface-probes.json'),JSON.stringify(report,null,2))
  await browser.close()
}
