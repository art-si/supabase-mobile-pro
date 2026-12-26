import assert from 'node:assert/strict'
import { mobileOrigin, employeeFixture, verifyMobileOrder } from '../modules/supabase-mobile-tms/scripts/shipper-order-flow.mjs'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { developmentServers } from './workbench-development.mjs'

const origin = process.env.SHIPPER_FLOW_URL || developmentServers().origin('shipper')
const webRoot = resolve(process.argv[2] || '../art-supabase-pro')
const { chromium } = createRequire(join(webRoot,'package.json'))('@playwright/test')
const output = process.env.SHIPPER_FLOW_OUTPUT
const now = '2026-12-14T07:02:00Z'
const ids = {
  order:'14141414-eeee-44aa-8c00-000000000001', origin:'14141414-eeee-44aa-8c00-000000000002',
  target:'14141414-eeee-44aa-8c00-000000000003', tenant:'14141414-eeee-44aa-8c00-000000000004',
  customer:'14141414-eeee-44aa-8c00-000000000005',
}
const stations = [{ id:ids.origin,name:'武汉联调站' },{ id:ids.target,name:'十堰联调站' }]
const profile = { displayName:'联调货主',customerName:'隔离测试客户',tenantName:'隔离测试服务商',canCreate:true }
const state = { order:null,waybill:null,createCalls:0,trace:[] }
const button = (page,name) => page.getByRole('button',{name,exact:true})

