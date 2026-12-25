// Capture every demo from the running React reference and Pro H5 preview.
// Node scripts/audit-glass-visual-matrix.mjs [light|dark] [demo-id ...]
// Separate run directories keep earlier interaction evidence intact.
import { chromium } from 'playwright'
import { waitForReel } from './fixtures/wait-for-reel.mjs'
import { strict as assert } from 'node:assert'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
const dir = process.env.GLASS_MATRIX_DIR || resolve(import.meta.dirname,'../artifacts/glass-controls/matrix')
const official = resolve(import.meta.dirname,'../../liquid-glass/src/docs/demos')
const ids = readdirSync(official).filter(s=>s.endsWith('.tsx')).map(s=>s.slice(0,-4))
const registry = readFileSync(join(import.meta.dirname,'../packages/mobile-core/src/web-glass-examples.ts'),'utf8')
const declared = [...registry.matchAll(/id: '([^']+)'/g)].map(m=>m[1])
assert.deepEqual(declared.sort(),ids.sort())

// A native hidden input, the touch target and the visible control have
// different boxes. Keep the raw control array and compare visible parts too.
function visibleParts(demo,nodes,pro) {
  const byButton=n=>n.tag==='BUTTON'||n.tag==='UNI-BUTTON'
  const isCanvas=n=>n.tag==='CANVAS'
  const parts=[]
  const add=(kind,match)=>nodes.filter(match).forEach(n=>parts.push({kind,b:n.b}))
  if (/^switch(-colors)?$/.test(demo)) {
    add('track',n=>pro?n.name==='glass-setting__track':n.data.includes('role=switch'))
    add('canvas',isCanvas)
  } else if (/^checkbox(-colors)?$/.test(demo)) {
    add('indicator',n=>pro?n.name==='mobile-checkbox__indicator':n.data.includes('role=checkbox'))
    add('canvas',isCanvas)
  } else if (/^range-slider(-colors)?$/.test(demo)) {
    add('track',(n,i)=>pro?n.name==='glass-range':nodes[i+1]?.tag==='CANVAS')
    add('canvas',isCanvas)
  } else if (['glass-search-basic','glass-input-basic'].includes(demo)) {
    add('input',n=>n.tag==='INPUT')
    add('button',byButton)
  } else if (demo==='glass-date-reel-basic') {
    add('segment',n=>n.data.includes('role=spinbutton'))
    add('button',byButton)
  } else if (demo==='glass-select-search') {
    add('trigger',byButton)
  } else if (demo.startsWith('glass-tab-bar-')) {
    add('tab',n=>n.data==='role=tab')
  } else if (['glass-tabs-basic','glass-tabs-vertical','glass-tabs-icons','glass-sweep-options','glass-action-button-basic'].includes(demo)) {
    add('button',byButton)
  } else return null
  return parts
}
function compareParts(demo,official,pro) {
  const left=visibleParts(demo,official.surfaces,false)
  if (!left) return null
  const right=visibleParts(demo,pro.surfaces,true)
  assert.ok(left.length>0,demo+' reference controls')
  assert.deepEqual(right.map(p=>p.kind),left.map(p=>p.kind),demo+' control count/order')
  return left.map(({kind,b},i)=>({
    kind, official:b, pro:right[i].b,
    delta:Math.max(...b.map((n,k)=>Math.abs(n-right[i].b[k]))),
  }))
}

