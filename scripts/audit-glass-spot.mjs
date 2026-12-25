// Local fishing H5 preview. The optional Pro gallery runs separately on the test fixture.
import { chromium } from 'playwright'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const out=join(import.meta.dirname,'../artifacts/glass-controls')
mkdirSync(out,{recursive:true})
const preview=process.env.GLASS_FISH_PREVIEW || 'http://fishing.workspace.localhost:5173/__workspace-local/fishing/'
const base=new URL(preview).origin
const gallery=process.env.GLASS_PRO_PREVIEW
if (gallery) assert.ok(['localhost','127.0.0.1'].includes(new URL(gallery).hostname))
assert.ok(/^(?:127\.0\.0\.1|(?:[a-z-]+\.)*localhost)$/.test(new URL(base).hostname))
const providerCase=process.argv.includes('--providers')
const testPlace=process.argv.includes('--long-place')?'武汉市汉阳区南太子湖滨湖步道东段的步行入口':'南太子湖'
const hoverCase=process.argv.includes('--hover')
const touchCase=process.argv.includes('--touch-feedback')
const fallbackCase=process.argv.includes('--no-webgl')
const cardCase=process.argv.includes('--cards')
const calendarCase=process.argv.includes('--calendar-fit')
const dateOnly=process.argv.includes('--date')
const pointCase=process.argv.includes('--point')
const shortPicker=process.argv.includes('--short-picker')
const browser=await chromium.launch({channel:process.env.GLASS_CHROME?'chrome':undefined,args:fallbackCase?['--disable-webgl']:[]})
try {
 const cases=shortPicker ? [[667,'light'],[568,'dark']] : Number(process.argv[2]) ? [[Number(process.argv[2]),process.argv[3]||'light']] : [[320,'dark'],[393,'dark'],[393,'light']]
 for (const [width,scheme] of cases) await check(width,scheme)
} finally { await browser.close() }