async function createShipperPage(browser,kind,theme='light') {
  const account = kind+'@fixture.invalid'
  const token = kind+'-specific-qa-token'
  const staff = kind === 'staff' || kind === 'staff-readonly'
  const mobile = staff ? employeeFixture({ token, ids, stations, now, canCreate:kind==='staff' }) : null
  const context = await browser.newContext({ serviceWorkers:'block',viewport:{width:theme==='dark'?320:375,height:820},isMobile:true,hasTouch:true,colorScheme:theme,reducedMotion:'reduce' })
  const headers = {'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type,x-art-tenant-scope','access-control-allow-methods':'POST,GET,OPTIONS'}
  const calls = []
  await context.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url())
    if (url.origin===new URL(origin).origin) return route.continue()
    if (mobile && url.origin===mobileOrigin && req.method()==='GET') return route.continue()
    if (!/^\/(auth|functions|rest)\/v1\//.test(url.pathname)) return route.abort()
    if (req.method()==='OPTIONS') return route.fulfill({status:204,headers})
    const reply=(json,status=200)=>route.fulfill({status,headers,json})
    const body=req.method()==='POST'?req.postDataJSON():null
    if (url.pathname==='/auth/v1/token') {
      assert.equal(body.email,account)
      assert.equal(body.password,'fixture-password')
      return reply({access_token:token,refresh_token:kind+'-fixture-refresh',expires_in:3600,user:{id:kind+'-fixture-id',email:account}})
    }
    assert.equal(req.headers().authorization,'Bearer '+token)
    if (mobile && url.pathname!=='/functions/v1/tms-shipper') return mobile.handle({req,url,body,reply})
    if (url.pathname!=='/functions/v1/tms-shipper') return reply([])
    calls.push(body.action)
    if (staff) return reply({code:'SHIPPER_NOT_BOUND'},403)
    const permission = kind==='customer'
    if (body.action==='profile') return reply({...profile,canCreate:permission})
    if (body.action==='dashboard') return reply({profile:{...profile,canCreate:permission},counts:{pending:state.order?1:0,in_progress:0,signed:0,cancelled:0},recent:state.order?[state.order]:[]})
    if (body.action==='stations') return reply(stations)
    if (body.action==='saved_items' || body.action==='messages') return reply([])
    if (body.action==='list') return reply({items:state.order?[state.order]:[],nextCursor:null})
    if (body.action==='detail') {
      if (state.order?.id!==body.params?.id) return reply({code:'SHIPPER_ORDER_NOT_FOUND'},404)
      return reply({...state.order,batches:state.waybill ? [state.waybill] : []})
    }
    if (body.action==='create') {
      assert(permission && !state.order,'Only the bound shipper creates the fixture; one submission only')
      const draft=body.params
      assert.equal(draft.originStationId,ids.origin)
      assert.equal(draft.destinationStationId,ids.target)
      assert.match(draft.requestId,/^[a-zA-Z0-9-]{8,70}$/)
      assert.equal(draft.cargo[0].name,'验收钢材')
      state.createCalls++
      state.trace.push('shipper-create')
      state.order={id:ids.order,orderNo:'QA-SHIPMENT-1414',status:'pending_load',tenantId:ids.tenant,customerId:ids.customer,
        origin:stations[0].name,destination:stations[1].name,originStationId:ids.origin,destinationStationId:ids.target,
        sender:draft.sender,receiver:draft.receiver,cargo:draft.cargo,cargoName:draft.cargo[0].name,cargoQuantity:draft.cargo[0].quantity,
        cargoUnit:'件',cargoWeightKg:0,cargoVolumeM3:0,createdAt:now,remark:null,signedAt:null}
      return reply({id:state.order.id,orderNo:state.order.orderNo})
    }
    return reply({code:'NOT_FOUND'},404)
  })
  const page=await context.newPage()
  page.setDefaultTimeout(18000)
  await page.goto(origin)
  await page.locator('input[autocomplete=username]').fill(account)
  await page.locator('input[autocomplete=current-password]').fill('fixture-password')
  await button(page,'登录').click()
  await page.waitForURL(staff ? /#\/pages\/order\/index/ : /#\/pages\/home\/index/)
  if (staff) {
    const nav = page.getByRole('navigation', { name: '主导航' })
    await nav.getByRole('link', { name: '运单', exact: true }).waitFor()
    assert.deepEqual(await nav.getByRole('link').evaluateAll(links => links.map(el => el.getAttribute('aria-label'))), ['运单', '消息', '我的'])
    assert.equal(await button(nav, '发货').count(), 0)
    await page.goto(new URL('/#/pages/home/index', page.url()).href)
    await page.waitForURL(/#\/pages\/order\/index/)
    assert.equal(await button(page, '发货开单').count(), 0)
  } else if (kind === 'customer') {
    await button(page, '我要发货').waitFor()
    assert.equal(await button(page.getByRole('navigation', { name: '主导航' }), '发货').count(), 0)
  }
  return {page,context,calls,mobile}
}

async function seeProgress(page,title,shot) {
  await page.getByRole('progressbar',{name:'运输进度'}).waitFor()
  await page.getByText(title,{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no viewport overflow')
  const refresh=button(page,'刷新进度')
  await refresh.waitFor()
  const bounds=await refresh.boundingBox()
  assert(bounds && bounds.width>=44 && bounds.height>=44,'refresh is touch-sized')
  if (output && shot) await page.screenshot({ path:join(output,shot+'.png'),animations:'disabled',fullPage:true })
}
async function fillForm(page) {
  const field=id=>page.locator('#'+id+' input, #'+id+' textarea')
  for (const [label,name] of [['发货站点',stations[0].name],['收货站点',stations[1].name]]) {
    await button(page,label).click()
    await page.getByRole('dialog',{name:label,exact:true}).getByRole('button',{name,exact:true}).click()
  }
  for (const [id,value] of Object.entries({'sender-name':'测试发货','sender-phone':'18000000001','sender-address':'联调库1号门','receiver-name':'测试收货','receiver-phone':'18000000003','receiver-address':'联调库2号门','cargo-1-name':'验收钢材','cargo-1-quantity':'10'})) await field(id).fill(value)
  await button(page,'提交发货委托').click()
}
if (output) await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--disable-gpu']})
try {
  const shipper=await createShipperPage(browser,'customer')
  await button(shipper.page,'我要发货').click()
  await fillForm(shipper.page)
  await shipper.page.getByText('发货委托已提交，服务商将安排运输。',{exact:true}).waitFor()
  await seeProgress(shipper.page,'等待物流服务商配载派车；派单后指定司机才能接单。','shipper-awaiting-dispatch')
  assert.equal(state.createCalls,1)

  const bridge=process.env.SHIPPER_FLOW_BRIDGE
  if (bridge) {
    const { dispatchAndAccept }=await import(pathToFileURL(resolve(bridge)).href)
    await dispatchAndAccept({browser,state,refreshShipper: async()=>{
      await button(shipper.page,'刷新进度').click()
      await seeProgress(shipper.page,'已配载，等待司机接单。','shipper-waiting-for-driver')
    }})
    await button(shipper.page,'刷新进度').click()
    await seeProgress(shipper.page,'司机已接单，等待提货。','shipper-driver-accepted')
    assert.equal(await shipper.page.getByText(state.waybill.waybillNo,{exact:true}).count(),1)
    await shipper.page.setViewportSize({width:320,height:820})
    await shipper.page.emulateMedia({colorScheme:'dark'})
    await seeProgress(shipper.page,'司机已接单，等待提货。','shipper-driver-accepted-dark-320')
    await shipper.page.setViewportSize({width:440,height:820})
    await seeProgress(shipper.page,'司机已接单，等待提货。')
  }

  const reader=await createShipperPage(browser,'readonly','dark')
  await button(reader.page,'查看我的订单').waitFor()
  assert.equal(await button(reader.page,'我要发货').count(),0)
  await reader.page.goto(origin+'/#/pages/order/create')
  await reader.page.getByText('当前账号可查询订单',{exact:true}).waitFor()
  assert.equal(await button(reader.page,'提交发货委托').count(),0)
  assert.equal(reader.calls.includes('create'),false)
  await reader.context.close()

  const employee=await verifyMobileOrder({browser,createShipperPage,bridge,output})
  console.log(JSON.stringify({passed:true,orderNo:state.order.orderNo,waybillNo:state.waybill?.waybillNo,trace:state.trace,employee,bridge:Boolean(bridge)}))
} finally {await browser.close()}
