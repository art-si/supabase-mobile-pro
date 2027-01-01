// Exercise both live renderers. Start preview-glass-reference and preview-mobile-controls glass first.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
const out = process.env.GLASS_AUDIT_DIR || join(import.meta.dirname, '../artifacts/glass-controls')
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const variants = ['tabs-vertical','tabs-icons','button-group-vertical','button-group-split','carousel-vertical','badge-inline','badge-dock','badge-colors','badge-palette','badge-tint','badge-product','accordion-tiles','action-button-reset','button-clear','button-corners','button-link','button-props','button-pull','button-scrim','card-widgets','dialog-alert','dialog-inline','dialog-stack','dropdown-menu-group','dropdown-menu-stretch','menu-options','menu-sides','slide-to-confirm-mirror','sweep-options','toast-custom','toast-types']
const errors = []
try {
  for (const colorScheme of ['light','dark']) {
    const page = await browser.newPage({viewport:{width:1040,height:980}, hasTouch:true,colorScheme})
    page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 60000)
    page.on('pageerror',e=>errors.push(e.message))
    const sides = ['left','right'].map(side=>page.frameLocator('#'+side))
    let first = true
    for (const name of process.argv.length>2 ? process.argv.slice(2) : variants) {
      const component = name.slice(0,name.lastIndexOf('-'))
      const demo = 'glass-'+name
      if (first) {
        await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT || 18780)+'/?demo='+demo+'#'+component,{waitUntil:'domcontentloaded'})
        first = false
      } else {
        if (await page.locator('#choose').inputValue()!==component) await page.selectOption('#choose',component)
        if (await page.locator('#demo').inputValue()!==demo) await page.selectOption('#demo',demo)
      }
      const [left,right]=sides
      await right.locator('.paired.'+demo).waitFor()
      const official = await (await page.locator('#left').elementHandle()).contentFrame()
      await official.waitForURL(url=>url.hash==='#'+demo,{waitUntil:'domcontentloaded'})
      await left.locator('#root > *').first().waitFor()
      const shot = async state => {
        await page.waitForTimeout(950)
        const box = await page.locator('#left').boundingBox()
        await page.screenshot({path:join(out,colorScheme+'-pair-'+name+state+'.png'),clip:{x:box.x,y:box.y,width:846,height:560}})
      }
      await shot('')
      const geometry = await Promise.all(sides.map(side=>side.locator('button,uni-button').evaluateAll(els=>els.filter(el=>el.clientWidth).map(el=>[el.getAttribute('aria-label')||el.innerText,el.offsetWidth,el.offsetHeight]))))
      console.log(colorScheme,name,JSON.stringify(geometry))
      try {
        if(component==='button'||variants.slice(0,5).includes(name)) assert.deepEqual(geometry[1].map(row=>row.slice(1)),geometry[0].map(row=>row.slice(1)),name+' control dimensions')
        let menuRect, menuColors
        for(const [index,side] of sides.entries()){
          const button = label => side.locator('[aria-label="'+label+'"]').last()
          const tap = target => target.tap({timeout:Number(process.env.GLASS_TIMEOUT) || 25000})
          const text = word=>side.getByText(word,{exact:true}).filter({visible:true}).first()
          const click = async word=>{await tap(text(word));await page.waitForTimeout(430)}
          const visible = word=>text(word).waitFor({timeout:Number(process.env.GLASS_TIMEOUT) || 6500})
          const checkToast = async () => {
            if(!index) return
            const toast=side.locator('.glass-toast[data-front]')
            // Read the resting card after its spring, not a frame of the overshoot.
            await toast.evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)))
            const rect=await toast.evaluate(el=>{const r=el.getBoundingClientRect();return [r.width,r.height,innerHeight-r.bottom]})
            const count=await side.locator('.glass-toast').count()
            assert.ok(count>=1 && count<=3)
            assert.ok(Math.abs(rect[0]-360)<1 && rect[1]>=56 && rect[1]<=96 && Math.abs(rect[2]-16-(count-1)*10)<1, 'Toast bounds '+rect)
          }
          const panel = async () => {
            if (name==='menu-options'||name==='dropdown-menu-group') {
              const target=name==='menu-options'?side.getByText(/^Refresh/).filter({visible:true}).last():text('Mute thread')
              await target.evaluate(async (el,grouped)=>{
                const host=el.closest('[data-glass-popup]')
                const list=el.closest('[data-glass-list],[role=menu],[role=listbox]')
                let stable=0, last=''
                for(let frame=0;frame<240;frame++){
                  await new Promise(requestAnimationFrame)
                  const rect=el.getBoundingClientRect()
                  const key=[rect.x,rect.y,rect.width,rect.height].join()
                  stable=last===key?stable+1:0
                  last=key
                  // The opacity settles before the morph finishes fitting the rows.
                  if(grouped && list?.style.getPropertyValue('--glass-zoom'))continue
                  if(stable>=6 && Number(host.style.getPropertyValue('--glass-out'))>=.999)return
                }
                throw Error('Popup or menu row did not finish opening')
              },name==='dropdown-menu-group')
            }
            await page.waitForTimeout(700)
            const b=await page.locator(index?'#right':'#left').boundingBox()
            await page.screenshot({path:join(out,colorScheme+'-'+name+(index?'-pro':'-official')+'.png'),clip:{x:b.x,y:b.y,width:393,height:700}})
          }
          if(name==='card-widgets'){
            await visible('Slow Liquid')
            const cards=side.locator(index?'.kit-widget-grid .glass-card':'#root [data-glass-host]')
            assert.equal(await cards.count(),3)
            for(const card of await cards.all()) await card.locator(':scope > canvas').first().waitFor({timeout:8000})
          } else if(component==='dialog'){
            const trigger=name==='dialog-inline'?'Share album':name==='dialog-stack'?'Close Draft':'Empty Trash'
            await click(trigger)
            await panel()
            await click(name==='dialog-inline'?'Not Now':'Cancel')
            await click(trigger)
            if(name==='dialog-alert') await tap(side.locator('[role=checkbox]').first())
            if(name==='dialog-alert'){
              const alert=side.locator('[role=alertdialog]').last()
              await tap(alert.getByText('Empty Trash',{exact:true}))
            } else await click(name==='dialog-inline'?'Copy Link':'Don’t Save')
            await visible(name==='dialog-inline'?'Link copied':name==='dialog-stack'?'Closed without saving':'Put them back')
            if(name==='dialog-stack'){
              await click('Closed without saving')
              await click(trigger)
              await click('Save')
              await visible('Saved and closed')
            }
          } else if(name==='menu-sides'){
            const triggers=side.locator(index?'.kit-sides .glass-menu__trigger':'#root button')
            assert.equal(await triggers.count(),4)
            for(const t of await triggers.all()){
              await tap(t)
              await visible('Duplicate')
              if((await t.getAttribute('aria-label'))?.toLowerCase().includes('left')) await panel()
              await click('Duplicate')
            }
          } else if(name==='menu-options'){
            await click('View')
            await panel()
            if(index){
              const last=side.locator('.glass-menu__option').last()
              assert.ok(await last.evaluate(item=>{
                const parent=item.closest('.mobile-sheet__body')
                return parent && item.getBoundingClientRect().bottom<=parent.getBoundingClientRect().bottom+1
              }), 'Last command is outside the visible menu')
              assert.equal(await side.locator('.glass-menu__dot').count(),1)
            }
            for(const word of ['Sidebar','Preview','Date modified','Size','Name','Refresh']){
              const item=word==='Refresh'?side.getByText(/^Refresh/).filter({visible:true}).last():text(word)
              if(!await item.isVisible()) await click('View')
              await tap(item)
              await page.waitForTimeout(480)
            }
          } else if(component==='dropdown-menu'){
            const opener=name==='dropdown-menu-group'?button('More'):side.locator(index?'.glass-menu__trigger':'#root button').first()
            if(name==='dropdown-menu-group')for(const word of ['Back','Archive','Report','Snooze'])await tap(side.getByRole('button',{name:word,exact:true}).first())
            await tap(opener)
            // The compositor can finish the fade before the button group
            // settles. Measure after both the touch hold and recoil.
            if(name==='dropdown-menu-group')await page.waitForTimeout(1700)
            await panel()
            if(name==='dropdown-menu-group'){
              const row=await text('Mute thread').evaluate(async el=>{
                const item=el.closest('[data-glass-item],button,uni-button,[role=menuitem]') ?? el
                const host=item.closest('[data-glass-popup]')
                for(let n=0;n<120 && parseFloat(host.style.getPropertyValue('--glass-out'))<.999;n++){
                  await new Promise(resolve=>requestAnimationFrame(resolve))
                }
                return [host,item].flatMap(node=>{
                  const {x,y,width,height}=node.getBoundingClientRect()
                  return [x,y,width,height]
                })
              })
              console.log('menu and item',colorScheme,index,row)
              if(!index)menuRect=row
              else assert.ok(row.every((v,i)=>Math.abs(v-menuRect[i])<1),name+' settled menu and row geometry')
            }
            if(name==='dropdown-menu-group'){
              const colors=await text('Mark as read').evaluate(el=>{
                const item=el.closest('[data-glass-item],button,uni-button,[role=menuitem]') ?? el
                // The kit uses OKLCH and the app uses RGB. Compare the same
                // painted sRGB bytes, including alpha, without a colour tolerance.
                const canvas=document.createElement('canvas')
                canvas.width=canvas.height=1
                const ctx=canvas.getContext('2d',{colorSpace:'srgb',willReadFrequently:true})
                const srgb=node=>{
                  const color=getComputedStyle(node).color
                  if(!CSS.supports('color',color))throw Error('Invalid menu colour '+color)
                  ctx.clearRect(0,0,1,1)
                  ctx.fillStyle=color
                  ctx.fillRect(0,0,1,1)
                  return Array.from(ctx.getImageData(0,0,1,1).data)
                }
                return {
                  tone:item.closest('[data-glass-tone]')?.dataset.glassTone,
                  title:srgb(el),
                  icon:srgb(item.querySelector('svg')),
                }
              })
              console.log('menu colors',colorScheme,index,colors)
              if(!index)menuColors=colors
              else assert.deepEqual(colors,menuColors)
            }
            await click(name==='dropdown-menu-group'?'Mute thread':'Duplicate')
          } else if(name==='toast-custom'){
            await click('New message')
            await visible('Hollis Grant')
            await checkToast()
            await panel()
            await click('Reply')
            await visible('Replying to Hollis Grant')
          } else if(name==='toast-types'){
            // A browser under load can take longer to acknowledge the tap
            // than a short-lived toast stays on screen. Start observing first.
            const show = (type,message)=>Promise.all([visible(message),tap(text(type))])
            for(const [type,message] of [['Success','Changes saved'],['Info','A new version is ready'],['Warning','Storage is almost full'],['Error','Changes not saved']]){
              await show(type,message)
              await page.waitForTimeout(430)
              await checkToast()
              if(type==='Error')await panel()
            }
            // Track rendered frames inside the child document. Waiting for
            // Playwright to read the geometry first could miss the result of
            // the two-second upload before the notification timed out.
            const upload = async (action, expected) => {
              const events = await side.locator('body').evaluateHandle((root,{selector,expected})=>{
                const start=performance.now()
                let loading, frame, timer
                const states=[]
                const done=new Promise(resolve=>{
                  const finish=outcome=>{
                    cancelAnimationFrame(frame)
                    clearTimeout(timer)
                    resolve({outcome,states})
                  }
                  const read=()=>{
                    const card=root.querySelector(selector)
                    if(card?.checkVisibility({opacityProperty:true,visibilityProperty:true})){
                      const rect=card.getBoundingClientRect()
                      const title=['Uploading photos…','Photos uploaded','Upload failed'].find(t=>card.innerText.includes(t))
                      if(title && rect.width && rect.height && rect.y<innerHeight && rect.bottom>0 && title!==states.at(-1)?.title){
                        states.push({title,ms:Math.round(performance.now()-start),width:card.offsetWidth,height:card.offsetHeight})
                        if(title==='Uploading photos…')loading=card
                        else if(loading)return finish(card!==loading?'replaced':title===expected?'updated':'wrong status')
                      }
                    }
                    frame=requestAnimationFrame(read)
                  }
                  timer=setTimeout(()=>finish('no transition'),30000)
                  frame=requestAnimationFrame(read)
                })
                return {done}
              },{selector:index?'.glass-toast[data-front]':'[data-glass-toast][data-front]',expected})
              try{
                await tap(text(action))
                const result=await events.evaluate(observer=>observer.done)
                console.log('upload',colorScheme,index,action,JSON.stringify(result))
                assert.equal(result.outcome,'updated',action+' '+expected)
                assert.deepEqual(result.states.slice(-2).map(item=>item.title),['Uploading photos…',expected])
                if(index)assert.ok(result.states.every(item=>Math.abs(item.width-360)<1 && item.height>=56 && item.height<=96))
              }finally{await events.dispose()}
            }
            await upload('Promise','Photos uploaded')
            await text('Photos uploaded').waitFor({state:'hidden'})
            await upload('Promise','Upload failed')
            await upload('Retry','Photos uploaded')
          } else if(name==='slide-to-confirm-mirror'){
            await click('Snooze')
            const b=await page.locator(index?'#right':'#left').boundingBox()
            const label=await text('Slide to stop').boundingBox()
            const cdp=await page.context().newCDPSession(page)
            const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:b.x+101+x,y:label.y+label.height/2}]})
            await touch('touchStart',0)
            for(let i=1;i<=10;i++){await touch('touchMove',i*20);if(i===4)await panel()}
            await touch('touchEnd',200)
            await visible('Stopped')
            await visible('Slide to stop')
            await cdp.detach()
          } else if(name==='sweep-options'){
            const swatches=side.locator('input[type=color]')
            assert.equal(await swatches.count(),4)
            for (const swatch of await swatches.all()) {
              const box=await swatch.boundingBox()
              assert.deepEqual([box.width,box.height],[36,36])
              assert.equal(await swatch.evaluate(el=>{
                const style=getComputedStyle(el),rect=el.getBoundingClientRect()
                return style.opacity==='1' && style.visibility==='visible' &&
                  el.ownerDocument.elementFromPoint(rect.x+18,rect.y+18)===el
              }),true,'The visible colour well must be the input itself')
            }
            await swatches.first().fill('#abcd25')
            await side.getByText(/#abcd25/).waitFor()
            const pressed=()=>side.locator('[aria-label="Colours"] [aria-pressed="true"]').allTextContents()
            await click('Kit')
            assert.deepEqual(await pressed(),['Kit'])
            await side.getByText(/colors: null/).waitFor()
            await swatches.first().fill('#123456')
            await side.getByText(/#123456/).waitFor()
            await swatches.first().fill('#35d6f2')
            await side.getByText(/#35d6f2/).waitFor()
            assert.deepEqual(await pressed(),[])
            for(const choice of ['Kit','Green','Ocean','Sunset','Candy','Mono']){
              await click(choice)
              assert.deepEqual(await pressed(),[choice])
            }
            for(const choice of ['Top','Bottom','Left','Right','Button']){
              await click(choice)
              const from=choice==='Button'?'center':choice.toLowerCase()
              await side.getByText(new RegExp("sweepFrom\\(button, '"+from+"'\\)")).waitFor()
            }
            await click('Play')
            await visible('Page two')
            await page.waitForTimeout(1500)
            await click('Play it back')
            await visible('Page one')
          } else if(component==='button'){
            const buttons=side.locator('button,uni-button,a[href]')
            assert.equal(await buttons.count(),geometry[0].length+(name==='button-link'?1:0))
            if(name==='button-link'){
              assert.equal(await buttons.first().getAttribute('href'),index===0?'/docs':'https://liquidglass.onemorethink.dev/docs')
              await buttons.first().evaluate(el=>el.addEventListener('click',ev=>{ev.preventDefault();el.dataset.hit='yes'},{once:true}))
            }
            for(const button of await buttons.all()) await tap(button)
            if(name==='button-link')assert.equal(await buttons.first().getAttribute('data-hit'),'yes')
            if(name==='button-pull'||name==='button-props'){
              const moving=name==='button-pull'?[1]:[16,17]
              for(const pos of moving){
                const el=buttons.nth(pos)
                await el.evaluate(e=>e.scrollIntoView({block:'center'}))
                await page.waitForTimeout(450)
                const b=await el.boundingBox()
                const x=b.x+b.width/2, y=b.y+b.height/2
                await page.mouse.move(x,y)
                await page.mouse.down()
                // Observe the settled value, even when a slow GPU only
                // produces a few spring steps during a fixed wall-clock wait.
                const held=await el.evaluate(async e=>{
                  const start=performance.now()
                  let stable=0,prev=0
                  while(stable<4 && performance.now()-start<12000) {
                    await new Promise(requestAnimationFrame)
                    const scale=parseFloat(getComputedStyle(e).scale)
                    stable=scale>1 && Math.abs(prev-scale)<.0002 ? stable+1 : 0
                    prev=scale
                  }
                  return prev
                })
                const limit=1+Math.min(.08,12/(await el.evaluate(e=>e.offsetWidth)))
                console.log(name,index,pos,'held',held,limit)
                assert.ok(Math.abs(held-limit)<.008,'button press scale '+held+' expected '+limit)
                await page.mouse.move(x+b.width/2+36,y+9,{steps:7})
                await page.waitForTimeout(480)
                const offset=await el.evaluate(e=>e.style.translate)
                console.log(name,index,pos,'pull',offset,await el.getAttribute('data-pull'),await el.getAttribute('data-glass-host'))
                await page.mouse.up()
                assert.equal(!!offset,pos!==17)
                const release=await el.evaluate(async e=>{
                  const start=performance.now()
                  let frames=0
                  while(e.style.translate && performance.now()-start<12000) {
                    await new Promise(requestAnimationFrame)
                    frames++
                  }
                  const [x,y=0]=(e.style.translate||'0').split(/\s+/).map(parseFloat)
                  return {x,y,frames,ms:Math.round(performance.now()-start)}
                })
                console.log(name,index,pos,'release',release)
                assert.ok(Math.hypot(release.x,release.y)<.1,'lens did not settle within 0.1 CSS px')
              }
            }
          } else if(component==='badge'){
            const drops = side.locator(index?'.glass-badge > canvas':'#root [data-glass-host] > canvas')
            const count = name==='badge-palette'?6:name==='badge-colors'?3:1
            await drops.nth(count-1).waitFor({timeout:8000})
            assert.equal(await drops.count(),count)
            const first=await drops.first().evaluate(el=>el.toDataURL())
            await drops.first().evaluate(el=>{
              const b=el.getBoundingClientRect()
              if(!b.width||!b.height)throw Error('empty badge canvas')
            })
            await page.waitForTimeout(350)
            assert.notEqual(await drops.first().evaluate(el=>el.toDataURL()),first,'marquee should move')
            if(name==='badge-dock')for(const label of ['Home','Search','Library','Store'])await tap(button(label))
          } else if(name==='action-button-reset'){
            const actions=side.locator(index?'.glass-action':'button')
            await tap(actions.first())
            await actions.first().locator(index?'.glass-action__label':'[role=status]').filter({hasText:'Added'}).waitFor({state:'attached',timeout:5000})
            await tap(actions.last())
            await actions.last().locator(index?'.glass-action__label':'[role=status]').filter({hasText:'Not sent, retry'}).waitFor({state:'attached',timeout:5000})
            await actions.first().and(side.locator(index?':not([aria-disabled=true])':'[data-state=idle]')).waitFor({timeout:5200})
            await tap(actions.last())
            await actions.last().locator(index?'.glass-action__label':'[role=status]').filter({hasText:'Sending'}).waitFor({state:'attached',timeout:3000})
          } else if(name==='accordion-tiles'){
            const triggers=side.locator(index?'.glass-fold__trigger':'button[aria-expanded]')
            assert.equal(await triggers.count(),4)
            for(const pos of [1,2,3,0]){
              await tap(triggers.nth(pos))
              await page.waitForTimeout(500)
              assert.equal(await triggers.nth(pos).getAttribute('aria-expanded'),'true')
            }
          } else if(component==='tabs'){
            const tabs = side.locator(index?'.mobile-segmented__option':'button')
            const count = name==='tabs-icons'?3:4
            assert.equal(await tabs.count(),count)
            for(let i=0;i<count;i++){
              await tap(tabs.nth(i))
              await page.waitForTimeout(150)
              const active = await tabs.nth(i).evaluate(el=>el.getAttribute('aria-pressed')||el.getAttribute('aria-checked')||el.getAttribute('aria-selected'))
              assert.equal(active,'true')
            }
            if(name==='tabs-vertical'){
              const a=await tabs.last().boundingBox(), b=await tabs.first().boundingBox()
              await page.mouse.move(a.x+a.width/2,a.y+20)
              await page.mouse.down()
              await page.mouse.move(b.x+b.width/2,b.y+20,{steps:9})
              await page.waitForTimeout(350)
              await page.mouse.up()
              await side.getByText('Move, align and resize layers',{exact:true}).waitFor({timeout:5000})
            }
          } else if(name==='button-group-vertical'){
            for(const action of ['Zoom in','Zoom in','Zoom out','Zoom out','Zoom out','Zoom out','My location']) await tap(button(action))
            await side.getByText('Zoom 1',{exact:true}).waitFor({timeout:3000})
            assert.ok(await button('Zoom out').isDisabled())
          } else if(name==='button-group-split'){
            const buttons=side.locator(index?'uni-button':'button')
            assert.equal(await buttons.count(),12)
            for(const b of await buttons.all()) await tap(b)
          } else if(name==='carousel-vertical'){
            const dots=side.locator(index?'.glass-carousel__step':'[aria-label^="Slide "]')
            assert.equal(await dots.count(),7)
            await tap(dots.nth(4))
            await page.waitForTimeout(700)
            const play=side.locator(index?'.glass-carousel__play':'button').first()
            await tap(play)
            await page.waitForTimeout(420)
            await tap(play)
            await tap(dots.nth(3))
            await page.waitForTimeout(800)
            assert.ok(await dots.nth(3).evaluate(el=>el.matches('[aria-pressed="true"],[aria-current="true"],[data-current],[data-selected],[aria-selected="true"]')))
          }
        }
        await shot('-after')
        console.log('PASS',colorScheme,name)
      }catch(e){errors.push(name+' '+e.message);console.log('FAIL',name,e.message.slice(0,280));await shot('-error')}
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