async function check(width,scheme) {
const errors=[]
const c=await browser.newContext({viewport:{width,height:shortPicker?375:width>600?393:width===320?640:width===348?755:852},isMobile:!hoverCase,hasTouch:!hoverCase,deviceScaleFactor:1,colorScheme:scheme,reducedMotion:!dateOnly&&width===320&&!process.argv.includes('--motion')?'reduce':'no-preference'})
const p=await c.newPage()
p.on('pageerror',e=>{console.error(e.message.slice(0,180));errors.push(e.message)})
p.setDefaultTimeout(60000)
await p.route('**/*', async r => {
  const request = r.request()
  const url = new URL(request.url())
  if (url.origin === base) return r.continue()
  if (gallery && url.origin === new URL(gallery).origin) return r.continue()
  const headers = { 'access-control-allow-origin':'*', 'access-control-allow-headers':'*', 'access-control-allow-methods':'POST,GET,OPTIONS' }
  if (request.method() === 'OPTIONS') return r.fulfill({headers, status:204})
  if (providerCase && url.pathname.endsWith('/fishing_read')) {
    const post={
      id:'a1111111-1111-4111-8111-111111111111',title:'清晨的湖边',kind:'catch',
      author:{id:'b1111111-1111-4111-8111-111111111111',nickname:'江岸小舟',city:'武汉市'},
      body:'靠近岸边的缓流区有鱼。',location_label:testPlace,media:[],status:'published',
      audience:'public',created_at:new Date().toISOString(),like_count:2,comment_count:0,
    }
    return r.fulfill({headers,json:{items:[post],next:null}})
  }
  if (pointCase && url.pathname.endsWith('/amap')) {
    return r.fulfill({headers, json:{province:'湖北省',city:'武汉市',district:'蔡甸区',adcode:'420114',location_label:'南太子湖'}})
  }
  if (pointCase && url.pathname.endsWith('/fishing_spot_creation_check')) {
    await p.waitForTimeout(600)
    return r.fulfill({headers, json:{blocked:false,sources:[],checked_at:new Date().toISOString()}})
  }
  return r.fulfill({headers,json:[]})
})
 await c.addInitScript(()=>localStorage.setItem('dyj.auth.v1',JSON.stringify({type:'object',data:{access_token:'phone-audit-fixture',refresh_token:'fixture',expires_at:Date.now()/1000+3600,user:{id:'12345678-abcd-4567-89ab-123456789abc'}}})))
 try {
  const mark=(shortPicker?'short-picker-':providerCase?'providers-':calendarCase?'calendar-':touchCase?(fallbackCase?'touch-css-':'touch-gl-'):hoverCase?(fallbackCase?'fallback-':'hover-'):cardCase?'cards-':dateOnly?'date-':pointCase?(process.argv.includes('--motion')?'point-motion-':'point-'):'live-')+scheme+'-'+width
  const wait=ms=>p.waitForTimeout(ms)
  const shot=async name=>p.screenshot({path:out+'/spot-'+mark+'-'+name+'.png'})
  const scroll=async el=>{
    await el.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await wait(460)
  }
  if(calendarCase) await p.clock.setFixedTime(new Date(2026,11,22,12))
  if(providerCase) return await checkProviderSheet({p,wait,shot,errors})
  if(touchCase) return await checkTouchMotion({p,wait,scroll,shot,errors})
  if(hoverCase) return await checkHover({p,wait,scroll,shot,errors})
  if(cardCase) return await checkCards({p,wait,mark,shot,errors})
  if(dateOnly){
    await checkTime({c,p,wait,mark,shot,scroll,errors})
    return
  }
  await p.goto(preview+'?spot-audit='+mark+'#/pages/spot/create',{waitUntil:'domcontentloaded',timeout:90000})
  const water=p.locator('#water-type:visible').first()
  await water.waitFor({timeout:35000})
  if (calendarCase) return await checkCalendarFit(p, scroll, wait, shot, errors)
  if (shortPicker) {
    const details=p.locator('.spot-entry__disclosure:visible').first()
    if(await details.getAttribute('aria-expanded')!=='true'){ await scroll(details);await details.tap() }
    const trigger=p.locator('#spot-species:visible').first()
    await scroll(trigger)
    await trigger.tap()
    const sheet=p.locator('.mobile-sheet:visible').last()
    const rows=sheet.locator('.mobile-multi-choice__option')
    await rows.first().waitFor()
    await wait(950)
    await shot('open')
    // Check before tapping. Playwright can scroll an obscured row into view.
    for (const index of [0,-1]) {
      const row=rows.nth(index)
      if (index===-1) await scroll(row)
      assert.ok(await row.evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.height>=44 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }), 'Picker option obscured by pinned search or footer')
      await row.tap()
      await wait(400)
      assert.equal(await row.getAttribute('aria-checked'),'true')
    }
    await shot('last')
    const add=await sheet.locator('.mobile-multi-choice__add').boundingBox()
    const confirm=sheet.locator('.mobile-multi-choice__confirm')
    const box=await confirm.boundingBox()
    assert.ok(box.height>=44 && box.y+box.height<=375 && box.x>=add.x+add.width+10)
    await confirm.tap()
    await sheet.waitFor({state:'hidden'})
    assert.deepEqual(errors,[])
    console.log('PASS',mark,'first and last option, confirm')
    return
  }
  if (pointCase) await returnFromMap(p, wait, shot)
  const tap=async el=>{await scroll(el);await el.tap();await wait(890)}
  await tap(water)
  const opts=p.locator('.mobile-select__option:visible')
  await opts.filter({hasText:'水库'}).first().tap()
  await wait(970)
  await tap(water)
  const on=opts.filter({hasText:'水库'}).first()
  await on.waitFor()
  await shot('water')
  const measure=async r=>r.evaluate(el=>{
   const m=el.querySelector('.mobile-selection-mark__ink'), b=m?.getBoundingClientRect(), box=el.getBoundingClientRect()
   return [el.textContent.trim(),el.getAttribute('aria-pressed')??el.getAttribute('aria-checked'),getComputedStyle(el).backgroundColor,m&&getComputedStyle(m).opacity,b&&Math.abs(b.y+b.height/2-box.y-box.height/2),b&&box.right-b.right,box.height]
  })
  console.log('WATER',mark,await measure(on))
  await opts.filter({hasText:'水库'}).first().tap()
  await wait(780)
  const details=p.locator('.spot-entry__disclosure:visible').first()
  if(await details.getAttribute('aria-expanded')!=='true')await tap(details)
  await inspectSpotSheets(p, tap, scroll, wait, shot)
  const trigger=p.locator('#spot-species:visible').first()
  await tap(trigger)
  const rows=p.locator('.mobile-multi-choice__option:visible')
  await rows.first().waitFor({timeout:60000})
  await wait(980)
  await checkSheetAction(p.locator('.mobile-sheet:visible .mobile-multi-choice__confirm').last())
  await shot('species-empty')
  await checkChoiceSpacing(p.locator('.mobile-sheet:visible').last())
  for(let i=0;i<4;i++){await rows.nth(i).tap();await wait(280)}
  await wait(590)
  await shot('species')
  for (let i=0;i<5;i++)console.log('FISH',await measure(rows.nth(i)))
  const check=async count=>{
    await wait(550)
    const checked=rows.and(p.locator('[aria-checked=true]'))
    assert.equal(await checked.count(),count)
    for(let i=0;i<count;i++){
      const r=await measure(checked.nth(i))
      assert.ok(r[3]==='1'&&r[4]<1&&r[5]>=0&&r[5]<=32&&r[6]>=44,JSON.stringify(r))
    }
  }
  await check(4)
  const dims=await rows.evaluateAll(nodes=>nodes.slice(0,4).map(n=>{const r=n.getBoundingClientRect();return [r.y,r.height,getComputedStyle(n).backgroundColor,getComputedStyle(n.querySelector('uni-text')).fontWeight]}))
  console.log('ROWS',JSON.stringify(dims))
  assert.ok(dims.every(([y,h,c,w],i)=>h>=52&&c!=='rgba(0, 0, 0, 0)'&&w==='600'&&(!i||y-dims[i-1][0]>=55)))
  const sheet=p.locator('.mobile-sheet:visible').last()
  const add=sheet.locator('.mobile-multi-choice__add')
  const button=await add.evaluate(el=>{
    const label=document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode:n=>n.textContent.trim()==='添加'?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP
    }).nextNode()
    if(!label)throw Error('Missing add label')
    const range=document.createRange()
    range.selectNodeContents(label)
    const text=range.getBoundingClientRect(), box=el.getBoundingClientRect()
    return {width:box.width,height:box.height,dx:text.x+text.width/2-box.x-box.width/2,
      dy:text.y+text.height/2-box.y-box.height/2,radius:parseFloat(getComputedStyle(el).borderRadius)}
  })
  console.log('ADD',mark,button)
  assert.ok(button.width>=56 && button.height>=48 && button.radius>=24)
  assert.ok(Math.abs(button.dx)<1.5 && Math.abs(button.dy)<=2,JSON.stringify(button))
  const search=sheet.locator('input:visible').first()
  await search.fill('鲫鱼');await wait(680)
  await shot('search')
  assert.equal(await rows.count(),1)
  await search.fill('');await wait(510)
  const custom=sheet.locator('.mobile-multi-choice__input input:visible')
  await custom.fill('鳜鱼测试')
  await add.tap()
  await wait(700)
  await shot('custom')
  await check(5)
  await sheet.locator('.mobile-multi-choice__confirm').tap()
  await rows.first().waitFor({state:'hidden'})
  await wait(440)
  assert.ok((await trigger.innerText()).includes('鳜鱼测试'))
  await tap(trigger)
  await check(5)
  await rows.first().tap()
  await check(4)
  await p.keyboard.press('Escape')
  await rows.first().waitFor({state:'hidden'})
  await wait(550)
  await tap(trigger)
  await check(5)
  await p.keyboard.press('Escape')
  await wait(650)
  await tap(water)
  const w=await measure(on)
  assert.ok(w[1]==='true'&&w[3]==='1'&&w[4]<1&&w[5]>=0&&w[5]<32,JSON.stringify(w))
  assert.equal(await opts.locator('.mobile-selection-mark__ink--visible').count(),1)
  assert.deepEqual(errors,[])
  console.log('PASS',mark,'water, fee, date, 5 species, search, add, confirm, cancel, reopen')
 } catch(e) {
  console.log('FAIL',(await p.locator('body').innerText()).slice(-250),errors)
  await p.screenshot({path:out+'/spot-failure-'+scheme+width+'.png'})
  throw e
 } finally {await c.close()}
}

