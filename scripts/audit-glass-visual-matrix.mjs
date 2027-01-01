// Capture every demo from the running React reference and Pro H5 preview.
// Node scripts/audit-glass-visual-matrix.mjs [light|dark|both] [demo-id ...]
// Separate run directories keep earlier interaction evidence intact.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const dir = process.env.GLASS_MATRIX_DIR || resolve(import.meta.dirname,'../artifacts/glass-controls/matrix')
const official = resolve(import.meta.dirname,'../../liquid-glass/src/docs/demos')
export const ids = readdirSync(official).filter(s=>s.endsWith('.tsx')).map(s=>s.slice(0,-4))
const registry = readFileSync(join(import.meta.dirname,'../packages/mobile-core/src/utils/glass/web/examples/web-glass-examples.ts'),'utf8')
const declared = [...registry.matchAll(/id: '([^']+)'/g)].map(m=>m[1])
assert.deepEqual(declared.sort(),ids.sort())

// A native hidden input, the touch target and the visible control have
// different boxes. Keep the raw control array and compare visible parts too.
function visibleParts(demo,nodes,pro) {
  const byButton=n=>n.tag==='BUTTON'||n.tag==='UNI-BUTTON'
  const isCanvas=n=>n.tag==='CANVAS'
  const byRole=role=>n=>n.data==='role='+role
  const parts=[]
  const add=(kind,match)=>{
    const matches=nodes.filter(match)
    assert.ok(matches.length,demo+' '+(pro?'Pro':'reference')+' missing '+kind)
    for (const {b} of matches) parts.push({kind,b})
  }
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
  } else if (demo.startsWith('glass-select-')) {
    add('trigger',byButton)
  } else if (demo.startsWith('glass-tab-bar-')) {
    add('tab',n=>n.data==='role=tab')
  } else if (demo.startsWith('glass-accordion-')) {
    add('button',byButton)
    // The closed answers remain in the Pro tree with zero-height bounds.
    if (demo==='glass-accordion-tiles') add('answer',n=>n.data==='role=region'&&n.b[3]>0)
  } else if (demo.startsWith('glass-badge-')) {
    // These are the individual painted badge faces, not the demo containers.
    add('badge',n=>pro?n.name==='glass-badge':n.tag==='SPAN'&&n.name==='pointer-events-none')
    if (demo==='glass-badge-dock') add('button',byButton)
  } else if (demo.startsWith('glass-card-')) {
    // Canvas margins include renderer-specific overscan. Compare each card edge.
    add('card',(n,i)=>pro?n.name==='glass-card':n.tag==='DIV'&&nodes[i+1]?.tag==='CANVAS')
  } else if (demo.startsWith('glass-carousel-')) {
    const viewport=nodes.find(byRole('region'))
    assert.ok(viewport,demo+' carousel viewport')
    const [x,y,w,h]=viewport.b
    const slide=byRole(pro?'tabpanel':'group')
    // Include the two partially visible neighbours, omit offstage slides.
    add('slide',n=>{
      const [left,top,width,height]=n.b
      return slide(n)&&left<x+w&&left+width>x&&top<y+h&&top+height>y
    })
    const tab=byRole('tab')
    add('tab',tab)
    add('button',n=>byButton(n)&&!tab(n))
  } else if (demo.startsWith('glass-slide-to-confirm-')) {
    add('slider',byRole('slider'))
    if (demo==='glass-slide-to-confirm-mirror') add('button',byButton)
  } else if (demo==='glass-button-link') {
    add('link',n=>n.tag==='A')
  } else if (demo==='glass-action-button-basic' && nodes.some(n=>n.resetInk)) {
    // The phone reserves 44px for a tap on the reference's 20px label.
    // Compare the real text and glyph, retaining both raw button rectangles.
    add('button',n=>byButton(n)&&!n.resetInk)
    const reset=nodes.filter(n=>n.resetInk)
    assert.equal(reset.length,1)
    const {b,resetInk}=reset[0]
    if(pro) assert.ok(b[2]>=44&&b[3]>=44,'Start over touch area')
    for(const kind of ['text','icon']) parts.push({kind,b:resetInk[kind]})
  } else if (/^glass-(?:tabs|sweep|action-button|button|dialog|dropdown-menu|menu|popover|toast)-/.test(demo)) {
    add('button',byButton)
    if (['glass-button-group-split','glass-button-group-vertical'].includes(demo)) add('separator',byRole('separator'))
    // The native radio inputs are 1px accessibility proxies, not colour wells.
    if (demo==='glass-sweep-options') add('color',n=>n.tag==='INPUT'&&n.b[2]>1&&n.b[3]>1)
  } else assert.fail('No parts defined for '+demo)
  return parts
}
export const tolerance=0.5
export function compareParts(demo,official,pro) {
  const left=visibleParts(demo,official.surfaces,false)
  const right=visibleParts(demo,pro.surfaces,true)
  assert.ok(left.length>0,demo+' reference controls')
  assert.deepEqual(right.map(p=>p.kind),left.map(p=>p.kind),demo+' control count/order')
  return left.map(({kind,b},i)=>({
    kind, official:b, pro:right[i].b,
    delta:Math.max(...b.map((n,k)=>Math.abs(n-right[i].b[k]))),
  }))
}

