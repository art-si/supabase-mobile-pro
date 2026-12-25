// Local fishing H5 preview only. Use an isolated account and intercept external requests.
import { chromium } from 'playwright'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const out=join(import.meta.dirname,'../artifacts/glass-controls')
const base='http://127.0.0.1:18776'
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'}:{})
try {
 const cases=process.argv[2] && process.argv[2]!=='--species' ? [[Number(process.argv[2]),process.argv[3]||'light']] : [[320,'dark'],[393,'dark'],[393,'light']]
 for (const [width,scheme] of cases) await check(width,scheme)
} finally { await browser.close() }

async function check(width,scheme) {
const errors=[]
const c=await browser.newContext({viewport:{width,height:width===320?640:852},isMobile:true,hasTouch:true,deviceScaleFactor:1,colorScheme:scheme})
const p=await c.newPage()
p.on('pageerror',e=>{console.error(e.message.slice(0,180));errors.push(e.message)})
p.setDefaultTimeout(60000)
await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}}))
 await c.addInitScript(()=>localStorage.setItem('dyj.auth.v1',JSON.stringify({type:'object',data:{access_token:'phone-audit-fixture',refresh_token:'fixture',expires_at:Date.now()/1000+3600,user:{id:'12345678-abcd-4567-89ab-123456789abc'}}})))
 try {
  const mark=scheme+'-'+width
  const wait=ms=>p.waitForTimeout(ms)
  const shot=async name=>p.screenshot({path:out+'/drawer-'+mark+'-'+name+'.png'})
  if(process.argv.includes('--species')) {
    if(width===320) await p.emulateMedia({reducedMotion:'reduce'})
    return await checkSpecies(p,mark,wait,shot,errors)
  }
  await p.goto(base+'/?probe='+mark+'#/pages/water-report/index',{waitUntil:'domcontentloaded',timeout:125000})
  await p.locator('#report-kind').first().waitFor({timeout:95000}).catch(()=>{})
  await p.waitForFunction(()=>document.querySelector('#report-kind[data-glass-ready]'),null,{timeout:70000})
  await wait(700)
  console.log('water',p.url(),(await p.locator('body').innerText()).slice(0,180))
  const geo=async sel=>p.locator(sel).evaluateAll(els=>els.slice(0,16).map(e=>{const r=e.getBoundingClientRect();return [e.id||e.className.slice(0,38),r.x,r.y,r.width,r.height,e.hasAttribute('data-glass-ready'),e.dataset.glassHost]}))
  console.log('controls',await geo('.mobile-picker-trigger,.mobile-action.primary,.mobile-action.secondary,.mobile-workspace .panel'))

  const card=p.locator('#report-kind-group').locator('..')
  const mapButton=p.locator('#report-map-group .mobile-action')
  console.log('card, action', await card.evaluate(e=>[getComputedStyle(e).borderRadius,getComputedStyle(e).boxShadow]),await mapButton.evaluate(e=>[getComputedStyle(e).height,e.dataset.glassHost]))
  const sheet=p.locator('.mobile-sheet-frame:visible').last()
  const movement=async()=>p.evaluate(()=>window.drawerSamples)
  await p.evaluate(()=>{
    window.drawerSamples=[]
    document.addEventListener('transitionrun',e=>{
      if(e.propertyName!=='transform' || !e.target.matches('.mobile-sheet-frame--picker .mobile-sheet-frame__surface'))return
      const el=e.target, opened=el.parentElement.classList.contains('mobile-sheet-frame--raised')
      const sample={opened,frames:[],curve:getComputedStyle(el).transitionTimingFunction}
      window.drawerSamples.push(sample)
      const record=()=>{
        const box=el.getBoundingClientRect()
        sample.frames.push([Math.round(box.y),Math.round(box.width)])
        if(sample.frames.length<50 && el.isConnected && box.width && el.getAnimations().length) requestAnimationFrame(record)
      }
      record()
    })
  })
  const untilClosed=async()=>{await sheet.waitFor({state:'hidden',timeout:6500});await wait(350)}
  const open=async(id,name=id)=>{
    const trigger=p.locator('#'+id+'.mobile-picker-trigger').first()
    await trigger.evaluate(el=>el.scrollIntoView({block:'center'}))
    await wait(480)
    const dropdown=id==='report-kind'
    if(dropdown) await p.waitForFunction(id=>document.getElementById(id)?.hasAttribute('data-glass-ready'),id,{timeout:35000})
    await trigger.tap()
    await sheet.waitFor({timeout:15000})
    if(dropdown) await p.waitForFunction(()=>{const el=document.querySelector('[data-glass-popup]:not([data-glass-off])');return el?.querySelector(':scope>canvas')?.width>1 && Number(el.style.getPropertyValue('--glass-out'))>=.99},null,{timeout:16000})
    await wait(840)
    const panel=sheet.locator('.mobile-sheet-frame__surface')
    // Sample the resting sheet, after the transform spring stops stretching its footer.
    if (!dropdown) await panel.evaluate(async el => {
      const motion = el.getAnimations().filter(a => a.transitionProperty === 'transform')
      await Promise.all(motion.map(a => a.finished))
    })
    const box=await panel.boundingBox(),anchor=await trigger.boundingBox()
    const gap=Math.max(box.y-anchor.y-anchor.height,anchor.y-box.y-box.height)
    console.log(name,JSON.stringify({box,anchor,gap}),await geo('.mobile-sheet__body,.mobile-sheet__footer'))
    if (!dropdown && id!=='report-region') {
      const actions=await sheet.locator('.mobile-sheet__footer .mobile-action').evaluateAll(nodes=>nodes.map(e=>{
        const r=e.getBoundingClientRect(),s=getComputedStyle(e)
        return [r.left,r.right,r.height,s.borderRadius,s.overflow,Math.round(r.bottom)]
      }))
      assert.equal(actions.length,2)
      assert.ok(actions[0][1]<actions[1][0])
      for (const [x,end,height,radius,overflow,bottom] of actions) {
        assert.ok(x>=0 && end<=width && height>=44 && bottom<=p.viewportSize().height,JSON.stringify({width,actions}))
        assert.equal(radius,'999px')
        assert.equal(overflow,'clip')
      }
    }
    if(name==='report-time'||name==='report-time-time'){
      const edges=await sheet.locator('.mobile-sheet__footer canvas').evaluateAll(nodes=>nodes.map((canvas,i)=>{
        const ctx=canvas.getContext('2d')
        const data=ctx.getImageData(0,0,canvas.width,canvas.height).data
        const y=Math.round(canvas.parentElement.getBoundingClientRect().height/2 -parseFloat(canvas.style.top))
        const x=i===0?canvas.width-2:1
        return data[(y*canvas.width+x)*4+3]
      }))
      console.log(name,'outer edge alpha',edges)
      assert.equal(edges.length,2)
      assert.ok(edges.every(alpha=>alpha<64),'glass buttons bridged at rest')
      const interior=await sheet.locator('.mobile-sheet__footer canvas').evaluateAll(nodes=>nodes.map(canvas=>{
        const ctx=canvas.getContext('2d')
        const left=-parseFloat(canvas.style.left),top=-parseFloat(canvas.style.top)
        const {clientWidth:w,clientHeight:h}=canvas.parentElement
        const bytes=ctx.getImageData(left+24,top+10,w-48,h-20).data
        let min=255
        for(let i=3;i<bytes.length;i+=4) min=Math.min(min,bytes[i])
        return min
      }))
      console.log(name,'inner min alpha',interior)
      assert.ok(interior.every(alpha=>alpha>127),'underlying button punched through the drawer')
      const tint=await sheet.locator('.mobile-sheet__footer canvas').last().evaluate(canvas=>{
        const ctx=canvas.getContext('2d')
        return Array.from(ctx.getImageData(canvas.width/2,40,1,1).data)
      })
      assert.ok(tint[1]>tint[0]+20,'confirm button lost tint '+tint)
      const paints=await sheet.locator('.mobile-sheet__footer canvas').evaluateAll(nodes=>nodes.map(canvas=>canvas.toDataURL()))
      paints.forEach((png,i)=>writeFileSync(join(out,'drawer-'+mark+'-'+name+'-paint-'+i+'.png'),Buffer.from(png.split(',')[1],'base64')))
    }
    await shot(name)
    assert.ok(box.x>=0 && box.x+box.width<=p.viewportSize().width+1 && box.y>=0 && box.y+box.height<=p.viewportSize().height+1)
    if(!dropdown){
      assert.ok(await sheet.evaluate(el=>el.matches('.mobile-sheet-frame--raised.mobile-sheet-frame--picker:not(.mobile-sheet-frame--menu)')))
      assert.equal(await panel.getAttribute('data-glass-popup'),null)
      assert.equal(await sheet.locator('.mobile-sheet__header:visible').count(),1)
      assert.ok(Math.abs(box.y+box.height-p.viewportSize().height)<1 && Math.abs(box.width-p.viewportSize().width)<1 && Math.abs(box.x)<1)
      assert.ok(await sheet.locator('.mobile-sheet-frame__scrim').evaluate(el=>getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)'))
      return trigger
    }
    assert.ok(Math.abs(gap-12)<2,'picker gap '+gap)
    assert.equal(await sheet.locator('.mobile-sheet__header:visible').count(),0)
    assert.ok(await sheet.locator('.mobile-sheet-frame__scrim').evaluate(el=>getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)'))
    return trigger
  }
  const kind=await open('report-kind')
  const selected=sheet.locator('.mobile-select__option--selected')
  const checkSelection=async text=>{
    assert.equal(await selected.count(),1)
    assert.equal(await sheet.locator('.mobile-selection-mark--selected').count(),1)
    const geometry=await selected.locator('.mobile-selection-mark__ink').evaluate(el=>{
      const box=el.getBoundingClientRect(), row=el.closest('.mobile-select__option').getBoundingClientRect()
      return [Number(getComputedStyle(el).opacity), row.right-box.right, Math.abs(box.top+box.height/2-row.top-row.height/2)]
    })
    console.log('tick opacity, right inset, vertical drift',geometry)
    assert.ok(geometry[0]===1 && geometry[1]>=12 && geometry[1]<=18 && geometry[2]<1)
    assert.equal((await selected.innerText()).trim(),text)
    const row=await selected.evaluate(e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.fontWeight,s.borderRadius,e.offsetHeight]})
    console.log('selection',row)
    if (row[0]==='rgba(0, 0, 0, 0)') console.log('matching rules', await selected.evaluate(e=>{
      const styles=[]
      function visit(list){
        for(const s of list){
          if(s.cssRules) visit(s.cssRules)
          if(s.selectorText&&e.matches(s.selectorText)&&s.style.backgroundColor)styles.push([s.selectorText.slice(-180),s.style.backgroundColor,s.style.getPropertyPriority('background-color')])
        }
      }
      for(const sheet of document.styleSheets)try{visit(sheet.cssRules)}catch{}
      return [getComputedStyle(e).getPropertyValue('--glass-option-highlight'),styles]
    }))
    assert.deepEqual(row,[mark.startsWith('dark')?'rgba(255, 255, 255, 0.12)':'rgba(0, 0, 0, 0.08)','600','16px',40])
    assert.equal(await sheet.locator('.mobile-select__option').count(),4)
  }
  await checkSelection('疑似电鱼')
  // Inspect the new mark while the menu is closing, before reopening can recreate it.
  await sheet.evaluate(el=>{
    window.selectionMotion=[]
    el.addEventListener('animationstart',e=>{
      if(!e.target.matches('.mobile-selection-mark__ink--visible'))return
      const ink=e.target, row=ink.closest('.mobile-select__option')
      const sample={text:row.innerText.trim(),animation:e.animationName,frames:[]}
      window.selectionMotion.push(sample)
      const start=performance.now()
      const measure=()=>{
        const box=ink.getBoundingClientRect()
        if(!ink.isConnected || !box.width)return
        sample.frames.push([Math.round(performance.now()-start),Number(getComputedStyle(ink).opacity),box.width])
        if(performance.now()-start<400)requestAnimationFrame(measure)
      }
      measure()
    })
  })
  await sheet.getByText('疑似违规网捕',{exact:true}).tap()
  await untilClosed()
  const marks=await p.evaluate(()=>window.selectionMotion)
  console.log('changing selection',JSON.stringify(marks))
  assert.equal(marks.length,1)
  assert.equal(marks[0].text,'疑似违规网捕')
  assert.match(marks[0].animation,/^selection-in/)
  assert.ok(marks[0].frames.some(([,opacity,w])=>opacity>=.95 && w>=20))
  await open('report-kind','selected')
  await checkSelection('疑似违规网捕')
  await p.keyboard.press('Escape')
  await untilClosed()
  await shot('clear')
  const clear=p.locator('#report-kind-group .mobile-select__clear')
  await clear.tap()
  await wait(380)
  assert.match(await kind.innerText(),/选择疑似问题/)
  assert.equal(await clear.count(),0)
  assert.equal(await sheet.count(),0)
  await open('report-kind','empty')
  assert.equal(await selected.count(),0)
  assert.equal(await sheet.locator('.mobile-selection-mark--selected').count(),0)
  assert.equal(await sheet.locator('.mobile-select__option').count(),4)
  await sheet.getByText('其他水域问题',{exact:true}).tap()
  await untilClosed()
  await open('report-region')
  const search=sheet.locator('input:visible').first()
  await search.tap()
  await search.fill('蔡甸')
  const result=sheet.locator('.mobile-city-picker__city').filter({hasText:'蔡甸'}).first()
  await result.waitFor({timeout:5000})
  await wait(500)
  await shot('search')
  await result.tap()
  await untilClosed()
  assert.match(await p.locator('#report-region').innerText(),/蔡甸/)
  const date=await open('report-time')
  const old=await date.innerText()
  await sheet.locator('.mobile-calendar__step').first().tap()
  await wait(450)
  await sheet.locator('.mobile-calendar__day').nth(8).tap()
  await sheet.locator('.mobile-calendar__action--cancel').tap()
  await untilClosed()
  assert.equal(await date.innerText(),old)
  await open('report-time','date-again')
  await sheet.locator('.mobile-calendar__step').first().tap()
  await wait(450)
  await sheet.locator('.mobile-calendar__day').nth(8).tap()
  await sheet.locator('.mobile-calendar__action--confirm').tap()
  await untilClosed()
  assert.notEqual(await date.innerText(),old)
  const time=await open('report-time-time')
  const minutes=sheet.locator('[role="spinbutton"]').last()
  const previous=await minutes.getAttribute('aria-valuenow')
  await minutes.press('ArrowDown')
  await wait(580)
  assert.notEqual(await minutes.getAttribute('aria-valuenow'),previous)
  console.log('minute',previous,await minutes.getAttribute('aria-valuenow'))
  await sheet.locator('.mobile-time__button').last().tap()
  await untilClosed()
  console.log('confirmed',await date.innerText(),await time.innerText())
  await p.locator('#report-media-group').evaluate(el=>el.scrollIntoView({block:'center'}))
  await wait(550)
  await shot('buttons')
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.locator('#report-time-time.mobile-picker-trigger').tap()
  await sheet.locator('.mobile-sheet__close').waitFor()
  // The global reduced-motion rule uses a 0.01ms transition for end events.
  const duration=await sheet.locator('.mobile-sheet-frame__surface').evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration))
  assert.ok(duration<=0.00001)
  await sheet.locator('.mobile-sheet__close').tap()
  await untilClosed()
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.locator('#report-kind').evaluate(el=>el.scrollIntoView({block:'center'}))
  await wait(550)
  await shot('cards')
  const trace=await movement()
  console.log('motion',JSON.stringify(trace))
  assert.ok(trace.every(s=>s.frames.every(([,w])=>w===0||w===width)),'sheet width changed during translation')
  for(const state of [true,false]) assert.ok(trace.some(t=>t.opened===state && t.curve.includes('linear(')), 'missing drawer transition')
  assert.deepEqual(errors,[])
  console.log('PASS',mark)
 }catch(e){
   console.error(e)
   await shotFailure()
   throw e
 }finally{await c.close()}