async function checkTime({c,p,wait,mark,shot,scroll,errors}) {
  await c.addInitScript(() => {
    const id = '12345678-abcd-4567-89ab-123456789abc'
    localStorage.setItem('dyj.live.draft.' + id + '.post', JSON.stringify({type:'object',data:{
      id, title:'', body:'', kind:'catch', species:'', method:'台钓', bait:'', additives:'', weight:'',
      weight_unit:'kg', count:'', length:'', occurred_on:'2026-12-17', occurred_time:'08:00',
      location_label:'', location_longitude:null, location_latitude:null, topic:'', audience:'public', media:[], detailsExpanded:true
    }}))
  })
  await p.goto(preview+'?date-audit='+mark+'#/pages/post/compose',{waitUntil:'domcontentloaded',timeout:160000})
  const toggle=p.locator('.details-toggle:visible').first()
  const part=p.locator('.mobile-date-time__part')
  await p.locator('.mobile-date-time__part, .details-toggle').first().waitFor({timeout:135000})
  if(!await part.count())await toggle.tap()
  await part.first().waitFor()
  await scroll(part.first())
  await wait(1300)
  await shot('filled')
  const inspect=async key=>{
    const dims=await part.evaluateAll(nodes=>nodes.map(n=>{
      const t=n.querySelector('.mobile-picker-trigger__value')
      const label=t.getBoundingClientRect(),rect=n.getBoundingClientRect(),trigger=n.querySelector('.mobile-picker-trigger').getBoundingClientRect()
      const tail=n.querySelector('.mobile-date-time__clear,.mobile-picker-trigger__indicator')?.getBoundingClientRect()
      return {value:t.textContent, h:rect.height, text:label.height, width:rect.width, end:tail?tail.x-label.right:null, cx:tail?rect.right-tail.right:null, top:trigger.top}
    }))
    console.log(key,JSON.stringify(dims))
    assert.equal(dims.length,2)
    for(const d of dims)assert.ok(d.h>=44&&d.h<=55&&d.text<=30&&d.end!=null&&d.end>=-1&&d.cx>=-1,JSON.stringify(d))
  }
  await inspect('filled')
  const top=await p.evaluate(()=>scrollY)
  const stable=async()=>assert.ok(Math.abs(await p.evaluate(()=>scrollY)-top)<2,'page moved while using picker')
  for(const i of [0,1]){
    await part.nth(i).locator('.mobile-picker-trigger').tap()
    const handle=p.locator('.glass-sheet-handle:visible')
    await handle.waitFor({timeout:35000})
    await wait(1250)
    if(i===1){
      const wheel=p.locator('.mobile-time-reel input[role=spinbutton]').last()
      await wheel.waitFor({state:'attached',timeout:8500})
      console.log('minutes',await wheel.getAttribute('aria-valuenow'))
      await wheel.press('ArrowUp')
      await wait(800)
    }
    await wait(1350)
    await shot(i===0?'calendar':'time')
    assert.ok(await handle.isVisible())
    await stable()
    const button=p.locator('.glass-sheet .mobile-sheet__footer').getByText('确定',{exact:true}).last()
    await button.tap()
    await handle.waitFor({state:'hidden'})
    await wait(720);await stable()
  }
  await inspect('after-confirm')
  assert.ok((await part.nth(1).innerText()).includes('08:01'))
  for(const i of [1,0]) {
    await part.nth(i).locator('.mobile-date-time__clear').tap()
    await wait(520)
    await inspect('clear-'+i)
  }
  await shot('cleared')
  assert.deepEqual(errors,[])
  console.log('PASS',mark,'date and time')
}

