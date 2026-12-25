import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'

const receipt=process.argv.includes('--receipt')
if(receipt) process.env.TMS_AUDIT_PHASE='expense-ocr'
process.env.TMS_AUDIT_FIXTURE='1'
process.env.TMS_AUDIT_EXPENSE_SEARCH='1'
const {useAuditFixture,fixtureAccount,fixturePassword}=await import('../modules/supabase-mobile-tms-driver/scripts/audit-fixture.mjs')
const base=(process.env.TMS_AUDIT_BASE || 'http://127.0.0.1:18772').replace(/\/$/,'')
const dir=join(import.meta.dirname,'../artifacts/glass-controls')
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
try{
const before = process.env.TMS_CAPTURE_BEFORE === '1'
for(const [colorScheme,width] of before ? [['light',393]] : [['light',393],['dark',393],['dark',320]]){
 const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width,height:width===320?640:852},colorScheme,reducedMotion:width===320?'reduce':'no-preference'})
 await useAuditFixture(ctx,base)
 await ctx.addInitScript(()=>localStorage.setItem('tms-driver-theme','indigo'))
 const p=await ctx.newPage()
 const errors=[]
 p.on('pageerror',error=>errors.push(error.message))
 p.setDefaultTimeout(50000)
 const prefix=(before?'before-':'')+colorScheme+'-'+width+'-expense-'
 const snap=async name=>{await p.waitForTimeout(700);await p.screenshot({path:join(dir,prefix+name+'.png')})}
 try{
 await p.goto(base+'/#/pages/login/index',{waitUntil:'domcontentloaded',timeout:130000})
 await p.locator('input').first().fill(fixtureAccount)
 await p.locator('input').nth(1).fill(fixturePassword)
 await p.locator('.login-form__button').first().click()
 await p.locator('.bottom-nav__bar:visible').first().waitFor()
 await p.goto(base+'/?audit=1#/pages/waybill/expense?id=9ca1a6d0-a3f9-45fb-adea-53ffbddf3715'+(receipt?'':'&create=1'),{waitUntil:'domcontentloaded',timeout:90000})

 if(receipt) {
   await checkReceipt(p,snap)
   assert.deepEqual(errors,[])
   console.log('PASS',prefix,'receipt')
   continue
 }
 const dialog=p.getByRole('dialog',{name:'新增费用上报',exact:true})
 const field=n=>dialog.locator('#expense-'+n)
 const upload=dialog.locator('.mobile-evidence__add')
 const btn=dialog.locator('.mobile-dock__action')
 const cards=dialog.locator('.expense-field')
 await field('amount').waitFor()
 await p.waitForTimeout(920)
 const scroll=async n=>cards.first().evaluate((el,n)=>{
   for(let node=el.parentElement;node;node=node.parentElement){
     if (node.scrollHeight>node.clientHeight+5 && /auto|scroll/.test(getComputedStyle(node).overflowY)) {
       node.scrollTop=n
       return node.scrollTop
     }
   }
   throw Error('No form scroller')
 },n)
 await snap('top')
 if (!before && width===393) {
   await cards.first().locator(':scope > canvas[data-glass-lens]').waitFor()
   assert.equal(await cards.first().evaluate(el=>el.dataset.glassHost),'card')
   const controls=dialog.locator('.mobile-field__input-wrap--single[data-glass-paint] .mobile-field__control')
   await controls.first().waitFor()
   const borders=await controls.evaluateAll(nodes=>nodes.map(el=>{
     const css=getComputedStyle(el)
     return [css.borderTopWidth,css.transitionDuration]
   }))
   for (const row of borders) assert.deepEqual(row,['0px','0s'], 'An input border can flash on the first glass frame')
 }
 const state=async()=>dialog.evaluate(d=>{
   const info=e=>{
     const s=getComputedStyle(e), r=e.getBoundingClientRect()
     return [e.id||e.classList[0],r.width,r.height,s.borderRadius,s.getPropertyValue('--glass-inset-field').trim(),e.dataset.glassHost||e.dataset.glassAnchor||'',s.backgroundColor,s.fontSize]
   }
   return [...d.querySelectorAll('.expense-field,.mobile-field__input-wrap,.mobile-field__textarea-wrap,.mobile-picker-trigger,.mobile-evidence__add,.mobile-dock__action')].map(info)
 })
 const values=await state()
 console.log(prefix,JSON.stringify(values))
 assert.ok(await scroll(82)>0)
 await snap('match')
 await scroll(3000)
 await snap('bottom')
 if(before)continue
 for(const [name,w,h,r,token] of values){
   assert.ok(w>0 && h>=44,name)
   if(name==='expense-field')assert.equal(r,'28px')
   if(name==='mobile-field__input-wrap'||name.startsWith('expense-') && name!=='expense-field'){
     assert.equal(token,'1')
     if(h<76)assert.equal(h,48,name)
     assert.equal(r,h>76?'24px':'999px')
   }
 }
 await scroll(0)
 await p.waitForTimeout(350)
 await dialog.locator('#expense-item').tap()
 const option=p.locator('.mobile-select__option:visible').first()
 await option.waitFor({timeout:10000})
 await snap('picker')
 const search=p.locator('.mobile-select__search .mobile-search:visible').last()
 const query=search.locator('input')
 await query.waitFor()
 const dimensions=await search.evaluate(el=>[el.offsetHeight, getComputedStyle(el).getPropertyValue('--glass-inset-field').trim(), el.dataset.glassHost, el.querySelector('canvas')?.offsetHeight])
 console.log('drawer search',dimensions)
 if(width!==320){
   assert.equal(dimensions[0],48)
   assert.equal(dimensions[1],'1')
   assert.equal(dimensions[2],'input')
   assert.ok(dimensions[3]>0 && dimensions[3]<110)
 }
 const initialY=(await search.boundingBox()).y
 await query.tap()
 await query.fill('维修')
 await p.waitForFunction(()=>document.querySelectorAll('.mobile-select__option').length===1)
 await snap('search')
 assert.ok(Math.abs((await search.boundingBox()).y-initialY)<2,'filtering moved the search bar')
 await query.fill('没有此费用类别')
 await p.waitForFunction(()=>!document.querySelector('.mobile-select__option'))
 await snap('empty')
 assert.ok(Math.abs((await search.boundingBox()).y-initialY)<2,'empty results moved the search bar')
 await query.fill('维修')
 await p.waitForFunction(()=>document.querySelectorAll('.mobile-select__option').length===1)
 assert.match(await option.innerText(),/维修保养/)
 await search.locator('.mobile-search__clear').tap()
 assert.equal(await query.inputValue(),'')
 await p.waitForFunction(()=>document.querySelectorAll('.mobile-select__option').length===11)
 await p.locator('.mobile-select__option:visible').filter({hasText:'维修保养'}).tap()
 await option.waitFor({state:'hidden'})
 await dialog.locator('#expense-item').tap()
 await p.locator('.mobile-select__option--selected:visible').waitFor()
 await snap('reopen')
 const checked=p.locator('.mobile-select__option--selected:visible .mobile-selection-mark__ink')
 assert.equal(await checked.count(),1)
 assert.equal(await checked.evaluate(e=>getComputedStyle(e).opacity),'1')
 assert.match(await p.locator('.mobile-select__option--selected:visible').innerText(),/维修保养/)
 await p.locator('.mobile-select__option--selected:visible').tap()
 await option.waitFor({state:'hidden'})
 const verifyClear=async (id,control,value)=>{
   await control.fill(value)
   const wrap=control.locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " mobile-field ")][1]')
   const clear=wrap.locator('.mobile-field__clear')
   await clear.waitFor({timeout:5000})
   await p.waitForTimeout(380)
   const size=await clear.boundingBox()
   assert.ok(size.width>=44 && size.height>=44,id+' clear target '+JSON.stringify(size))
   if(id==='remark'){
     const text=await control.boundingBox()
     assert.ok(text.x+text.width<=size.x+1,'textarea overlaps its clear target')
   }
   if(id==='location'){
     const locate=await wrap.locator('.expense-location__locate').boundingBox()
     assert.ok(size.x+size.width<=locate.x+1,'clear and location overlap')
     const fieldBox=await wrap.locator('.mobile-field__control').evaluate(el=>({
       padding:parseFloat(getComputedStyle(el).paddingRight),
       innerEnd:el.getBoundingClientRect().right-parseFloat(getComputedStyle(el).paddingRight),
       dual:el.classList.contains('mobile-field__control--dual')
     }))
     assert.ok(fieldBox.dual && fieldBox.padding>=100 && fieldBox.innerEnd<=size.x+1,JSON.stringify(fieldBox))
     assert.ok(await clear.evaluate(el=>el.classList.contains('mobile-field__clear--dual')))
     console.log('location text end, clear rect, locate rect',fieldBox.innerEnd,[size.x,size.width],[locate.x,locate.width])
   }
   await snap(id+'-clear')
   await clear.tap()
   await clear.waitFor({state:'hidden',timeout:5000})
   // Uni updates the native input on the following Vue tick.
   await p.waitForFunction(id=>{
     const field=document.querySelector('#expense-'+id+' input,#expense-'+id+' textarea')
     return field && field.value==='' && field===document.activeElement
   },id,{timeout:4000})
   assert.equal(await control.inputValue(),'')
   assert.ok(await control.evaluate(el=>el===document.activeElement),id+' focus not restored')
   await control.fill(value)
   console.log('cleared and retyped',id)
 }
 const amount=field('amount').locator('input')
 await verifyClear('amount',amount,'0')
 await amount.blur()
 await snap('error')
 await amount.fill('120.50')
 await amount.blur()
 await dialog.locator('#expense-date').tap()
 await snap('date')
 const actionSizes=await p.locator('.mobile-calendar__action:visible').evaluateAll(items=>items.map(e=>[e.offsetHeight,getComputedStyle(e).borderRadius]))
 assert.deepEqual(actionSizes,[[48,'999px'],[48,'999px']])
 const cal=p.getByRole('dialog',{name:'选择费用发生日期'})
 // The Vue host extends past the visible stop. Measure its visible frame.
 const datePanel=p.locator('.mobile-sheet-frame--picker:visible .mobile-sheet-frame__surface, .glass-sheet-frame:visible').last()
 const rect=await datePanel.boundingBox()
 assert.ok(Math.abs(rect.y+rect.height-p.viewportSize().height)<1 && Math.abs(rect.width-width)<1)
 // The expense form and calendar often have overlapping actions on screen.
 // Crossing the scrim must not cut the sheet buttons into the page button.
 if(width!==320){
   const interiors=await cal.locator('.mobile-calendar__action canvas').evaluateAll(nodes=>nodes.map(canvas=>{
     const parent=canvas.parentElement
     const ratio=canvas.width/parseFloat(canvas.style.width)
     const ctx=canvas.getContext('2d')
     const pixels=ctx.getImageData((24-parseFloat(canvas.style.left))*ratio,(10-parseFloat(canvas.style.top))*ratio,
       (parent.clientWidth-48)*ratio,(parent.clientHeight-20)*ratio).data
     let min=255
     for(let i=3;i<pixels.length;i+=4) min=Math.min(min,pixels[i])
     return min
   }))
   console.log(prefix,'calendar fill',interiors)
   assert.equal(interiors.length,2)
   assert.ok(interiors.every(a=>a>127))
 }
 const old=(await dialog.locator('#expense-date .mobile-picker-trigger__value').textContent()).trim()
 const [y,m,d]=old.split('-').map(Number)
 const day=d===1?2:1
 await cal.getByRole('button',{name:y+'年'+m+'月'+day+'日',exact:true}).tap()
 await cal.getByRole('button',{name:'确定',exact:true}).tap()
 await cal.waitFor({state:'hidden'})
 await p.waitForFunction(day=>document.querySelector('#expense-date .mobile-picker-trigger__value')?.textContent.trim().endsWith('-0'+day),day,{timeout:5000})
 await p.waitForTimeout(650)
 await dialog.locator('#expense-payment').tap()
 await option.waitFor({timeout:9000})
 await snap('payment')
 const choice=await option.innerText()
 const triggerBox=await field('payment').boundingBox()
 const menuBox=await option.locator('xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," mobile-select__option-list ")]').boundingBox()
 assert.ok(triggerBox && menuBox && Math.abs(triggerBox.x-menuBox.x)<1 && Math.abs(triggerBox.width-menuBox.width)<1,
   JSON.stringify({triggerBox,menuBox}))
 assert.ok(await option.evaluate(el=>{
   const r=el.getBoundingClientRect()
   return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
 }), 'Payment menu is behind its parent sheet')
 await option.tap()
 await option.waitFor({state:'hidden'})
 assert.ok(await dialog.isVisible() && (await field('payment').innerText()).includes(choice.trim()))
 for(const [id,value] of [['provider','杭州市第二服务区'],['invoice','12345678901234567890'],['location','服务区北门']]){
   const input=field(id).locator('input')
   await input.tap()
   await verifyClear(id,input,value)
   assert.equal(await input.inputValue(),value)
 }
 const note=dialog.locator('textarea')
 await note.tap()
 await verifyClear('remark',note,'服务区停车费，补充说明。'.repeat(8))
 await snap('filled')
 await note.blur()
 await p.waitForTimeout(450)
 await snap('rest')
 assert.equal(await note.inputValue(),'服务区停车费，补充说明。'.repeat(8))
 assert.ok(await btn.evaluate(e=>e.matches(':disabled,[aria-disabled=true]')))
 assert.equal(await cards.count(),3)
 assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
 const buttonState=async label=>{
   await p.waitForTimeout(480)
   const state=await btn.evaluate(e=>{
     const css=getComputedStyle(e)
     return [e.offsetHeight,css.borderRadius,css.opacity,e.dataset.glassHost,e.hasAttribute('data-glass-paint'),e.querySelector('canvas')?.offsetHeight]
   })
   console.log(label,state)
   assert.deepEqual(state.slice(0,5),[48,'999px',label==='enabled'?'1':'0.4','button',true])
   assert.ok(state[5]>48)
 }
 await buttonState('disabled')
 const picking=p.waitForEvent('filechooser',{timeout:9000})
 await upload.tap()
 const file=await picking
 await file.setFiles(join(dir,prefix+'top.png'))
 const remove=dialog.locator('.mobile-evidence__remove').first()
 await remove.waitFor({timeout:8500})
 await snap('enabled')
 assert.ok(!await btn.evaluate(e=>e.matches(':disabled,[aria-disabled=true]')))
 await buttonState('enabled')
 {
   const session=await ctx.newCDPSession(p)
   const r=await btn.boundingBox()
   const point={x:r.x+r.width/2,y:r.y+r.height/2,id:1}
   const track=btn.locator('canvas').first()
   const before=await track.evaluate(el=>el.toDataURL())
   await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
   await p.waitForTimeout(380)
   const held=await btn.boundingBox()
   await snap('held')
   const after=await track.evaluate(el=>el.toDataURL())
   await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
   if(width===320){
     assert.ok(before===after,'reduced motion must keep a stationary button lens')
     assert.deepEqual(held,r)
   }else{
     assert.notEqual(before,after,'press did not change button pixels')
     assert.ok(held.width>r.width,'press did not lift button')
   }
   await p.waitForTimeout(750)
   assert.ok(Math.abs((await btn.boundingBox()).width-r.width)<1)
   await session.detach()
   assert.ok(await dialog.isVisible(),'press cancellation submitted the form')
 }
 await remove.tap()
 await remove.waitFor({state:'hidden',timeout:6000})
 assert.ok(await btn.evaluate(e=>e.matches(':disabled,[aria-disabled=true]')))
 await buttonState('disabled-again')
 await scroll(3000)
 await p.waitForTimeout(300)
 const last=await note.boundingBox(),foot=await btn.boundingBox()
 assert.ok(last.y+last.height<=foot.y+1 && foot.y+foot.height<=p.viewportSize().height+1)
 assert.deepEqual(errors,[])
 console.log('PASS',prefix)
 } catch(e){await snap('failed');throw e}finally{await ctx.close()}
}
}finally{await browser.close()}

