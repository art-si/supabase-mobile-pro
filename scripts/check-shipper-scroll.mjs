import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { developmentServers } from './workbench-development.mjs'

const webRoot = resolve(process.argv[2] || '../art-supabase-pro')
const { chromium } = createRequire(join(webRoot, 'package.json'))('@playwright/test')
const origin = process.env.SHIPPER_FLOW_URL || developmentServers().origin('shipper')
const output = process.env.SHIPPER_SCROLL_OUTPUT
if (output) await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const [width, colorScheme] of [[348, 'light'], [320, 'dark']]) {
    const context = await browser.newContext({ viewport: { width, height: 752 }, isMobile: true,
      hasTouch: true, colorScheme, reducedMotion: 'reduce', serviceWorkers: 'block' })
    const page = await context.newPage()
    const calls = []
    const pageErrors = []
    let failed = false
    page.setDefaultTimeout(12000)
    page.on('pageerror', cause => pageErrors.push(cause.message))
    await context.addInitScript(() => {
      localStorage.setItem('tms-shipper-staff', JSON.stringify({type:'boolean', data:true}))
      localStorage.setItem('tms-shipper-session', JSON.stringify({
        access_token:'isolated-scroll-token', refresh_token:'isolated-scroll-refresh',
        expires_at: Math.floor(Date.now()/1000)+600, user:{id:'fixture-scroller'}
      }))
    })
    await context.route('**/*', async route => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin === origin && req.method() === 'GET') return route.continue()
      if (!url.pathname.startsWith('/rest/v1/rpc/')) return route.abort()
      const headers = {'access-control-allow-origin':origin, 'access-control-allow-methods':'POST, OPTIONS',
        'access-control-allow-headers':'authorization,apikey,content-type'}
      if (req.method() === 'OPTIONS') return route.fulfill({status:204,headers})
      const reply = (json, status = 200) => route.fulfill({headers,json,status})
      const name = url.pathname.split('/').at(-1)
      if (name === 'get_menus_for_current_applications') return reply({tms:[
        {name:'TmsPendingWaybillList'}, {name:'TmsLoadedWaybillList'}, {name:'TmsOrderOpen'}, {name:'TmsDriverQuery'}]})
      if (name === 'get_current_user_button_permissions') return reply([
        {type:'button',name:'TmsOrderOpen:Create'},{type:'button',name:'TmsPendingWaybillList:Dispatch'},
        {type:'button',name:'TmsDriverQuery:View'}, {type:'button',name:'FinanceWaybillCost:View'}])
      if (name === 'tms_list_dispatch_workbench_secure') {
        const { p_mode:mode, p_from:offset } = req.postDataJSON()
        calls.push([mode,offset])
        if (offset === 20 && mode === 'pending' && !failed) { failed = true; return reply({message:'隔离追加失败'},503) }
        const total = mode === 'pending' ? 42 : 1
        const records = Array.from({length:Math.max(0,Math.min(20,total-offset))},(_,index) => {
          const id = mode+'-'+(offset+index+1)
          return {id,order_no:id,order_status:'pending_load',waybill_status:'in_transit',
            origin_station:'武汉联调站',destination_station:'十堰联调站',cargo_name:'隔离运输货物'}
        })
        return reply({records,total})
      }
      if (name === 'tms_list_drivers_secure' || name === 'tms_list_mainline_costs_secure') {
        const {p_from:offset,p_driver_id:driverId} = req.postDataJSON()
        const selecting = name === 'tms_list_drivers_secure'
        if (!selecting) assert.equal(driverId,'driver-21')
        const total = selecting ? 21 : 22
        const records = Array.from({length:Math.max(0,Math.min(20,total-offset))},(_,index) => {
          const row = offset + index + 1
          return selecting ? {id:'driver-'+row,driver_name:'联调司机 '+row}
            : {id:'cost-'+row,cost_no:'测试费用 '+row,amount:42.8,occurred_on:'2026-12-14'}
        })
        return reply({records,total})
      }
      return reply([])
    })
    await page.goto(origin+'/#/pages/home/index')
    await page.waitForURL(/#\/pages\/order\/index/)
    const rows = page.locator('.dispatch-row')
    const button = name => page.getByRole('button',{name,exact:true})
    await rows.nth(19).waitFor()
    assert.equal(await rows.count(),20)
    assert.deepEqual(calls,[['pending',0]])
    assert.equal(await button('发货').count(),0)
    assert.equal(await button('配载').count() + await button('合单').count() + await button('拆单').count(),0)
    assert.equal(await button('打开业务工作台').count(),0)
    assert.equal(await button('上一页').count()+await button('下一页').count(),0)
    assert.equal(await page.getByRole('link',{name:/打开 Web/}).count(),0)
    const footer = () => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await footer()
    await page.getByText('无法加载更多运单',{exact:true}).waitFor()
    assert.equal(await rows.count(),20)
    assert.deepEqual(calls,[['pending',0],['pending',20]])
    await button('重试').click()
    await rows.nth(39).waitFor()
    assert.equal(await rows.count(),40)
    await footer()
    await page.getByText('已加载全部 42 条',{exact:true}).waitFor()
    assert.equal(await rows.count(),42)
    assert.deepEqual(calls,[['pending',0],['pending',20],['pending',20],['pending',40]])
    await footer()
    const safe = await page.evaluate(() => {
      const tail = Array.from(document.querySelectorAll('.dispatch-row')).at(-1)
      const nav = document.querySelector('.bottom-nav__bar')
      return tail && nav && tail.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top + 1
    })
    assert(safe,'last row can fully clear the fixed bottom nav')
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (output) await page.screenshot({path:join(output,'staff-scroll-'+width+'-'+colorScheme+'.png')})
    await page.evaluate(() => window.scrollTo(0,0))
    await button('已配载').click()
    await page.getByText('loaded-1',{exact:true}).waitFor()
    assert.equal(await rows.count(),1)
    assert.deepEqual(calls.at(-1),['loaded',0])
    const cdp = await context.newCDPSession(page)
    const pointer = (type,y) => cdp.send('Input.dispatchTouchEvent',{
      type,touchPoints: type === 'touchEnd' ? [] : [{x:width/2,y}]
    })
    await pointer('touchStart', 200)
    for (const y of [220,255,290,330,370,410]) await pointer('touchMove',y)
    await pointer('touchEnd',410)
    await page.waitForFunction(() => !document.querySelector('.uni-pull-down-refresh'), null, {timeout:3500}).catch(() => {})
    await page.waitForTimeout(350)
    assert.deepEqual(calls.slice(-2),[['loaded',0],['loaded',0]],'pull-down should reload offset zero')
    if (width === 348) {
      await page.goto(origin+'/#/pages/mine/driver-settlement')
      await page.getByText('联调司机 20',{exact:true}).waitFor()
      await footer()
      await button('联调司机 21').click()
      await page.getByText('测试费用 20',{exact:true}).waitFor()
      await footer()
      await page.getByText('测试费用 22',{exact:true}).waitFor()
      await page.getByText('已加载全部 22 条',{exact:true}).waitFor()
      assert.equal(await button('上一页').count()+await button('下一页').count(),0)
      if (output) await page.screenshot({path:join(output,'driver-ledger-scroll.png')})
    }
    assert.deepEqual(pageErrors,[])
    await context.close()
  }
  console.log('PASS staff mobile scrolling: append, failure/retry, end, filters, pull-down, three tabs, and no Web-dispatch proxy')
} finally {
  await browser.close()
}