// A transparent CSS fill is normal when the lens is painted. Check the
// visible pigment instead, both before and after resize/reopening.
// Map selection must keep the themed primary action. Check the actual
// composited pixel, since the canvas can disagree with the CSS background.
async function checkPointButton(button, shot, state) {
  await shot(state)
  assert.equal(await button.evaluate(el => el.matches('.primary.mobile-primary-action')), true)
  const sample = await checkButtonContrast(button, state)
  assert.ok(sample.bg.every((v, i) => Math.abs(v - sample.theme[i]) < 45), JSON.stringify(sample))
}

async function checkButtonContrast(button, state) {
  const pixels = (await button.screenshot()).toString('base64')
  const sample = await button.evaluate(async (el, encoded) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + encoded
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    const bg = [...ctx.getImageData(22, Math.floor(image.height / 2), 1, 1).data].slice(0, 3)
    const fg = getComputedStyle(el.querySelector('uni-text') || el).color.match(/\d+/g).slice(0, 3).map(Number)
    const luminance = rgb => rgb.map(x => x / 255).reduce((sum, x, i) =>
      sum + [.2126, .7152, .0722][i] * (x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4), .05)
    const [a, b] = [luminance(fg), luminance(bg)]
    ctx.fillStyle = getComputedStyle(el).getPropertyValue('--lake').trim()
    ctx.fillRect(0, 0, 1, 1)
    const theme = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)
    return { label: el.innerText, fg, bg, theme, contrast: Math.max(a / b, b / a), lenses: el.querySelectorAll('canvas[data-glass-lens]').length }
  }, pixels)
  console.log(state, JSON.stringify(sample))
  assert.ok(sample.contrast >= 4.5 && sample.lenses <= 1, JSON.stringify(sample))
  return sample
}

async function returnFromMap(p, wait, shot) {
  const button = p.locator('.spot-entry__actions .mobile-action').first()
  await button.waitFor()
  await wait(1100)
  await checkPointButton(button, shot, 'initial-point')
  await button.tap()
  await p.waitForURL(/requestId=/)
  await p.locator('.map-stage:visible').first().waitFor()
  await wait(480)
  await p.evaluate(() => {
    const key = new URLSearchParams(location.hash.split('?').at(-1)).get('requestId')
    if (!key) throw Error('Missing map selection request')
    const point = { kind:'water', longitude:114.2, latitude:30.48, crs:'GCJ-02', name:'南太子湖', created_at:Date.now() }
    localStorage.setItem('dyj.map.selection.' + key, JSON.stringify({type:'object', data:point}))
    history.back()
  })
  await button.filter({hasText:'更换水域'}).waitFor()
  await wait(980)
  await checkPointButton(button, shot, 'selected-point')
}

async function checkChoiceSpacing(drawer) {
  const layout = await drawer.evaluate(el => {
    const frame = (el.querySelector('.glass-sheet-frame') || el).getBoundingClientRect()
    const rect = selector => el.querySelector(selector).getBoundingClientRect()
    const title = rect('.glass-sheet-title, .mobile-sheet__title')
    const search = rect('.mobile-search')
    const option = rect('.mobile-multi-choice__option')
    const field = rect('.mobile-multi-choice__input')
    const add = rect('.mobile-multi-choice__add')
    const confirm = rect('.mobile-multi-choice__confirm')
    const edges = [title, search, option, field, confirm].map(r => r.left - frame.left)
    for (const r of [search, option, add, confirm]) edges.push(frame.right - r.right)
    return { edges, overflow: el.scrollWidth - el.clientWidth, gap: add.left - field.right, below: confirm.top - field.bottom,
      bottom: Math.min(frame.bottom, innerHeight) - confirm.bottom, width:innerWidth,
      toolbarGap: search.top - title.bottom, firstGap: option.top - search.bottom }
  })
  console.log('GUTTERS', JSON.stringify(layout))
  assert.ok(layout.overflow <= 1, JSON.stringify(layout))
  assert.ok(layout.edges.every(x => Math.abs(x - (layout.width < 340 ? 20 : 24)) <= 1), JSON.stringify(layout))
  assert.ok(layout.gap >= 10 && layout.below >= 10 && layout.bottom >= 6)
  assert.ok(layout.toolbarGap >= 8 && layout.firstGap >= 8)
}