// Importing the pairing rules for offline geometry checks must not launch Chromium.
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) await capture()

export async function capture(afterCapture) {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({
    ...(process.env.GLASS_CHROME ? {channel:'chrome'} : {}),
    timeout: Number(process.env.GLASS_TIMEOUT) || 150000,
    args: process.env.GLASS_FALLBACK ? ['--disable-webgl'] : [],
  })
  try {
    await captureThemes(browser)
    await afterCapture?.(browser)
  } finally { await browser.close() }
}

async function mountSlides(page,frames) {
  // The H5 controller loads lazily and both shimmers start on intersection.
  // Allow real time for loading while spending at most 2048ms on JS timers.
  for (let step=0;step<128;step++) {
    await page.clock.runFor(16)
    const ready = await Promise.all(frames.map(frame=>
      frame.locator('[data-glass-slide="band"]').evaluateAll(bands=>
        bands.length===1 && bands[0].getAnimations({subtree:true}).length===2)))
    if (ready.every(Boolean)) {
      await Promise.all(frames.map(frame=>frame.locator('[data-glass-slide="band"]').evaluate(async el=>{
        await el.ownerDocument.fonts.ready
        await Promise.all(el.getAnimations({subtree:true}).map(a=>a.ready))
      })))
      return
    }
    await page.waitForTimeout(200)
  }
  assert.fail('Slide shimmer did not mount on both sides before the first nudge')
}

async function alignSlides(frames,start) {
  // The Web Animations timeline runs independently of page.clock. Advance
  // the mask and its counter-moving text together, keeping both playing.
  // Anchor the phase to one instant even if the two frame calls run apart.
  const instant=Date.now()
  const [official,pro] = await Promise.all(frames.map(frame=>
    frame.locator('[data-glass-slide="band"]').evaluate((band,{start,instant})=>{
      const root=band.closest('[data-state]')
      const part=name=>root.querySelector('[data-glass-slide="'+name+'"]')
      const animations=band.getAnimations({subtree:true})
      const timing=animations.map(a=>{
        const t=a.effect.getTiming()
        return [a.playState,a.playbackRate,t.duration,String(t.iterations)]
      })
      const at=instant-document.timeline[Symbol.for('slide.timeOrigin')]
      const next=Math.ceil(Math.max(...animations.map(a=>a.currentTime))/2000)*2000+1000
      for (const animation of animations) animation.startTime=at-next
      return {
        elapsed:Date.now()-start,state:root.dataset.state,value:root.dataset.glassValue,
        traveling:root.hasAttribute('data-glass-traveling'),
        fill:getComputedStyle(part('fill')).visibility,
        thumbLeft:part('thumb').getBoundingClientRect().left-root.getBoundingClientRect().left,
        timing,phase:animations.map(a=>(at-a.startTime)%2000),
      }
    },{start,instant})))
  for (const sample of [official,pro]) {
    assert.ok(sample.elapsed>=1000 && sample.elapsed<4200,'Slide sampled outside initial idle interval')
    assert.equal(sample.state,'idle')
    assert.equal(sample.value,'0')
    assert.equal(sample.traveling,false)
    assert.equal(sample.fill,'hidden')
    assert.ok(Math.abs(sample.thumbLeft-4)<=tolerance)
    assert.deepEqual(sample.timing,[['running',1,2000,'Infinity'],['running',1,2000,'Infinity']])
    assert.ok(sample.phase.every(ms=>Math.abs(ms-1000)<1))
  }
  assert.equal(official.elapsed,pro.elapsed)
  return {official,pro}
}

