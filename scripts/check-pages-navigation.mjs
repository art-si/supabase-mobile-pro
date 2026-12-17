// Exercise the built Pages site with an isolated browser. All requests are served here.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'

const site = resolve(import.meta.dirname, '../artifacts/pages')
const root = process.env.PAGES_BASE_URL || 'https://art-si.github.io/supabase-mobile-pro/'
const directory = 'https://art-si.github.io/supabase-mobile-pro/'
const specs = JSON.parse(readFileSync(resolve(import.meta.dirname,
  '../modules/supabase-mobile-workspace/src/workspace-directory-queries.json'), 'utf8'))
const apps = specs.map(({ code, title }, sort) => ({
  code, name: title, shortName: code.toUpperCase(), sort, visible: true, available: true,
  appType: 'hosted', baseUrl: directory + code + '/'
}))
apps.push({
  code: 'smis', name: '安全生产管理', shortName: 'SMIS', sort: apps.length, visible: true, available: true,
  appType: 'hosted', baseUrl: 'https://art-si.github.io/supabase-mobile-smis/'
})
const embedded = {
  platform: '切换业务平台', tms: '运输管理操作', vms: '车辆管理操作',
  smis: '', 'tms-driver': '工作台操作', 'tms-shipper': '工作台操作'
}
const user = { id: '12345678-abcd-4567-89ab-123456789abc', email: 'navigation@example.invalid' }
const headers = {
  'access-control-allow-origin': new URL(root).origin,
  'access-control-allow-headers': 'content-type,apikey,authorization',
  'access-control-allow-methods': 'GET,POST,OPTIONS'
}
const session = { access_token: 'fixture-only-session', refresh_token: 'fixture-only-refresh', expires_in: 3600, user }
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, serviceWorkers: 'block'
  })
  page.setDefaultTimeout(15000)
  const errors = []
  let passwords = 0
  let hidePlatform = false
  let waitForDirectory
  let allowModule
  const firstModule = new Promise(resolve => { allowModule = resolve })
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.href.startsWith(root)) {
      const name = url.pathname.slice(new URL(root).pathname.length)
      if (name.includes('pages-tools-query') && name.endsWith('.js')) await firstModule
      const path = resolve(site, name + (url.pathname.endsWith('/') ? 'index.html' : ''))
      if (request.headers().authorization || url.href.includes('fixture-only-')) errors.push('Credential sent to static host')
      if (!path.startsWith(site + sep) || !existsSync(path) || !statSync(path).isFile()) {
        return route.fulfill({ status: 404 })
      }
      return route.fulfill({ path })
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const reply = json => route.fulfill({ headers, json })
    switch (url.pathname) {
      case '/rest/v1/sys_param':
        return reply([{ param_value: { siteName: '工作台', captchaEnabled: false, maintenanceEnabled: false } }])
      case '/functions/v1/check_user_status': return reply({ allowed: true })
      case '/auth/v1/token':
        if (url.searchParams.get('grant_type') === 'password') passwords++
        return reply(session)
      case '/auth/v1/user': return reply(user)
      case '/rest/v1/rpc/get_accessible_applications':
        await waitForDirectory
        return reply(apps.filter(app => !(hidePlatform && app.code === 'platform')))
      case '/rest/v1/rpc/get_menus_for_current_applications': {
        const [code] = request.postDataJSON().p_app_codes
        const menus = {
          platform: [
            { id: 'system', type: 'directory', name: 'System', path: '/system' },
            { id: 'user', parentId: 'system', type: 'menu', name: 'User', path: '/system/user', meta: { title: '用户管理' } }
          ],
          tms: [{ type: 'menu', path: '/tms/order-list' }],
          vms: [{ type: 'menu', path: '/vms/vehicle-archive-manage' }]
        }
        return reply({ [code]: menus[code] || [] })
      }
      case '/rest/v1/rpc/vms_list_vehicle_archives_secure': return reply({ records: [], rows: [], total: 0 })
      case '/rest/v1/rpc/smis_get_hazard_reporting_options_secure': return reply({ profile: { id: user.id }, organizations: [], sites: [] })
      case '/rest/v1/rpc/tms_get_driver_mobile_profile': return reply({ driver: { id: user.id, name: '测试司机' } })
      case '/functions/v1/tms-shipper': return reply({ canCreate: true, profile: { canCreate: true, customerName: '验收' }, counts: {}, recent: [], orders: [], records: [] })
      default: return reply([])
    }
  })
  await page.goto(root)
  await page.locator('input[autocomplete=username]').fill(user.email)
  await page.locator('input[autocomplete=current-password]').fill('fixture-only-password')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  const button = (scope, name) => scope.getByRole('button', { name, exact: true })
  const tile = app => button(page, app.name + ' ' + app.shortName)
  const clients = [
    ...apps,
    { code: 'tms-driver', name: '司机端', shortName: 'DRIVER' },
    { code: 'tms-shipper', name: '货主端', shortName: 'SHIPPER' }
  ]
  const platform = apps.find(a => a.code === 'platform')
  const mdm = apps.find(a => a.code === 'mdm')
  const frame = page.frameLocator('iframe')
  async function openClient(app) {
    await tile(app).click()
    const menu = embedded[app.code]
    if (menu) await button(frame, menu).click()
    else await frame.getByText('现场隐患上报', { exact: true }).first().waitFor()
    await button(frame, '返回工作台').waitFor()
    assert.equal(await frame.locator('input[type=password]').count(), 0)
    const child = page.frames().find(child => child.parentFrame() === page.mainFrame())
    assert.equal(new URL(child.url()).pathname, new URL('apps/' + app.code + '/', root).pathname)
  }
  async function checkModule(app) {
    await page.waitForURL(url => url.hash.includes('/pages/tools/query?id=' + app.code))
    await page.getByText(specs[app.sort].features[0].name, { exact: true }).first().waitFor()
    await button(page, '返回工作台').click()
    await tile(app).waitFor()
  }
  console.log('Cancel a cold launch while the master data page is downloading')
  await openClient(platform)
  await button(frame, mdm.name).click()
  const startup = page.locator('.mobile-startup').filter({ hasText: mdm.name })
  try {
    await button(startup, '返回工作台').click()
    await tile(mdm).waitFor()
  } finally {
    allowModule()
  }
  for (const app of clients) {
    console.log('Launching', app.code)
    if (Object.hasOwn(embedded, app.code)) {
      await openClient(app)
      await button(frame, '返回工作台').click()
      await page.locator('iframe').waitFor({ state: 'detached' })
      await tile(app).waitFor()
    } else {
      await tile(app).click()
      await checkModule(app)
    }
  }
  console.log('Switch from platform to master data')
  await openClient(platform)
  // Hold the grant check open so a fast test server cannot hide a missing startup view.
  let allowDirectory
  waitForDirectory = new Promise(resolve => { allowDirectory = resolve })
  try {
    await button(frame, mdm.name).click()
    const loading = page.locator('.mobile-startup').filter({ hasText: mdm.name })
    await loading.getByText('正在打开应用…', { exact: true }).waitFor()
    await button(loading, '返回工作台').waitFor()
  } finally {
    allowDirectory()
    waitForDirectory = undefined
  }
  await checkModule(mdm)
  await openClient(platform)
  await button(frame, '运输管理').click()
  await button(frame, embedded.tms).click()
  await button(frame, '返回工作台').click()
  await tile(platform).waitFor()
  assert.equal(passwords, 1)
  // A stale tile cannot grant access after the directory has revoked it.
  hidePlatform = true
  await tile(platform).click()
  await button(frame, '返回工作台').waitFor()
  assert.equal(await button(frame, embedded.platform).count(), 0)
  hidePlatform = false
  await page.goto(root + 'apps/platform/')
  await page.locator('input[autocomplete=username]').fill(user.email)
  await page.locator('input[autocomplete=current-password]').fill('fixture-only-password')
  await button(page, '登录').click()
  await button(page, embedded.platform).click()
  await button(page, mdm.name).waitFor()
  assert.equal(await button(page, '返回工作台').count(), 0)
  await button(page, mdm.name).click()
  await checkModule(mdm)
  console.log('Check legacy master data bookmark')
  await page.goto(root + 'mdm/', { waitUntil: 'commit' })
  await checkModule(mdm)
  assert.equal(passwords, 2)
  assert.deepEqual(errors, [])
  console.log('Verified workspace sign-in, app switching, revocation and direct sign-in')
} finally {
  await browser.close()
}