async function checkSheetAction(button) {
  await button.waitFor({ state: 'visible', timeout: 90000 })
  const box = await button.boundingBox()
  assert.ok(box && box.height >= 44 && box.width >= 44)
  const pixels = (await button.screenshot()).toString('base64')
  const sample = await button.evaluate(async (element, encoded) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + encoded
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    const color = [...ctx.getImageData(Math.floor(image.width * .22), Math.floor(image.height / 2), 1, 1).data]
    const bounds = element.getBoundingClientRect()
    const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
    const surface = element.closest('.glass-sheet-frame')?.querySelector('.glass-sheet-surface')
    return { color, hit: element.contains(hit), tone: surface?.dataset.glassTone, scheme: getComputedStyle(element).colorScheme }
  }, pixels)
  assert.ok(sample.hit, 'Footer action is covered')
  if (sample.tone && ['dark','light'].includes(sample.scheme)) assert.equal(sample.tone, sample.scheme, 'Drawer and controls must use the same theme')
  assert.ok(Math.max(...sample.color.slice(0,3)) > 30, JSON.stringify(sample))
}

async function checkCalendarFit(page, scroll, wait, shot, errors) {
  const details = page.locator('.spot-entry__disclosure:visible').first()
  if (await details.getAttribute('aria-expanded') !== 'true') {
    await scroll(details)
    await details.tap()
    await wait(750)
  }
  const field = page.locator('#spot-date-group .mobile-picker-trigger').first()
  const sheet = page.locator('.mobile-sheet:visible').last()
  const days = sheet.locator('.mobile-calendar__day')
  const confirm = sheet.locator('.mobile-calendar__action--confirm')
  const { height, width } = page.viewportSize()
  await scroll(field)
  const start = await page.evaluate(() => scrollY)
  async function open() {
    await field.tap()
    await days.first().waitFor({ timeout: 90000 })
    await wait(960)
  }
  async function checkGrid(label) {
    // Measure BEFORE a tap or scrollIntoView can conceal an obscured last week.
    const sample = await sheet.evaluate(el => {
      const body = el.querySelector('.mobile-sheet__body').getBoundingClientRect()
      const dates = [...el.querySelectorAll('.mobile-calendar__day')].map(d => d.getBoundingClientRect())
      const action = el.querySelector('.mobile-calendar__action--confirm').getBoundingClientRect()
      return {
        controls: [...el.querySelectorAll('.mobile-calendar__period-button,.mobile-calendar__step,.mobile-calendar__weekday')].every(node => {
          const rect = node.getBoundingClientRect()
          return rect.top >= body.top - 1 && rect.bottom <= body.bottom + 1
        }),
        weeks: new Set(dates.map(d => Math.round(d.top))).size,
        first: dates[0].top - body.top, last: body.bottom - dates.at(-1).bottom,
        min: Math.min(...dates.map(d => Math.min(d.width, d.height))),
        bottom: innerHeight - action.bottom, action: action.height
      }
    })
    await shot(label)
    console.log('CALENDAR', label, JSON.stringify(sample))
    assert.ok(sample.controls, 'Period or weekday controls outside the scroll window')
    if (height >= 640) assert.ok(sample.first >= -1 && sample.last >= -1, 'Calendar weeks clipped')
    assert.ok(sample.min >= 43.9 && sample.bottom >= 0 && sample.action >= 43.9)
    await checkSheetAction(confirm)
    return sample
  }
  await open()
  await checkGrid('open')
  // The isolated clock is fixed to December 2026. August starts on Saturday.
  await sheet.locator('.mobile-calendar__period-button').first().tap()
  await sheet.locator('.mobile-calendar__choice').filter({ hasText:'2026年' }).tap()
  await sheet.locator('.mobile-calendar__choice').filter({ hasText:/^8月$/ }).tap()
  await wait(460)
  assert.equal((await checkGrid('six-weeks')).weeks, 6)
  if (height < 640) await days.last().scrollIntoViewIfNeeded()
  const last = await days.last().boundingBox()
  await page.touchscreen.tap(last.x + last.width / 2, last.y + last.height / 2)
  await wait(300)
  assert.equal(await days.last().getAttribute('aria-pressed'), 'true')
  await checkGrid('picked')
  await confirm.tap()
  await sheet.waitFor({ state:'hidden' })
  await wait(640)
  assert.match(await field.innerText(), /2026-08-31/)
  assert.ok(Math.abs(await page.evaluate(() => scrollY) - start) < 3)
  await open()
  assert.equal(await days.last().getAttribute('aria-pressed'), 'true')
  await days.last().focus()
  await page.keyboard.press('PageUp')
  await wait(320)
  assert.match(await sheet.locator('.mobile-calendar__period').innerText(), /7月/)
  await page.keyboard.press('Enter')
  await wait(190)
  assert.equal(await days.last().getAttribute('aria-pressed'), 'true')
  await shot('keyboard')
  await sheet.getByText('取消', {exact:true}).last().tap()
  await sheet.waitFor({state:'hidden'})
  await wait(600)
  assert.match(await field.innerText(), /2026-08-31/)
  assert.ok(Math.abs(await page.evaluate(() => scrollY) - start) < 3)
  assert.deepEqual(errors, [])
  console.log('CALENDAR PASS', width, height)
}