async function checkReceipt(p, snap) {
  const toast = p.locator('.glass-toast:visible').first()
  async function dismiss(name, message) {
    await toast.waitFor()
    await snap(name)
    assert.ok((await toast.innerText()).includes(message))
    const close = toast.locator('.glass-toast__corner')
    // Do not let Playwright wait for a covered notice to time out or retry
    // underneath it. A screenshot alone cannot detect the blocking backdrop.
    assert.ok(await close.evaluate(el => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
    }), 'notification close target is covered')
    await close.tap()
    await toast.waitFor({ state: 'hidden', timeout: 3400 })
    assert.ok(await p.locator('#expense-amount input').first().isVisible(), 'closing notice dismissed the expense editor')
  }
  await p.locator('.expense-record__retry:visible').first().tap()
  const analyze = p.locator('.expense-ocr__analyze:visible').first()
  await analyze.waitFor()
  await snap('ocr-edit')
  const checkAction = async () => {
    const box = await analyze.boundingBox()
    assert.ok(box && box.height >= 44, 'receipt action needs a 44px touch target')
    assert.ok(await analyze.evaluate(el => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return range.getBoundingClientRect().height < 1.8 * parseFloat(getComputedStyle(el).fontSize)
    }), 'receipt action label wrapped')
  }
  await checkAction()
  await analyze.tap()
  await dismiss('ocr-success', '票据识别完成')
  await checkAction()
  await p.locator('.expense-ocr__apply:visible').first().tap()
  await dismiss('ocr-applied', '识别结果已填入')
  assert.equal(await p.locator('#expense-amount input').first().inputValue(), '278')
  await snap('ocr-confirmed')
}