const requested = process.argv.slice(3)
const themes = process.argv[2] ? [process.argv[2]] : ['light','dark']
const browser = await chromium.launch({
  ...(process.env.GLASS_CHROME ? {channel:'chrome'} : {}),
  args: process.env.GLASS_FALLBACK ? ['--disable-webgl'] : [],
})
try {
  for (const colorScheme of themes) {
    assert.ok(['light','dark'].includes(colorScheme))
    const output = join(dir,colorScheme)
    mkdirSync(output,{recursive:true})
    const page = await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,colorScheme})
    const errors = []
    page.setDefaultTimeout(150000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780) + '/',{waitUntil:'domcontentloaded'})
    const components = await page.locator('#choose option').evaluateAll(nodes=>nodes.map(el=>el.value).sort((a,b)=>b.length-a.length))
    const left = page.frameLocator('#left')
    const right = page.frameLocator('#right')
    const box = await page.locator('#left').boundingBox()
    const end = await page.locator('#right').boundingBox()
    assert.equal(box.width,393)
    assert.equal(end.width,393)
    const clip={x:box.x,y:box.y,width:end.x+end.width-box.x,height:Math.min(box.height,740)}
    const measure = el=>{
      const root=el.ownerDocument.documentElement
      const find=selector=>[...el.querySelectorAll(selector)].filter(node=>node.getClientRects().length>0)
      const controls=find('button,uni-button,[role=button],[role=switch],[role=tab],input,[role=slider]')
      const surfaces=find('*').filter(n=>n.matches('canvas,button,uni-button,input,[role]')||
        [...n.children].some(e=>e.matches('canvas'))).map(n=>{
        const b=n.getBoundingClientRect()
        return {tag:n.tagName,name:n.classList[0]||'',data:'role='+n.getAttribute('role'),b:[b.x,b.y,b.width,b.height]}
      })
      return {surfaces,width:root.clientWidth,overflow:root.scrollWidth-root.clientWidth,
        content:el.getBoundingClientRect().height,controls:controls.map(b=>[b.offsetWidth,b.offsetHeight]),
        paint:find('canvas').filter(c=>c.width>0&&c.height>0).length}
    }
    for (const demo of requested.length?requested:ids) {
      const component = components.find(key=>demo===key||demo.startsWith('glass-'+key+'-')||demo.startsWith(key+'-'))
      assert.ok(component && ids.includes(demo),demo)
      errors.length=0
      try {
        if(await page.locator('#choose').inputValue()!==component) await page.selectOption('#choose',component)
        if(await page.locator('#demo').inputValue()!==demo) await page.selectOption('#demo',demo)
        await right.locator('.paired.'+demo).waitFor()
        await left.locator('#root > *').first().waitFor()
        const mounted = await page.locator('#left').evaluate(el=>el.src.split('#')[1])
        assert.equal(mounted,demo)
        assert.equal(new URL(page.url()).searchParams.get('demo'),demo)
        assert.equal(new URL(page.url()).hash,'#'+component)
        await page.waitForTimeout(demo==='glass-date-reel-basic'?2300:1000)
        if (component==='carousel') {
          // A fixed one-second wait can capture the two lenses in mid-split.
          await Promise.all([left,right].map(frame=>
            frame.locator('[data-glass-carousel-arriving]').first().waitFor({state:'detached'})
          ))
        }
        if (demo==='glass-card-basic') {
          for (const frame of [left,right]) {
            const strips=frame.locator('[data-glass-marquee], .marquee .strip')
            assert.equal(await strips.count(),2)
            await strips.evaluateAll(rows=>rows.forEach(row=>row.getAnimations().forEach(a=>{
              a.pause()
              a.currentTime=3000
            })))
          }
          await page.waitForTimeout(300)
        }
        if (demo==='glass-date-reel-basic') {
          const [a,b]=await Promise.all([left,right].map(frame=>
            waitForReel(page,frame.locator('[role=spinbutton]'))))
          assert.deepEqual(a,b)
        }
        const officialBox = await left.locator('#root').evaluate(measure)
        if (demo === 'checkbox-colors') {
          // A dark workbench can override the preset even when geometry matches.
          const colors = await right.locator('.paired .mobile-checkbox__indicator').evaluateAll(nodes =>
            nodes.map(el => getComputedStyle(el).getPropertyValue('--glass-checked').trim().toLowerCase()))
          assert.deepEqual(colors, ['#3291ff', '#34c759', '#ff9500', '#ff2d55'])
        }
        const pro = await right.locator('.paired.'+demo).evaluate(measure)
        assert.ok(officialBox.content>0 && pro.content>0)
        assert.equal(pro.width,393)
        // Compare the full frame, including the area below the 560px stage.
        const paper = await left.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor)
        const background = await right.locator('.paired.'+demo).evaluate(el=>[
          getComputedStyle(el).backgroundColor,
          getComputedStyle(el.closest('.mobile-workspace')).backgroundColor,
        ])
        assert.deepEqual(background,[paper,paper],demo+' stage and outer background')
        await page.screenshot({path:join(output,demo+'.png'),clip})
        const parts=compareParts(demo,officialBox,pro)
        const data={parts,demo,component,colorScheme,clip,offset:end.x-box.x,official:officialBox,pro,errors}
        writeFileSync(join(output,demo+'.json'),JSON.stringify(data))
        assert.deepEqual(errors,[])
        for (const part of parts??[]) assert.ok(part.delta<=0.5,demo+' '+JSON.stringify(part))
        assert.equal(pro.overflow,0,'mobile viewport overflow')
        console.log('CAPTURE',colorScheme,demo,officialBox.paint,pro.paint)
      } catch (error) {
        console.error('FAIL',colorScheme,demo,error.message.slice(0,160))
        process.exitCode=1
      }
    }
    await page.close()
  }
} finally { await browser.close() }