async function inspectSpotSheets(page, tap, scroll, wait, shot) {
  const fee = page.locator('#spot-fee:visible').first()
  const drawer = page.locator('.mobile-sheet:visible').last()
  const confirm = drawer.locator('.mobile-multi-choice__confirm')
  await tap(fee)
  await checkSheetAction(confirm)
  await shot('fees')
  await drawer.getByText('免费', { exact:true }).first().tap()
  await wait(620)
  if (await confirm.isVisible()) await confirm.tap()
  await drawer.waitFor({state:'hidden'})
  assert.ok((await fee.innerText()).includes('免费'))
  await tap(fee)
  await checkSheetAction(confirm)
  await shot('fees-reopen')
  await checkChoiceSpacing(drawer)
  await page.keyboard.press('Escape')
  await drawer.waitFor({state:'hidden'})

  const date = page.locator('#spot-date-group .mobile-picker-trigger').first()
  await scroll(date)
  const start = await page.evaluate(() => scrollY)
  for (const label of ['取消', '确定']) {
    await date.tap()
    await drawer.getByText('选择信息核实日期', {exact:true}).waitFor({timeout:90000})
    await wait(1050)
    await checkSheetAction(drawer.locator('.mobile-calendar__action--confirm'))
    await shot(label === '取消' ? 'verified-date' : 'verified-date-reopen')
    await drawer.getByText(label, {exact:true}).last().tap()
    await drawer.waitFor({state:'hidden'})
    await wait(640)
    assert.ok(Math.abs(await page.evaluate(() => scrollY) - start) < 3)
  }
}

// Check the actual setting + its siblings and the first React example in one
// viewport. A class name or a box-shadow does not prove a lens was painted.
async function checkCards({ p, wait, mark, shot, errors }) {
  await p.goto(preview + '?glass-cards=' + mark + '#/pages/settings/index', {waitUntil:'domcontentloaded',timeout:90000})
  const row = p.locator('.glass-setting').first()
  const control = row.locator('[role="switch"]').first()
  const examples = p.locator('#mobile-glass-showcase').first()
  const themes = p.locator('.theme-picker__choice')
  const list = p.locator('.panel.fishing-menu').first()
  const verify = async host => {
    await host.locator(':scope > canvas[data-glass-lens]').first().waitFor({timeout:25000})
    await p.waitForFunction(el => el.hasAttribute('data-glass-paint'), await host.elementHandle(), { timeout: 12000 })
    const state = await host.evaluate(el => {
      const canvas = el.querySelector(':scope > canvas[data-glass-lens]')
      return [el.dataset.glassHost, el.querySelectorAll(':scope > canvas[data-glass-lens]').length,
        el.firstElementChild === canvas, canvas.width > 0 && canvas.height > 0,
        getComputedStyle(canvas).pointerEvents, getComputedStyle(el).backgroundColor]
    })
    assert.deepEqual(state, ['card', 1, true, true, 'none', 'rgba(0, 0, 0, 0)'])
  }
  await row.waitFor()
  assert.equal(await examples.count(),0)
  assert.equal(await p.locator('.mobile-appearance-mode__item').count(),3)
  await verify(row)
  for (let i = 0; i < await themes.count(); i++) await verify(themes.nth(i))
  await verify(list)
  const last = list.locator('.list-row').last()
  assert.equal(await last.evaluate(el => getComputedStyle(el).borderBottomWidth), '0px')
  const checkWidth = async () => {
    assert.ok(await row.evaluate(el => {
      for (let n = el.parentElement; n; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth + 1 && n.clientWidth && getComputedStyle(n).overflowX !== 'clip') return false
      }
      return true
    }), 'The setting or a lens enlarged the horizontal scroll range')
  }
  await checkWidth()
  await shot('settings')
  if (gallery) await checkProCards()
  async function checkProCards() {
    const settings = p.url()
    await p.goto(gallery+'?launcher=1',{waitUntil:'domcontentloaded',timeout:90000})
    await examples.tap()
    const weather = p.locator('.glass-card.weather').first()
    await weather.waitFor({timeout:35000})
    await examples.evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}))
    await verify(weather)
    await wait(2300)
    const gap = await examples.evaluate(el => el.nextElementSibling.getBoundingClientRect().top - el.getBoundingClientRect().bottom)
    assert.ok(gap >= 10, 'The experience button touches the tab bar: ' + gap)
    await shot('example')
    const steps = p.locator('.example-browser__step')
    const picker = p.locator('.example-browser .mobile-select__control').first()
    assert.equal(await steps.count(), 2)
    await steps.last().tap()
    const widgets = p.locator('.kit-widgets .kit-widget')
    await widgets.first().waitFor()
    await verify(widgets.first())
    await shot('widgets')
    await steps.first().tap()
    await weather.waitFor()
    await picker.tap()
    const dialog = p.getByRole('dialog', {name:'React 文档示例', exact:true}).last()
    await dialog.waitFor({timeout:12000})
    await wait(950)
    await shot('examples-menu')
    await dialog.locator('.mobile-select__option--selected').first().tap()
    await dialog.waitFor({state:'hidden',timeout:10000})
    await weather.waitFor()
    await examples.tap()
    await p.goto(settings,{waitUntil:'domcontentloaded',timeout:90000})
    await verify(row)
  }
  await control.tap()
  await row.locator(':scope > canvas').waitFor({state:'detached'})
  await wait(600)
  assert.equal(await p.locator('[data-glass-host="card"] > canvas[data-glass-lens]').count(), 0)
  await shot('off')
  await control.tap()
  await verify(row)
  await wait(650)
  await shot('on')
  for (const i of [1, 2, 0]) {
    await themes.nth(i).tap()
    await wait(1800)
    await verify(row)
    await verify(themes.nth(i))
    await checkWidth()
    await shot('theme-' + i)
  }
  assert.deepEqual(errors, [])
  console.log('PASS', mark, 'glass setting, three themes, grouped rows, display modes, off and on',gallery?'and Pro examples':'')
}