async function shotFailure(){await p.screenshot({path:join(out,'drawer-'+scheme+'-'+width+'-failed.png'),timeout:45000}).catch(()=>{})}
}

// Reuse the isolated fishing session for the compose form, without publishing.
async function checkSpecies(p,mark,wait,shot,errors){
  await p.goto(base+'/?selection='+mark+'#/pages/post/compose',{waitUntil:'domcontentloaded',timeout:110000})
  const details=p.locator('.details-toggle:visible').first()
  await details.waitFor({timeout:30000})
  if(await details.getAttribute('aria-expanded')!=='true') await details.tap()
  const trigger=p.locator('#species')
  await trigger.waitFor({timeout:12000})
  const rows=p.locator('.mobile-multi-choice__option:visible')
  const checked=p.locator('.mobile-multi-choice__option[aria-checked=true]:visible')
  const open=async()=>{
    await trigger.evaluate(el=>el.scrollIntoView({block:'center'}))
    await wait(450)
    await trigger.tap()
    await rows.first().waitFor({timeout:10000})
    await wait(720)
  }
  const check=async count=>{
    await wait(430)
    assert.equal(await checked.count(),count)
    const marks=checked.locator('.mobile-selection-mark__ink--visible')
    assert.equal(await marks.count(),count)
    assert.ok(await marks.evaluateAll(nodes=>nodes.every(el=>getComputedStyle(el).opacity==='1')))
  }
  await open()
  const names=(await rows.allInnerTexts()).slice(0,2)
  await rows.first().tap()
  await rows.nth(1).tap()
  await check(2)
  await shot('species')
  await p.locator('.mobile-multi-choice__confirm:visible').tap()
  await rows.first().waitFor({state:'hidden'})
  await wait(400)
  assert.ok((await trigger.innerText()).includes(names[0]))
  await open()
  await check(2)
  await rows.first().tap()
  await check(1)
  await shot('species-cancel')
  await p.keyboard.press('Escape')
  await rows.first().waitFor({state:'hidden'})
  assert.ok((await trigger.innerText()).includes(names[0]))
  assert.deepEqual(errors,[])
  console.log('PASS',mark,names)
}
