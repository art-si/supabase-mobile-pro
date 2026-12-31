// Requires the H5 preview and scripts/preview-glass-reference.mjs. Neither
// iframe loads business data. The comparisons read the actual rendered canvases.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const fixedClock=process.argv.includes('--fixed-clock')
const sliderOnly=process.argv.includes('--slider-only')
const switchOnly=process.argv.includes('--switch-only')
const dir=join(process.env.GLASS_AUDIT_DIR || join(import.meta.dirname,'../artifacts/glass-controls'),switchOnly?'switch-live':sliderOnly?(fixedClock?'slider-clock':'slider-live'):'.')
mkdirSync(dir,{recursive:true})
const fallback=process.argv.includes('--canvas2d')
const doubleDensity=fallback && process.argv.includes('--dpr2')
const prefix=doubleDensity?'dpr2-':fallback?'canvas2d-':''
const report={}
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
async function readCanvas(el) {
  return el.evaluate(c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    return [c.width,c.height,Array.from(pixels)]
  })
}
function diff(a,b){
  assert.deepEqual(a.slice(0,2),b.slice(0,2))
  let sum=0, changed=0, painted=0
  for(let i=0;i<a[2].length;i+=4){
    const delta=[0,1,2,3].map(n=>Math.abs(a[2][i+n]-b[2][i+n]))
    if(a[2][i+3] || b[2][i+3])painted++
    if(Math.max(...delta)>2)changed++
    sum+=delta.reduce((s,v)=>s+v,0)
  }
  assert.ok(painted>200)
  return {painted,changed,mean:sum/(4*painted)}
}
// Canvas 2D and GL round premultiplied edge pixels differently. For the
// software path retain raw errors and also compare visible colours on both
// opaque black and opaque white (the extrema for any flat background).
function compare(a,b) {
  const raw=diff(a,b)
  if(!fallback)return raw
  let visibleChanged=0,visibleMax=0
  for(let i=0;i<a[2].length;i+=4){
    const alpha=a[2][i+3],beta=b[2][i+3]
    let max=0
    for(let c=0;c<3;c++){
      const delta=Math.round(a[2][i+c]*alpha/255)-Math.round(b[2][i+c]*beta/255)
      max=Math.max(max,Math.abs(delta),Math.abs(delta-alpha+beta))
    }
    if(max>2)visibleChanged++
    visibleMax=Math.max(visibleMax,max)
  }
  return {...raw,visibleChanged,visibleMax}
}
function checkFrame(frame,label){
  const changes=fallback?frame.visibleChanged:frame.changed
  assert.ok(frame.mean<1 && changes/frame.painted<.01, label+' differs from official canvas')
}
async function compareSlider(page, frames, session, entry, theme, demo) {
  const tracks=frames.map(f=>f.locator('canvas').first())
  const read=async side=>tracks[side].evaluate((c,pro)=>{
    const group=c.parentElement.parentElement.parentElement
    const value=pro ? group.querySelector('.glass-counter').getAttribute('aria-label')
      : group.innerText.trim().split('\n').at(-1)
    return Number(value)
  },side===1)
  const results=entry[demo]={}
  const failures=[]
  const count=demo.endsWith('colors')?4:1
  await page.selectOption('#demo',demo)
  await frames[1].locator('.paired.'+demo).waitFor()
  for(const frame of frames)await frame.locator('canvas').nth(count-1).waitFor()
  await page.waitForTimeout(900)
  for(let i=0;i<count;i++){
    const pair=await Promise.all(frames.map(f=>f.locator('canvas').nth(i).boundingBox()))
    for(const key of ['y','width','height']) assert.equal(pair[0][key],pair[1][key],demo+' '+key+' '+i)
  }
  assert.equal(await tracks[1].getAttribute('data-renderer'),fallback?'canvas2d':'webgl2')
  const clip=await page.locator('#left').boundingBox()
  const actions=[
    ['rest',null,null,count===4?30:40],
    ['jump','touchStart',.57,57],
    ['scroll','touchCancel',null,count===4?30:40],
    ['press','touchStart',.57,57],
    ['right','touchMove',.85,85],
    ['dragCancel','touchCancel',null,85],
    ['hold','touchStart',.85,85],
    ['reverse','touchMove',.25,25],
    ['release','touchEnd',null,25]
  ]
  if(fixedClock){
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+1200))
    await page.clock.runFor(900)
  }
  const captures={}
  for(const [side,canvas] of tracks.entries()){
    const r=await canvas.boundingBox()
    const origin=await page.locator(side?'#right':'#left').boundingBox()
    const take=async name=>{
      const values=await readCanvas(canvas)
      if(!side)captures[name]=values
      else{
        const diff=compare(captures[name],values)
        console.log(theme,demo,name,diff)
        results[name].pixels=diff
        try{checkFrame(diff,demo+' '+name)}catch(e){failures.push(e.message)}
      }
      const x=Math.floor(origin.x), y=Math.floor(r.y-30)
      await page.screenshot({clip:{x,y,width:clip.width,height:112},
        path:join(dir,prefix+theme+'-'+demo+'-'+side+'-'+name+'.png')})
    }
    for(const [name,type,ratio,expected] of actions){
      if(type)await session.send('Input.dispatchTouchEvent',{type,
        touchPoints:ratio===null?[]:[{x:r.x+30+(r.width-60)*ratio,y:r.y+30,id:5}]})
      if(fixedClock) await page.clock.runFor(1600)
      else await page.waitForTimeout(1500)
      const actual=await read(side)
      const state=results[name]??={values:[]}
      state.values.push(actual)
      assert.equal(actual,expected,[theme,demo,side,name].join(' '))
      if(['rest','jump','right','dragCancel','hold','reverse','release'].includes(name))await take(name)
    }
  }
  if(fixedClock)await page.clock.resume()
  if(failures.length){console.error(failures);process.exitCode=1}
  else console.log('PASS',theme,demo,'live counter, scroll rollback, drag cancellation, reverse and release')
}
async function run(colorScheme){
  const p=await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,deviceScaleFactor:doubleDensity?2:1,colorScheme})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 45000)
  const left=p.frameLocator('#left'),right=p.frameLocator('#right')
  if(fallback)await p.addInitScript(port=>{
    if(location.port!==port)return
    const normal=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(name,...args){
      return name==='webgl2'?null:normal.call(this,name,...args)
    }
  },process.env.GLASS_KIT_PORT || '18774')
  if(fixedClock && sliderOnly)await p.clock.install()
  await p.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT || 18780)+'/#switch',{waitUntil:'domcontentloaded'})
  const entry=report[colorScheme]={}
  const snap=async name=>{
    await p.waitForTimeout(850)
    const box=await p.locator('#left').boundingBox()
    await p.screenshot({path:join(dir,prefix+colorScheme+'-pair-'+name+'.png'),clip:{x:box.x,y:box.y+64,width:846,height:452}})
  }
  if(sliderOnly){
    await p.selectOption('#choose','range-slider')
    const session=await p.context().newCDPSession(p)
    for(const demo of ['range-slider','range-slider-colors'])
      await compareSlider(p,[left,right],session,entry,colorScheme,demo)
    assert.deepEqual(errors,[])
    await p.close()
    return
  }
  const controls=[left.locator('[role=switch]'),right.locator('[role=switch]')]
  const tracks=[controls[0],right.locator('.glass-setting__track')]
  const lenses=tracks.map(t=>t.locator('canvas'))
  for(const lens of lenses)await lens.first().waitFor()
  await snap('switch')
  if(fallback)assert.equal(await lenses[1].first().getAttribute('data-renderer'),'canvas2d')
  const cdp=await p.context().newCDPSession(p)
  const state=async side=>{
    const el=tracks[side].first()
    const rect=await el.boundingBox()
    const touch=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:dx===undefined?[]:[{x:rect.x+rect.width/2+dx,y:rect.y+14,id:1}]})
    const images={}
    const shot=async k=>{
      // Independent animation loops can be a few frames apart even when
      // started by the same tap. Wait for the actual canvas to stop changing.
      await lenses[side].first().evaluate(async canvas=>{
        let identical=0,frames=0,last=''
        const start=performance.now()
        while(performance.now()-start<120000){
          await new Promise(r=>requestAnimationFrame(r))
          ++frames
          const frame=canvas.toDataURL()
          identical=last===frame?identical+1:0
          if(frames>=32 && identical>=12 && performance.now()-start>1000)return
          last=frame
        }
        throw Error('switch did not settle')
      })
      images[k]=await readCanvas(lenses[side].first())
      await p.screenshot({path:join(dir,prefix+colorScheme+'-'+(side?'pro':'official')+'-switch-'+k+'.png'),clip:{x:rect.x-22,y:rect.y-24,width:108,height:80}})
    }
    const check=async on=>assert.equal(await controls[side].first().getAttribute('aria-checked'),String(on))
    await check(true)
    await shot('on')
    await touch('touchStart',12)
    await shot('held')
    await touch('touchMove',1)
    await shot('middle')
    await touch('touchCancel')
    await check(true)
    await p.waitForTimeout(850)
    await touch('touchStart',12)
    await touch('touchMove',-12)
    await p.waitForTimeout(90) // allow the browser to dispatch the coalesced touchmove
    await touch('touchEnd')
    await shot('off')
    await check(false)
    // A short tap should produce more than two distinct rendered frames.
    // Playwright may wait for an actionable element before dispatching the
    // event. Start recording at pointerdown on both renderers.
    await lenses[side].first().evaluate(canvas=>{
      canvas.parentElement.addEventListener('pointerdown',()=>{
        const unique=new Set(), start=performance.now()
        canvas.playback=new Promise(resolve=>{
          let frames=0
          function sample(){
            unique.add(canvas.toDataURL())
            frames++
            const elapsed=performance.now()-start
            if(elapsed<1500 || (frames<24 && elapsed<8000))requestAnimationFrame(sample)
            else resolve(unique.size)
          }
          sample()
        })
      },{once:true,capture:true})
    })
    await el.tap()
    const frames=await lenses[side].first().evaluate(c=>c.playback)
    await check(true)
    assert.ok(frames>2,'tap did not animate: '+frames)
    entry[side?'proTapFrames':'officialTapFrames']=frames
    await el.tap()
    await p.waitForTimeout(85)
    await el.tap()
    await p.waitForTimeout(820)
    await check(true)
    assert.ok(diff(images.held,images.on).changed>120)
    assert.ok(diff(images.middle,images.held).changed>120)
    return images
  }
  const official=await state(0),pro=await state(1)
  for(const key in official)entry[key]=compare(official[key],pro[key])
  console.log(colorScheme,entry)
  for(const key of ['on','off','held','middle']){
    const frame=entry[key]
    checkFrame(frame,key+' switch')
  }
  await p.selectOption('#demo','switch-colors')
  for(const lens of lenses)await lens.nth(3).waitFor()
  await snap('colors')
  entry.colors=[]
  for(let i=0;i<4;i++)entry.colors.push(compare(...await Promise.all(lenses.map(els=>readCanvas(els.nth(i))))))
  for(const frame of entry.colors) {
    if(fallback)checkFrame(frame,'switch colors')
    else assert.equal(frame.changed,0)
  }
  if(switchOnly){
    assert.deepEqual(errors,[])
    await p.close()
    console.log('PASS',colorScheme,'switch and four colours')
    return
  }
  for(const component of ['checkbox','range-slider']) {
    await p.selectOption('#choose',component)
    for(const demo of [component,component+'-colors']) {
      if(await p.locator('#demo').inputValue()!==demo) await p.selectOption('#demo',demo)
      const check=component==='checkbox'
      const count=demo.endsWith('colors') ? 4 : check ? 2 : 1
      const roles=check ? '[role=checkbox]' : '[role=slider]'
      const a=left.locator('#root canvas'),b=right.locator('.'+demo+' canvas')
      await a.nth(count-1).waitFor()
      await b.nth(count-1).waitFor()
      await snap(demo)
      const frames=[]
      for(let i=0;i<count;i++) {
        const [first,second]=await Promise.all([readCanvas(a.nth(i)),readCanvas(b.nth(i))])
        if(fallback)assert.equal(await b.nth(i).getAttribute('data-renderer'),'canvas2d')
        frames.push(compare(first,second))
      }
      entry[demo]=frames
      console.log(demo,frames)
      for(const f of frames)checkFrame(f,demo)
      for(const frame of [left,right]) {
        if(check){
          for(let i=0;i<count;i++){
            const ctrl=frame.locator(roles).nth(i)
            const before=await ctrl.getAttribute('aria-checked')
            await ctrl.tap()
            await p.waitForTimeout(240)
            assert.notEqual(await ctrl.getAttribute('aria-checked'),before)
          }
        }else{
          for(let i=0;i<count;i++){
            const ctrl=frame.locator('canvas').nth(i)
            const original=await ctrl.evaluate(c=>c.toDataURL())
            const rect=await ctrl.boundingBox()
            const x=rect.x+rect.width/2, y=rect.y+30
            await p.touchscreen.tap(x+(i<2?96:-96),y)
            const changed=await ctrl.evaluate(async (canvas,initial)=>{
              const end=performance.now()+4500
              do {
                await new Promise(resolve=>requestAnimationFrame(resolve))
                if(canvas.toDataURL()!==initial)return true
              } while(performance.now()<end)
              return false
            },original)
            assert.ok(changed, [demo,frame===left?'official':'pro',i,'unchanged after tap'].join(' '))
          }
        }
      }
      await snap(demo+'-active')
    }
  }
  if(fallback){
    assert.deepEqual(errors,[])
    await p.close()
    console.log('PASS canvas2d',colorScheme)
    return
  }
  for(const name of ['card','input','select']){
    await p.selectOption('#choose',name)
    const r=right.locator('.glass-'+name+'-basic')
    await r.waitFor()
    await left.locator('#root > *').first().waitFor()
    await snap(name)
    if(name==='card'){
      const card=right.locator('.weather[data-glass-paint]')
      const canvas=card.locator('canvas')
      await canvas.waitFor()
      const before=await canvas.evaluate(c=>c.toDataURL())
      await p.waitForTimeout(600)
      assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),before)
      // Align the two independent marquees only after proving that the card repaints.
      for(const frame of [left,right]){
        const rows=frame.locator('[data-glass-marquee], .marquee .strip')
        assert.equal(await rows.count(),2)
        await rows.evaluateAll(nodes=>nodes.forEach(row=>row.getAnimations().forEach(a=>{ a.pause(); a.currentTime=3000 })))
      }
      await snap('card')
      assert.equal(await card.evaluate(c=>getComputedStyle(c).borderRadius),'28px')
      // Frosted cards cast the shadow in their shader. Only liquid cards
      // need a separate CSS shadow in the current React implementation.
      const reference=left.locator('[data-glass-host]').filter({hasText:'Istanbul'}).first()
      const cardText=el=>el.innerText.replace(/\s/g,'')
      assert.equal(await reference.evaluate(cardText),'Istanbul16°CloudyH:19°L:15°')
      assert.equal(await card.evaluate(cardText),await reference.evaluate(cardText))
      const shadows=el=>[getComputedStyle(el).boxShadow,...[...el.children].filter(child=>getComputedStyle(child).boxShadow!=='none').map(child=>getComputedStyle(child).boxShadow)]
      assert.equal(await card.getAttribute('data-surface'),'frosted')
      assert.ok(await card.evaluate(el=>el.hasAttribute('data-glass-face')))
      assert.deepEqual(await card.evaluate(shadows),await reference.evaluate(shadows))
    }else if(name==='input'){
      for(const frame of [left,right]){
        const input=frame.locator('input:visible').first()
        await input.tap()
        await input.fill('glass@example.test')
        await frame.getByText('Subscribe',{exact:true}).first().tap()
        await frame.getByText('Subscribed',{exact:true}).first().waitFor()
      }
      await snap('subscribed')
    }else{
      const a=left.locator('[data-glass-anchor]').first(),b=right.locator('#glass-city')
      const dims=async el=>el.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height,s.fontSize,s.fontWeight,s.paddingLeft,s.paddingRight]})
      entry.select=[await dims(a),await dims(b)]
      assert.deepEqual(entry.select[0],entry.select[1])
      await a.tap()
      await left.locator('[role=option]').first().waitFor()
      await snap('official-options')
      await b.tap()
      await right.locator('.mobile-select__option:visible').first().waitFor()
      await snap('options')
      const unselected=right.locator('.mobile-select__option:visible').first()
      assert.equal(await unselected.getAttribute('aria-pressed'),'false')
      assert.equal(await unselected.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)')
      for(const [trigger,list] of [[a,left.locator('[role=option]')],[b,right.locator('.mobile-select__option:visible')]]){
        if(!await list.first().isVisible())await trigger.tap()
        await list.nth(1).tap()
        assert.match(await trigger.innerText(),/Express/)
      }
      await snap('selected')
    }
  }
  for(const name of ['dropdown-menu','popover','search']){
    await p.selectOption('#choose',name)
    const r=right.locator('.glass-'+name+'-basic')
    await r.waitFor()
    await left.locator('#root > *').first().waitFor()
    await snap(name)
    if(name==='search'){
      const size=await r.locator('.mobile-search').evaluate(e=>[e.offsetWidth,e.offsetHeight])
      console.log('search',colorScheme,size)
      assert.deepEqual(size,[353,48])
    }
    for(const [frame,side] of [[left,'official'],[right,'pro']]){
      if(name==='search'){
        const input=frame.locator('input:visible').first()
        await input.tap()
        await input.fill('cal')
        const result=frame.locator(side==='official'?'[role=option]':'.mobile-search__suggestion').filter({hasText:'Calendar'}).first()
        await result.waitFor({timeout:Number(process.env.GLASS_TIMEOUT) || 9000})
        await snap(side+'-'+name)
        await result.tap()
        await p.waitForTimeout(500)
        if(side==='official')assert.match(await input.getAttribute('placeholder')||'',/Opened Calendar/)
        else await frame.locator('.uni-input-placeholder:visible,.glass-search__marquee:visible')
          .filter({hasText:'Opened Calendar. Search again'}).first().waitFor({timeout:Number(process.env.GLASS_TIMEOUT) || 7500})
      }else{
        const pop=name==='popover'
        const trigger=frame===left ? frame.locator('#root button').first() : frame.locator(pop?'#glass-pop':'#glass-drop')
        await trigger.tap()
        const item=frame.getByText(pop?'In an hour':'Duplicate',{exact:true}).last()
        await item.waitFor({timeout:Number(process.env.GLASS_TIMEOUT) || 9000})
        await snap(side+'-'+name)
        await item.tap()
        if(pop){
          await trigger.filter({hasText:/In\s*an\s*hour/}).waitFor()
          assert.match((await trigger.textContent()).replace(/\s/g,''),/Inanhour/)
        }else await item.waitFor({state:'hidden'})
      }
      console.log('PASS',colorScheme,name,side)
    }
  }
  for(const id of ['button','action-button','tabs','badge']){
    await p.selectOption('#choose',id)
    const hook={button:'.sample-btn','action-button':'.glass-action',tabs:'.distance',badge:'.month-label'}
    await right.locator(hook[id]).first().waitFor()
    await left.locator('#root > *').first().waitFor()
    await snap(id)
    if(id==='button'){
      const labels=['Continue','Publish','Delete','Cancel','Small','Medium','Large','Extra large']
      const sizes=[]
      for(const label of labels){
        const buttons=[left,right].map(f=>f.getByText(label,{exact:true}).first())
        const heights=[]
        for(const el of buttons){
          const host=el.locator('xpath=ancestor-or-self::*[self::uni-button or self::button][1]')
          heights.push(await host.evaluate(e=>e.offsetHeight))
          if(el===buttons[1] && label==='Cancel'){
            const box=await host.evaluate(e=>{
              const lens=e.querySelector('canvas[data-glass-lens]')
              return [lens?.offsetHeight, lens?.offsetTop, e.clientTop, e.offsetHeight]
            })
            assert.equal(box[0],box[3]+64,'button lens excludes the border')
            assert.equal(box[1]+box[2],-16,'button lens is offset by the border')
          }
          await host.tap()
        }
        sizes.push(heights)
      }
      entry.buttonHeights=sizes
      for (const pair of sizes) assert.equal(pair[0],pair[1])
      console.log('button heights',sizes)
    }
    if(id==='action-button'){
      for(const frame of [left,right]){
        const btn=frame===left ? frame.locator('#root button').first() : frame.locator('.glass-action')
        await btn.tap()
        await p.waitForTimeout(1800)
        await frame.getByText(/Start over/).first().tap()
      }
      await snap(id+'-reset')
    }
    if(id==='tabs'){
      for(const [label,value] of [['Week','52.1'],['Day','8.4'],['Month','214'],['Year','2,480']]){
        if(label!=='Week'){
          for(const frame of [left,right])await frame.getByText(label,{exact:true}).first().tap()
          await p.waitForTimeout(420)
        }
        for(const frame of [left,right]){
          await frame.getByText('Distance this '+label.toLowerCase(),{exact:true}).waitFor()
          await frame.getByText('km',{exact:true}).waitFor()
        }
        assert.equal(await left.locator('.t-reel + .sr-only').innerText(),value)
        assert.equal(await right.locator('.distance .glass-counter').getAttribute('aria-label'),value+'km')
      }
      await snap('counter')
      const bounds=await Promise.all([left.locator('[role=radio]').first(),right.locator('.mobile-segmented__option').first()].map(async node=>await node.count()?node.evaluate(el=>[el.parentElement.offsetWidth,el.offsetWidth]):[]))
      assert.deepEqual(bounds[0],bounds[1])
      entry.tabs=bounds
    }
  }
  await p.selectOption('#choose','date-reel')
  const dims=[]
  for(const f of [left,right]){
    await f.locator('[data-reel]').first().waitFor()
    dims.push(await f.locator('[data-reel]').evaluateAll(es=>es.map(e=>[e.dataset.reel,e.offsetWidth,e.offsetHeight])))
  }
  assert.equal(dims[0].length,5)
  assert.deepEqual(dims[0],dims[1])
  await p.waitForTimeout(1800)
  await snap('date-reel')
  for(const f of [left,right])await f.getByText('Monday, 9:00',{exact:true}).first().tap()
  await p.waitForTimeout(1900)
  await snap('date-reel-preset')
  const reelValues=()=>Promise.all([left,right].map(f=>f.locator('[role=spinbutton]').evaluateAll(es=>es.map(e=>e.getAttribute('aria-valuenow')))))
  const preset=await reelValues()
  assert.deepEqual(preset[0],preset[1])
  for(const f of [left,right])await f.locator('[role=spinbutton]').last().press('ArrowUp')
  await p.waitForTimeout(900)
  const moved=await reelValues()
  console.log('date-reel moved',moved)
  assert.deepEqual(moved[0],moved[1])
  assert.notDeepEqual(preset[1],moved[1])
  entry['date-reel']={dims,preset,moved}
  assert.deepEqual(errors,[])
  await p.close()
  console.log('PASS',colorScheme)
}
try{for(const theme of ['light','dark'])await run(theme)}
finally{
  writeFileSync(join(dir,fallback?prefix+'controls.json':'paired-controls.json'),JSON.stringify(report,null,2))
  await browser.close()
}