async function checkHover({p,wait,scroll,shot,errors}) {
  const trace=async (el,id)=>{
    await el.waitFor({timeout:20000})
    await p.mouse.move(2,2)
    await scroll(el);await wait(580)
    const box=await el.boundingBox()
    const frames=[]
    const state=async label=>{
      await wait(650)
      frames.push(await el.evaluate((el,name)=>{
        const cs=getComputedStyle(el),r=el.getBoundingClientRect(),canvas=el.querySelector('canvas')
        const ctx=canvas?.getContext('2d')
        let signature=el.hasAttribute('data-mobile-glass-motion') ? getComputedStyle(el,'::before').backgroundImage : 0
        if(ctx&&canvas.width>0&&canvas.height>0){const d=ctx.getImageData(0,0,canvas.width,canvas.height).data;for(let i=0;i<d.length;i+=36)signature=(signature+d[i]*13+d[i+1]*7+d[i+2]+d[i+3]*17)%100000000}
        return [name,cs.scale,Math.round(r.width*10)/10,el.matches(':hover'),signature,cs.transform,cs.translate]
      },label))
      await shot(id+'-'+label)
    }
    assert.ok(box && box.width && box.height,id)
    const mx=box.x+box.width*.5,my=box.y+box.height*.5
    const attr=await el.evaluate(el=>[el.className,el.dataset.glassHost,el.hasAttribute('data-glass-anchor'),el.hasAttribute('data-glass-ready'),!!el.querySelector('canvas'),el.getAttribute('aria-disabled'),matchMedia('(hover:hover)').matches,matchMedia('(prefers-reduced-motion:reduce)').matches])
    await state('rest')
    await p.mouse.move(mx-box.width*.29,my)
    await state('over')
    await p.mouse.move(mx+box.width*.29,my,{steps:5})
    await state('follow')
    await p.mouse.move(2,2)
    await state('out')
    console.log(id,JSON.stringify({attr,frames}))
    const [rest,over,follow,out]=frames
    assert.ok(over[3] && follow[3] && !out[3],id+' pointer')
    if (attr[7] || attr[5]==='true') {
      assert.ok(frames.every(f=>Math.abs(f[2]-rest[2])<1),id+' stays still')
      return
    }
    const target=rest[2]+Math.min(rest[2]*.04,12)
    assert.ok(Math.abs(over[2]-target)<1 && Math.abs(follow[2]-target)<1,id+' hover spring')
    assert.notEqual(over[4],follow[4],id+' light follows cursor')
    assert.ok(Math.abs(out[2]-rest[2])<1,id+' reset')
  }
  if (gallery) {
    await p.goto(gallery+'?launcher=1',{waitUntil:'domcontentloaded',timeout:90000})
    const examples=p.locator('#mobile-glass-showcase').first()
    await trace(examples,'launcher')
    await examples.click()
    await p.getByText('移动场景',{exact:true}).first().click()
    await p.getByText('弹层',{exact:true}).first().click()
    await trace(p.locator('#glass-drop').first(),'dropdown')
    await trace(p.locator('#glass-pop').first(),'popover')
    await trace(p.locator('#glass-menu').first(),'menu')
    await trace(p.locator('.glass-examples__button').filter({hasText:'预览对话框'}).first(),'dialog')
  }
  await p.goto(preview+'?audit=move#/pages/spot/create',{waitUntil:'domcontentloaded',timeout:90000})
  const buttons=p.locator('.spot-entry__actions .mobile-action')
  await trace(buttons.first(),'primary')
  await trace(buttons.nth(1),'secondary')
  await trace(p.locator('#water-type').first(),'picker')
  assert.deepEqual(errors,[])
}

