// Browser-only regression: no production sign-in or requests.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { developmentServers } from './workbench-development.mjs'

const local = developmentServers()
const workbench = new URL(process.env.WORKBENCH_AUDIT_URL || local.origin('workspace'))
const web = resolve(process.argv[2] || '../art-supabase-pro', 'package.json')
const { chromium } = createRequire(web)('@playwright/test')
process.env.TMS_AUDIT_FIXTURE = '1'
const { fixtureAccount, fixturePassword, useAuditFixture } =
  await import('../modules/supabase-mobile-tms-driver/scripts/audit-fixture.mjs')
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--disable-gpu'] })
const button = (page,name) => page.getByRole('button',{name,exact:true})
const output = process.env.WORKBENCH_AUDIT_OUTPUT
if (output) await mkdir(output,{recursive:true})
try {
  for (const { kind, width, theme } of [
    { kind:'driver',width:348,theme:'light' },
    { kind:'shipper',width:320,theme:'dark' },
  ]) {
    const origin = local.origin(kind)
    const context = await browser.newContext({ viewport:{width,height:790}, isMobile:true, hasTouch:true,colorScheme:theme,reducedMotion:'reduce' })
    try {
      if (kind==='driver') await useAuditFixture(context,origin)
      else await context.route('**/*',route => new URL(route.request().url()).origin===origin ? route.continue() : route.abort())
      await context.route(url=>url.origin===workbench.origin,route=>route.continue())
      const page = await context.newPage()
      page.setDefaultTimeout(30000)
      await page.goto(origin)
      if (kind==='driver') {
        await page.locator('input').nth(0).fill(fixtureAccount)
        await page.locator('input').nth(1).fill(fixturePassword)
        await page.locator('.login-form__button').click()
      } else await button(page,'进入演示').click()
      await page.waitForURL(/#\/pages\/home\/index/)
      const actions = button(page,'工作台操作')
      await actions.click()
      const back = button(page,'返回工作台')
      await back.waitFor()
      const menu = page.getByRole('dialog',{name:'工作台操作'})
      assert.equal(await menu.getByRole('button').filter({hasText:'返回工作台'}).count(),1)
      assert.equal(await menu.locator('.mobile-action-menu__row').first().getAttribute('aria-label'),'返回工作台')
      const dimensions = await back.boundingBox()
      assert(dimensions && dimensions.height>=44 && dimensions.width>=44)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true)
      if (output) await page.screenshot({path:join(output,kind+'-'+theme+'.png')})
      await button(page,'外观设置').click()
      await page.waitForURL(/#\/pages\/settings\/index/)
      await page.goBack()
      await actions.click()
      await Promise.all([page.waitForURL(url=>url.origin===workbench.origin), back.click()])
      assert.equal(context.pages().length,1)
      assert.equal(new URL(page.url()).search,'')
      console.log('PASS '+kind+' same-tab return; appearance settings retained; first action ≥44px')
    } finally { await context.close() }
  }
} finally { await browser.close() }