async function captureThemes(browser) {
  const { waitForReel } = await import('./fixtures/wait-for-reel.mjs')
  // A killed browser can leave a PNG next to measurements for an older
  // build. Resume only complete pairs produced by these exact checks.
  const resume = process.env.GLASS_MATRIX_RESUME === '1' && !!process.env.GLASS_H5_RECEIPT
  const receipt = process.env.GLASS_H5_RECEIPT ? readFileSync(process.env.GLASS_H5_RECEIPT,'utf8').trim() : undefined
  const digest = bytes => createHash('sha256').update(bytes).digest('hex')
  const signature = resume && digest(JSON.stringify([
    browser.version(), receipt, process.env.GLASS_FALLBACK || '',
    digest(readFileSync(new URL(import.meta.url))),
    digest(readFileSync(new URL('./fixtures/wait-for-reel.mjs',import.meta.url))),
    digest(readFileSync(new URL('./fixtures/glass-reference.html',import.meta.url))),
    digest(readFileSync(new URL('./fixtures/glass-stage.html',import.meta.url))),
  ]))
  const frameWidth = Number(process.env.GLASS_MATRIX_WIDTH || 393)
  assert.ok(Number.isInteger(frameWidth) && frameWidth >= 320 && frameWidth <= 1024)
  const requested = process.argv.slice(3)
  const themes = !process.argv[2] || process.argv[2]==='both' ? ['light','dark'] : [process.argv[2]]
  for (const colorScheme of themes) {
    assert.ok(['light','dark'].includes(colorScheme))
    const output = join(frameWidth===393?dir:dir+'-'+frameWidth,colorScheme)
    mkdirSync(output,{recursive:true})
    const errors = []
    async function newPage() {
      // The 320px button gallery wraps into a 770px column. Include the
      // entire pull row and its shadow in both screenshots.
      const page = await browser.newPage({viewport:{width:Math.max(1040,frameWidth*2+144),height:1100},hasTouch:true,colorScheme})
      page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 150000)
      page.on('pageerror',e=>errors.push(e.message))
      return page
    }
    const reference='http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780) + '/'
    async function loadPair(page,url) {
      await page.goto(url,{waitUntil:'domcontentloaded'})
      if (frameWidth !== 393) await page.addStyleTag({content:
        (frameWidth > 393 ? 'main { max-width:'+(frameWidth*2+96)+'px }' : '') +
        '#left,#right { width:'+frameWidth+'px }'})
    }
    const preview = await newPage()
    await loadPair(preview,reference)
    const components = await preview.locator('#choose option').evaluateAll(nodes=>nodes.map(el=>el.value).sort((a,b)=>b.length-a.length))
    const box = await preview.locator('#left').boundingBox()
    const end = await preview.locator('#right').boundingBox()
    assert.equal(box.width,frameWidth)
    assert.equal(end.width,frameWidth)
    const clip={x:box.x,y:box.y,width:end.x+end.width-box.x,height:box.height}
    assert.ok(clip.y+clip.height<=preview.viewportSize().height)
    const measure = el=>{
      const root=el.ownerDocument.documentElement
      const find=selector=>[...el.querySelectorAll(selector)].filter(node=>node.getClientRects().length>0)
      const controls=find('button,uni-button,[role=button],[role=switch],[role=tab],input,[role=slider]')
      const surfaces=find('*').filter(n=>n.matches('canvas,button,uni-button,input,[role]')||
        [...n.children].some(e=>e.matches('canvas'))).map(n=>{
        const b=n.getBoundingClientRect()
        const rect=r=>[r.x,r.y,r.width,r.height]
        const item={tag:n.tagName,name:n.classList[0]||'',data:'role='+n.getAttribute('role'),b:rect(b)}
        if(n.matches('button,uni-button')&&n.textContent.trim()==='Start over'){
          const walker=document.createTreeWalker(n,NodeFilter.SHOW_TEXT)
          while(walker.nextNode()){
            const text=walker.currentNode, start=text.data.indexOf('Start over')
            if(start===-1)continue
            const range=document.createRange()
            range.setStart(text,start)
            range.setEnd(text,start+'Start over'.length)
            item.resetInk={text:rect(range.getBoundingClientRect()),icon:rect(n.querySelector('svg').getBoundingClientRect())}
            break
          }
        }
        return item
      })
      return {surfaces,width:root.clientWidth,overflow:root.scrollWidth-root.clientWidth,
        stageOverhang:el.scrollWidth-el.clientWidth,
        content:el.getBoundingClientRect().height,controls:controls.map(b=>[b.offsetWidth,b.offsetHeight]),
        paint:find('canvas').filter(c=>c.width>0&&c.height>0).length}
    }
    for (const demo of requested.length?requested:ids) {
      const component = components.find(key=>demo===key||demo.startsWith('glass-'+key+'-')||demo.startsWith(key+'-'))
      assert.ok(component && ids.includes(demo),demo)
      const png = join(output,demo+'.png')
      const json = join(output,demo+'.json')
      if (resume) {
        let cached
        try {
          const row = JSON.parse(readFileSync(json,'utf8'))
          if (row.check?.signature === signature && row.check.width === frameWidth &&
              row.receipt === receipt && row.demo === demo && row.component === component &&
              row.colorScheme === colorScheme && row.check.png === digest(readFileSync(png)) &&
              !row.errors.length && !row.pro.overflow && !row.official.overflow && row.pro.paint === row.official.paint &&
              row.parts.length && row.parts.every(part=>part.delta<=tolerance) &&
              JSON.stringify(compareParts(demo,row.official,row.pro)) === JSON.stringify(row.parts)) cached = row
        } catch { /* A missing or interrupted pair needs a fresh capture. */ }
        if (cached) {
          console.log('CAPTURE',colorScheme,demo,cached.official.paint,cached.pro.paint,'resumed',receipt)
          continue
        }
      }
      errors.length=0
      const slide = component==='slide-to-confirm'
      const page = slide ? await newPage() : preview
      const left = page.frameLocator('#left')
      const right = page.frameLocator('#right')
      try {
        // Mount both slides on one clock before either 4200ms nudge timer
        // starts. Keep this clock out of the other demos' browser context.
        const start = new Date().setSeconds(0,0)
        if (slide) {
          // Save each document's native timeline origin before clock.install
          // virtualizes performance.timeOrigin along with the nudge timer.
          await page.context().addInitScript(()=>{
            document.timeline[Symbol.for('slide.timeOrigin')]=performance.timeOrigin
          })
          await page.clock.install({time:new Date(start-60000)})
          await page.clock.pauseAt(new Date(start))
          await loadPair(page,reference+'?demo='+demo+'#'+component)
          await page.waitForLoadState('load')
          await mountSlides(page,[left,right])
        }
        if (await page.locator('#choose').inputValue() !== component) {
          // Load the requested variant directly. Switching category and variant
          // separately starts two iframe navigations for a single capture.
          await loadPair(page,reference+'?demo='+demo+'#'+component)
        } else if (await page.locator('#demo').inputValue() !== demo) {
          await page.selectOption('#demo',demo)
        }
        const scene = right.locator('.paired.'+demo)
        try {
          await scene.waitFor({ timeout:30000 })
        } catch (error) {
          if (error.name!=='TimeoutError') throw error
          // A slow webview can lose an iframe navigation when selecting a
          // component and variant back to back. Reload the same pair by URL.
          console.warn('Reloading both frames for',demo)
          await loadPair(page,reference+'?demo='+demo+'#'+component)
          if (slide) await mountSlides(page,[left,right])
          await scene.waitFor()
        }
        const official = await (await page.locator('#left').elementHandle()).contentFrame()
        await official.waitForURL(url=>url.hash==='#'+demo,{waitUntil:'domcontentloaded'})
        await left.locator('#root > *').first().waitFor()
        const mounted = await page.locator('#left').evaluate(el=>el.src.split('#')[1])
        assert.equal(mounted,demo)
        assert.equal(new URL(page.url()).searchParams.get('demo'),demo)
        assert.equal(new URL(page.url()).hash,'#'+component)
        if (slide) await page.clock.runFor(1000)
        else await page.waitForTimeout(demo==='glass-date-reel-basic'?2300:1000)
        if (demo==='glass-tabs-basic') {
          // The counter is a separate lazy module. The segmented lens can
          // already be painted while the fallback text is still visible.
          await scene.locator('.glass-counter__drums:not(:empty)').waitFor()
          await Promise.all([scene,left.locator('#root')].map(wrapper=>wrapper.evaluate(async el=>{
            await el.ownerDocument.fonts.ready
            let previous, stable=0
            const deadline=performance.now()+60000
            while(stable<4) {
              await new Promise(requestAnimationFrame)
              const rect=el.querySelector('uni-button,button').getBoundingClientRect()
              const value=[rect.x,rect.y,rect.width,rect.height].join(',')
              stable=value===previous ? stable+1 : 0
              previous=value
              if(performance.now()>deadline) throw Error('Range tabs did not settle')
            }
          })))
        }
        if (component==='carousel') {
          // A fixed one-second wait can capture the two lenses in mid-split.
          await Promise.all([left,right].map(frame=>
            frame.locator('[data-glass-carousel-arriving]').first().waitFor({state:'detached'})
          ))
        }
        if (demo==='glass-search-basic' && !process.env.GLASS_FALLBACK) {
          // Before the first frame, a hidden droplet still has the 48px
          // fallback bounds. Both renderers set its scale on first paint.
          // The initial React style already references var(--glass-drop-size, 1).
          // Wait for the property itself, then compare the actual bounds.
          await Promise.all([left,right].map(frame =>
            frame.locator('[data-glass-drop]').first().evaluate(async node => {
              const doc = node.ownerDocument
              const start = performance.now()
              let previous, stable = 0
              while (performance.now() - start < 60000) {
                await new Promise(requestAnimationFrame)
                const drops = [...doc.querySelectorAll('[data-glass-drop]')]
                if (!drops.length || drops.some(el => !el.style.getPropertyValue('--glass-drop-size').trim())) continue
                const bounds = drops.map(el => {
                  const {x,y,width,height}=el.getBoundingClientRect()
                  return [x,y,width,height].join(',')
                }).join('|')
                stable = bounds === previous ? stable + 1 : 0
                if (stable >= 3) return
                previous = bounds
              }
              throw Error('Search droplets did not finish their first paint')
            })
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
        if ((component==='card' || demo==='glass-input-basic' || demo==='glass-search-basic') && !process.env.GLASS_FALLBACK) {
          // An attached canvas has nonzero intrinsic dimensions even before
          // the first frame. Check the composited size and actual lens ink.
          // The second card appears when the 20px stage insets leave 452px.
          const count=demo==='glass-card-widgets'?3:frameWidth-40>=452?2:1
          await Promise.all([left.locator('#root'),scene].map(wrapper=>wrapper.evaluate(async (root,count)=>{
            const deadline=performance.now()+60000
            let previous, stable=0
            while (performance.now()<deadline) {
              await new Promise(requestAnimationFrame)
              // The agenda is mounted but hidden below a 452px container.
              // Filter on the host so a zero-size lens still fails the test.
              const cards=Array.from(root.querySelectorAll('canvas')).filter(canvas =>
                canvas.parentElement.getClientRects().length)
              const sizes=cards.map(canvas=>{
                const rect=canvas.getBoundingClientRect()
                const css=getComputedStyle(canvas)
                if (!canvas.width || !canvas.height || !rect.width || !rect.height ||
                    css.visibility!=='visible' || !Number(css.opacity)) return
                const ctx=canvas.getContext('2d')
                if (!ctx?.getImageData(canvas.width>>1,canvas.height>>1,1,1).data[3]) return
                return [rect.x,rect.y,rect.width,rect.height]
              })
              const current=JSON.stringify(sizes)
              stable=sizes.length===count && sizes.every(Boolean) && previous===current ? stable+1 : 0
              if (stable>=3) return
              previous=current
            }
            throw Error('Card lenses did not paint: '+previous)
          },count)))
        }
        const officialBox = await left.locator('#root').evaluate(measure)
        if (officialBox.paint) {
          // The H5 renderer is a lazy import. Its host can be visible
          // for several frames before the last canvas is attached.
          await scene.locator('canvas').nth(officialBox.paint-1).waitFor({state:'attached'})
          if (slide) await page.clock.runFor(32)
          else await scene.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
        }
        if (demo === 'checkbox' || demo === 'checkbox-colors') {
          const shapes = await right.locator('.paired .mobile-checkbox__indicator').evaluateAll(nodes =>
            nodes.map(el => el.dataset.checkShape))
          assert.deepEqual(shapes, demo === 'checkbox' ? ['square','circle'] : Array(4).fill('square'))
        }
        if (demo === 'checkbox-colors') {
          // A dark workbench can override the preset even when geometry matches.
          const colors = await right.locator('.paired .mobile-checkbox__indicator').evaluateAll(nodes =>
            nodes.map(el => getComputedStyle(el).getPropertyValue('--glass-checked').trim().toLowerCase()))
          assert.deepEqual(colors, ['#3291ff', '#34c759', '#ff9500', '#ff2d55'])
        }
        const pro = await right.locator('.paired.'+demo).evaluate(measure)
        if (demo==='glass-action-button-basic') {
          const a=officialBox.surfaces.find(n=>n.resetInk)?.b
          const b=pro.surfaces.find(n=>n.resetInk)?.b
          assert.ok(a&&b&&Math.abs(a[0]-b[0])<=tolerance&&Math.abs(a[2]-b[2])<=tolerance)
          assert.ok(Math.abs(a[1]+a[3]/2-b[1]-b[3]/2)<=tolerance,'Start over vertical alignment')
        }
        assert.ok(officialBox.content>0 && pro.content>0)
        assert.equal(pro.width,frameWidth)
        assert.equal(officialBox.width,frameWidth)
        // Compare the full frame, including the area below the 560px stage.
        const paper = await left.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor)
        const background = await right.locator('.paired.'+demo).evaluate(el=>[
          getComputedStyle(el).backgroundColor,
          getComputedStyle(el.closest('.mobile-workspace')).backgroundColor,
        ])
        assert.deepEqual(background,[paper,paper],demo+' stage and outer background')
        const slideIdle = slide ? await alignSlides([left,right],start) : undefined
        const image = await page.screenshot({path:png,clip})
        const parts=compareParts(demo,officialBox,pro)
        const data={parts,demo,component,colorScheme,clip,offset:end.x-box.x,official:officialBox,pro,errors,slideIdle,
          receipt}
        if (demo.startsWith('glass-select-')) {
          // A borderless pill can match the trigger box while its text and
          // arrow each move one pixel when the glass first paints.
          const field = (button,local) => {
            const nodes = document.createTreeWalker(button,NodeFilter.SHOW_TEXT)
            let value
            while(nodes.nextNode()){
              const node=nodes.currentNode
              if(node.textContent.trim()&&!node.parentElement.closest('style,script,svg,[aria-hidden=true]')){
                value=node
                break
              }
            }
            if(!value)throw Error('Missing visible selection')
            const icon = button.querySelector(local?'.mobile-picker-trigger__chevron':'svg')
            const text = document.createRange()
            text.selectNodeContents(value)
            const rect = b => [b.x,b.y,b.width,b.height]
            return {value:value.textContent.trim(),text:rect(text.getBoundingClientRect()),arrow:rect(icon.getBoundingClientRect())}
          }
          const reference = await left.locator('#root button[role=combobox]').evaluate(field,false)
          const local = await scene.locator('.mobile-picker-trigger').evaluate(field,true)
          data.field={reference,local}
          assert.ok(reference.value)
          assert.equal(local.value,reference.value)
          for (const part of ['text','arrow']) {
            assert.ok(reference[part].every((n,i)=>Math.abs(n-local[part][i])<=tolerance),demo+' '+part+' '+JSON.stringify(data.field))
          }
        }
        if (demo==='glass-button-pull'||demo==='glass-button-corners') {
          const stage = node => {
            const s=getComputedStyle(node)
            return [s.overflowX,s.overflowY,s.borderTopLeftRadius,node.clientWidth,node.clientHeight]
          }
          const reference=await left.locator('#root .isolate.h-72.overflow-hidden').evaluate(stage)
          const local=await scene.locator('.kit-round').evaluate(stage)
          assert.deepEqual(local,reference,demo+' decoration clipping')
          assert.equal(pro.stageOverhang,officialBox.stageOverhang)
          data.decoration={reference,local}
        }
        if (demo==='glass-carousel-vertical') {
          const glyphs=nodes=>nodes.map(node=>{
            const style=getComputedStyle(node)
            return [style.width,style.height]
          })
          const reference=await left.locator('#root button svg[viewBox="0 0 24 24"][width="18"]').evaluateAll(glyphs)
          const local=await scene.locator('.glass-carousel__play svg').evaluateAll(glyphs)
          assert.equal(reference.length,3)
          assert.deepEqual(local,reference,'Vertical carousel play and step glyphs')
          data.glyphs={reference,local}
        }
        if (demo==='glass-tabs-icons') {
          const blocks=node=>[node,...node.children].map(el=>{
            const b=el.getBoundingClientRect()
            return [b.x,b.y,b.width,b.height]
          })
          const reference=await left.locator('#root .grid.w-72[aria-hidden=true]').evaluate(blocks)
          const local=await scene.locator('.kit-layout-preview').evaluate(blocks)
          assert.equal(reference.length,7)
          assert.equal(local.length,reference.length)
          assert.ok(reference.every((r,i)=>r.every((v,j)=>Math.abs(v-local[i][j])<=tolerance)),'Layout preview grid')
          data.grid={reference,local}
        }
        if (demo==='glass-card-widgets') {
          // Numeric columns can be misaligned even when all three cards fit.
          const numbers = root => {
            const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
            const digits=[]
            while (walker.nextNode()) {
              const node=walker.currentNode
              // React may split the slash and percent signs into adjacent
              // text nodes. Compare the same numeric runs in both renderers.
              const match=/^\/?(420|600|82|64|18|1:12|-2:04)%?$/.exec(node.nodeValue.trim())
              if (!match) continue
              const text=match[1]
              const style=getComputedStyle(node.parentElement)
              const range=document.createRange()
              const start=node.nodeValue.indexOf(text)
              range.setStart(node,start)
              range.setEnd(node,start+text.length)
              const {x,y,width,height}=range.getBoundingClientRect()
              digits.push({text,size:style.fontSize,numeric:style.fontVariantNumeric,bounds:[x,y,width,height]})
            }
            return digits
          }
          const [reference,rendered]=await Promise.all([left.locator('#root'),scene].map(root=>root.evaluate(numbers)))
          data.digits={reference,rendered}
          assert.equal(reference.length,7,'expected activity, battery and playback digits')
          assert.deepEqual(rendered.map(({text,size,numeric})=>[text,size,numeric]),reference.map(({text,size,numeric})=>[text,size,numeric]))
          for (const [i,value] of reference.entries()) {
            assert.ok(value.bounds.every((n,j)=>Math.abs(n-rendered[i].bounds[j])<=tolerance),
              demo+' '+value.text+' '+JSON.stringify([value.bounds,rendered[i].bounds]))
          }
        }
        if (demo==='glass-tabs-basic') {
          // The counter and its unit are outside the four measured tab buttons.
          const unit = el => {
            const style = getComputedStyle(el)
            const range = document.createRange()
            range.selectNodeContents(el)
            const {x, y, width, height} = range.getBoundingClientRect()
            return { text:el.textContent.trim(), fontSize:style.fontSize, fontWeight:style.fontWeight,
              letterSpacing:style.letterSpacing, bounds:[x,y,width,height] }
          }
          const referenceUnit = await left.getByText('km',{exact:true}).evaluate(unit)
          const demoUnit = await scene.locator('.glass-counter__unit').evaluate(unit)
          data.unit = {official:referenceUnit,pro:demoUnit}
          assert.equal(referenceUnit.text, 'km')
          assert.equal(demoUnit.text, referenceUnit.text)
          for (const key of ['fontSize','fontWeight','letterSpacing']) {
            assert.equal(demoUnit[key],referenceUnit[key],demo+' unit '+key)
          }
          assert.ok(demoUnit.bounds[2] > 0)
          assert.ok(demoUnit.bounds.every((n,i)=>Math.abs(n-referenceUnit.bounds[i])<=tolerance),
            demo+' unit '+JSON.stringify(data.unit))
        }
        if (['switch','switch-colors','glass-dropdown-menu-basic','glass-dropdown-menu-stretch','glass-popover-basic'].includes(demo)) {
          const isSwitch = demo.startsWith('switch')
          // Tailwind uses OKLCH, the workspace uses hex. Compare in the
          // screenshot colour space, including each labelled switch.
          const typography = items => items.map(item => {
            const paint = getComputedStyle(item)
            const ctx = document.createElement('canvas').getContext('2d')
            ctx.fillStyle = paint.color
            ctx.fillRect(0,0,1,1)
            return {color:[...ctx.getImageData(0,0,1,1).data],size:paint.fontSize,weight:paint.fontWeight}
          })
          data.labels = {
            official:await left.locator(isSwitch?'#root label > span:first-child':'#root button').evaluateAll(typography),
            pro:await scene.locator(isSwitch?'.glass-setting__title':'.glass-menu__trigger .glass-menu__title').evaluateAll(typography),
          }
          assert.equal(data.labels.official.length,demo==='switch-colors'?4:1)
          assert.deepEqual(data.labels.pro,data.labels.official)
        }
        if (process.env.GLASS_FALLBACK && demo.startsWith('glass-badge-')) {
          const loops = nodes => nodes.map(node=>{
            const css=getComputedStyle(node)
            return [node.getClientRects().length>0,css.animationDuration,css.animationIterationCount,css.animationTimingFunction,node.children.length]
          })
          const reference=await left.locator('#root [data-glass-fallback] [data-glass-marquee]').evaluateAll(loops)
          const local=await scene.locator('.glass-badge__loop').evaluateAll(loops)
          assert.equal(reference.length,demo==='glass-badge-palette'?6:1)
          for(const loop of reference) assert.deepEqual(loop,[true,'5s','infinite','linear',4])
          assert.deepEqual(local,reference,demo+' CSS text fallback')
          data.loops={reference,local}
        }
        if (demo === 'glass-badge-colors') {
          // The parent colour under the projecting part of the badge also
          // provides the initial fill for the refraction texture.
          const tiles = nodes => nodes.map(el=>getComputedStyle(el.parentElement).backgroundColor)
          data.tileColors = {
            official:await left.locator('#root span[data-glass-host]').evaluateAll(tiles),
            pro:await right.locator('.kit-app .glass-badge').evaluateAll(tiles),
          }
          assert.equal(data.tileColors.official.length,3)
          assert.deepEqual(data.tileColors.pro,data.tileColors.official)
        }
        if (demo === 'glass-badge-dock') {
          const icons = frame=>frame.locator('[aria-label="Dock"] [role=button], [aria-label="Dock"] button').evaluateAll(items=>items.map(el=>{
            const ctx=document.createElement('canvas').getContext('2d')
            ctx.fillStyle=getComputedStyle(el).color
            ctx.fillRect(0,0,1,1)
            return [...ctx.getImageData(0,0,1,1).data]
          }))
          data.iconColors={official:await icons(left),pro:await icons(right)}
          assert.equal(data.iconColors.official.length,4)
          assert.deepEqual(data.iconColors.pro,data.iconColors.official)
        }
        if (demo === 'glass-sweep-options') {
          // The button boxes can match while UniButton still aligns their glyphs to the top.
          const letters = frame => frame.getByRole('group',{name:'Colours'}).locator('button,uni-button').evaluateAll(items=>items.map(el=>{
            const range=el.ownerDocument.createRange()
            range.selectNodeContents(el)
            const rect=range.getBoundingClientRect(), box=el.getBoundingClientRect()
            return {label:el.textContent.trim(), offset:(rect.top+rect.bottom-box.top-box.bottom)/2}
          }))
          data.lettering={official:await letters(left),pro:await letters(right)}
          const {official,pro}=data.lettering
          assert.equal(official.length,6)
          assert.deepEqual(pro.map(p=>p.label),official.map(p=>p.label))
          pro.forEach((p,i)=>assert.ok(Math.abs(official[i].offset-p.offset)<=1,demo+' '+JSON.stringify([official[i],p])))
        }
        assert.deepEqual(errors,[])
        assert.equal(pro.paint,officialBox.paint,demo+' painted canvas count')
        if (component==='card' && !process.env.GLASS_FALLBACK) {
          // A matching host size can still leave the lens sampling the wrong
          // part of the background. Compare the actual canvas origins and extents.
          const canvases=box=>box.surfaces.filter(s=>s.tag==='CANVAS').map(s=>s.b)
          const expected=canvases(officialBox)
          const rendered=canvases(pro)
          assert.equal(rendered.length,expected.length)
          rendered.forEach((bounds,i)=>assert.ok(
            bounds.every((n,j)=>Math.abs(n-expected[i][j])<=tolerance),
            demo+' canvas '+i+' '+JSON.stringify({bounds,expected:expected[i]})))
        }
        if (demo === 'glass-button-group-vertical') {
          const group = await right.locator('.glass-buttons--vertical').boundingBox()
          assert.deepEqual([group.width,group.height],[64,135])
        }
        for (const part of parts) assert.ok(part.delta<=tolerance,demo+' '+JSON.stringify(part))
        assert.equal(officialBox.overflow,0,'reference viewport overflow')
        assert.equal(pro.overflow,0,'mobile viewport overflow')
        assert.ok(Math.max(pro.content,officialBox.content)<=clip.height, demo+' extends past the captured stage')
        if (resume) data.check = {signature,width:frameWidth,png:digest(image)}
        writeFileSync(json,JSON.stringify(data))
        console.log('CAPTURE',colorScheme,demo,officialBox.paint,pro.paint)
      } catch (error) {
        console.error('FAIL',colorScheme,demo,error.message.slice(0,160))
        process.exitCode=1
      } finally {
        if (slide) await page.close()
      }
    }
    await preview.close()
  }
}