// Real Chrome touch events do not produce continuous mouse hover. Cancel
// the gestures so neither navigation nor a picker can mask a stuck spring.
async function checkTouchMotion({p,wait,scroll,shot,errors}) {
  await p.goto(preview+'?audit=touch#/pages/spot/create',{waitUntil:'domcontentloaded',timeout:90000})
  const buttons=p.locator('.spot-entry__actions .mobile-action')
  const client=await p.context().newCDPSession(p)
  const still=await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const controls=[['main',buttons.first()],['secondary',buttons.nth(1)],['picker',p.locator('#water-type').first()]]
  try {
    for(const [name,el] of controls){
      await el.waitFor()
      await scroll(el)
      await wait(650)
      const box=await el.boundingBox()
      const touchPoints=[{x:box.x+box.width/2,y:box.y+box.height/2}]
      await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints})
      await wait(620)
      const held=(await el.boundingBox()).width
      await shot(name+'-down')
      await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
      await wait(620)
      const released=(await el.boundingBox()).width
      await shot(name+'-cancel')
      console.log(name,{rest:box.width,held,released})
      const growth=still?0:Math.min(12,box.width*.08)
      assert.ok(Math.abs(held-box.width-growth)<1,name+' press')
      assert.ok(Math.abs(released-box.width)<1,name+' cancellation')
    }
    assert.deepEqual(errors,[])
  } finally {
    await client.detach()
  }
}

async function checkProviderSheet({p,wait,shot,errors}) {
  // Keep both the clipboard and every external app launch local to this tab.
  await p.addInitScript(() => {
    window.openedMaps=[]
    window.open=url=>{ window.openedMaps.push(url); return null }
    const capture=text=>{ window.copiedPlace=text }
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>capture(text)}, configurable:true})
    document.execCommand=cmd=>{
      if(cmd!=='copy')return false
      capture(document.activeElement.value)
      return true
    }
  })
  await p.goto(preview+'#/pages/home/index',{waitUntil:'domcontentloaded'})
  const entry=p.locator('.fishing-place-link:visible').first()
  await entry.tap()
  const map=p.locator('.mobile-map-chooser:visible').first()
  const sheet=p.getByRole('dialog',{name:'在地图中查看',exact:true}).first()
  const tap=label=>sheet.getByRole('button',{name:label,exact:true}).tap()
  async function check(name){
    await map.waitFor()
    await wait(1100)
    await shot(name)
    const metrics=await map.evaluate(el=>{
      const box=el.closest('.glass-sheet-frame,.mobile-sheet')
      const body=el.closest('.mobile-sheet__body').getBoundingClientRect()
      const area=el.getBoundingClientRect()
      const actions=[...box.querySelectorAll('.glass-buttons__item,.mobile-map-chooser__copy')]
      return {
        bottom:innerHeight-box.getBoundingClientRect().bottom,
        inset:area.bottom-body.bottom,
        overflow:document.documentElement.scrollWidth-innerWidth,
        hit:actions.map(btn=>{
          const b=btn.getBoundingClientRect()
          const center=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
          return b.y>=0 && b.height>=44 && b.bottom<=innerHeight+1 && btn.contains(center)
        }),
      }
    })
    console.log(name,metrics)
    assert.ok(metrics.inset<=2 && Math.abs(metrics.bottom)<=2,'drawer body and footer must fit without scrolling')
    assert.equal(metrics.overflow,0)
    assert.equal(metrics.hit.length,name==='web'?5:3)
    assert.ok(metrics.hit.every(Boolean))
    if (name === 'web') {
      for (const button of await map.locator('.glass-buttons__item').all()) {
        await checkButtonContrast(button, name)
      }
    }
  }
  await check('choose')
  await tap('复制地点')
  await check('copy')
  assert.equal(await p.evaluate(()=>window.copiedPlace),testPlace)
  await tap('高德地图')
  await check('web')
  for(const name of ['百度地图','高德网页版','百度网页版']){await tap(name);await wait(220)}
  const links=await p.evaluate(()=>window.openedMaps)
  assert.deepEqual(links.map(link=>new URL(link).hostname),['uri.amap.com','api.map.baidu.com','uri.amap.com','api.map.baidu.com'])
  assert.ok(links.every(link=>decodeURIComponent(link).includes(testPlace)))
  await tap('关闭地图选择')
  await map.waitFor({state:'hidden'})
  await wait(600)
  await entry.tap()
  await check('reopen')
  assert.deepEqual(errors,[])
}
