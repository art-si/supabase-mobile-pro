// Exercise the built Pages site with an isolated browser. All requests are served here.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'

const site = resolve(process.env.PAGES_AUDIT_SITE || resolve(import.meta.dirname, '../artifacts/pages'))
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
  platform: '切换业务平台', mdm: '切换业务平台', tms: '切换业务平台', vms: '切换业务平台',
  smis: '切换业务平台', 'tms-driver': '工作台操作', 'tms-shipper': '工作台操作'
}
const user = { id: '12345678-abcd-4567-89ab-123456789abc', email: 'navigation@example.invalid' }
const headers = {
  'access-control-allow-origin': new URL(root).origin,
  'access-control-allow-headers': 'content-type,apikey,authorization,prefer',
  'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS'
}
const session = { access_token: 'fixture-only-session', refresh_token: 'fixture-only-refresh', expires_in: 3600, user }
// On Windows, hardware compositing can stall Chrome when a glass iframe is
// detached during input dispatch. Keep WebGL available through the software path.
const browser = await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'win32' ? ['--disable-gpu'] : []
})
try {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, serviceWorkers: 'block'
  })
  // Use Playwright's full action timeout. CI may render nested glass surfaces in software.
  const errors = []
  const tenant = '33333333-3333-4333-8333-333333333333'
  const unitId = '44444444-4444-4444-8444-444444444444'
  const unit = { id: unitId, tenant_id: tenant, unit_code: 'KG', unit_name: '千克', dimension: '质量', symbol: 'kg',
    is_base_unit: true, decimal_places: 2, conversion_factor: 1, status: 'enabled', sort: 10 }
  const menusMdm = ['MaterialArchive', 'UnitOfMeasure', 'MaterialType', 'MaterialCategory', 'MaterialAttributeGroup', 'MaterialCodeRule',
    'SalesCustomer', 'SalesProject', 'PurchaseSupplier', 'WarehouseDefinition', 'WarehouseZone', 'WarehouseBin', 'StockMovementType',
    'PaymentPurpose', 'PaymentTerm', 'ReceiptCondition', 'SettlementMethod', 'ProductionDepartment', 'WorkCenter', 'Workstation',
    'OperationSet', 'ProcessRoute', 'BomMaintenance', 'BusinessType', 'DocumentType', 'ComponentType']
  let created
  let deleted = false
  const references = true
  let readonly = false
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
      if (name === 'apps/mdm/' && request.isNavigationRequest()) await firstModule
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
          mdm: [...menusMdm, 'Workbench', 'OrganizationDirectory', 'VehicleDirectory', 'EmployeeDirectory'].map(name =>
            ({ type: 'menu', name: 'Mdm' + name, path: '/mdm/' + name })),
          platform: [
            { id: 'system', type: 'directory', name: 'System', path: '/system' },
            { id: 'user', parentId: 'system', type: 'menu', name: 'User', path: '/system/user', meta: { title: '用户管理' } }
          ],
          tms: [{ type: 'menu', path: '/tms/order-list' }],
          vms: [{ type: 'menu', path: '/vms/vehicle-archive-manage' }]
        }
        return reply({ [code]: menus[code] || [] })
      }
      case '/rest/v1/sys_user': return reply(url.searchParams.get('select')?.startsWith('tenant_id,user_name') ? [{ tenant_id: tenant, user_name: '资料管理员', nick_name: '李明' }] : [])
      case '/rest/v1/rpc/current_is_super': return reply(false)
      case '/rest/v1/rpc/get_current_user_button_permissions':
        return reply(menusMdm.flatMap(menu => (readonly ? ['View'] : ['View', 'Add', 'Edit', 'Copy', 'Enable', 'Disable', 'Delete'])
          .map(action => ({ type: 'button', name: 'Mdm' + menu + ':' + action }))))
      case '/rest/v1/rpc/get_record_delete_dependency_details':
        return reply(references && url.searchParams.get('offset') === '0'
          ? [{ resource_id: unitId, record_no: 'MAT-001', record_summary: '轴承', record_status: '启用', source_table: 'mdm_material' }] : [])
      case '/rest/v1/mdm_unit_of_measure':
        if (request.method() === 'POST') {
          created = request.postDataJSON()
          return reply([{ id: unitId }])
        }
        if (request.method() === 'DELETE') deleted = true
        return reply([unit])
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
  const chooserDialog = scope => scope.getByRole('dialog', { name: '选择业务平台', exact: true })
  async function verifyChooser(scope, app, canReturn = true) {
    const dialog = chooserDialog(scope)
    await dialog.getByRole('button', { name: app.name, exact: true, pressed: true }).waitFor()
    assert.equal(await button(dialog, '返回工作台').count(), canReturn ? 1 : 0)
    assert.equal(await dialog.locator('.app-row').count(), apps.filter(row => row.visible).length)
    const layout = await dialog.evaluate((el, canReturn) => {
      function required(parent, selector) {
        const node = parent.querySelector(selector)
        if (!node) throw new Error('Missing platform chooser element: ' + selector)
        const box = node.getBoundingClientRect()
        if (!box.width || !box.height) throw new Error('Empty platform chooser element: ' + selector)
        return { node, box }
      }
      const { node: header, box } = required(el, '.glass-sheet-heading, .mobile-sheet__header')
      // The glass drawer adds spacing below its heading. Both renderers center
      // the title and close control within the content box of the header.
      const style = getComputedStyle(header)
      const top = box.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop)
      const bottom = box.bottom - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingBottom)
      const center = box => box.top + box.height / 2
      const title = required(header, 'h2, [role="heading"]').box
      const close = required(header, '[aria-label="关闭平台选择"]').box
      const back = canReturn && required(el, '[aria-label="返回工作台"]').box
      return {
        offsets: [title, close].map(item => center(item) - (top + bottom) / 2),
        gaps: back && [back.top - box.bottom, required(el, '.app-row').box.top - back.bottom],
        overflow: el.scrollWidth > el.clientWidth,
      }
    }, canReturn)
    assert.ok(layout.offsets.every(offset => Math.abs(offset) <= 1), JSON.stringify(layout))
    if (canReturn) assert.ok(layout.gaps[0] > 0 && Math.abs(layout.gaps[0] - layout.gaps[1]) <= 1, JSON.stringify(layout))
    assert.equal(layout.overflow, false)
    return dialog
  }
  async function openClient(app) {
    await tile(app).click()
    const menu = embedded[app.code]
    await button(frame, menu).click()
    // Driver and Shipper also have a same-named button in the inert page header.
    const dialog = menu === '切换业务平台' ? await verifyChooser(frame, app)
      : frame.getByRole('dialog', { name: menu, exact: true })
    const back = button(dialog, '返回工作台')
    await back.waitFor()
    assert.equal(await frame.locator('input[type=password]').count(), 0)
    const child = page.frames().find(child => child.parentFrame() === page.mainFrame())
    assert.equal(new URL(child.url()).pathname, new URL('apps/' + app.code + '/', root).pathname)
    return back
  }
  async function checkModule(app) {
    await page.waitForURL(url => url.hash.includes('/pages/tools/query?id=' + app.code))
    await page.getByText(specs[app.sort].features[0].name, { exact: true }).first().waitFor()
    if (app.code === 'fms') {
      const screen = page.locator('uni-page').last()
      const search = screen.getByRole('searchbox', { name: '搜索应用功能' })
      await button(screen, '资金').tap()
      await search.fill('出差')
      await button(screen, '在全部分类中搜索').tap()
      await screen.getByText('出差申请', { exact: true }).waitFor()
      assert.equal(await search.inputValue(), '出差')
      await search.fill('不存在的功能')
      await button(screen, '查看全部功能').tap()
      await screen.getByText('出差申请', { exact: true }).waitFor()
      await page.waitForFunction(input => input.value === '', await search.elementHandle())
    }
    await button(page, '切换业务平台').click()
    await verifyChooser(page, app)
    await button(page, '返回工作台').click()
    await tile(app).waitFor()
  }
  console.log('Cancel a cold launch while the master data page is downloading')
  await openClient(platform)
  const startup = page.locator('.mobile-startup').filter({ hasText: mdm.name })
  try {
    await button(frame, mdm.name).click()
    await button(startup, '返回工作台').click()
    await tile(mdm).waitFor()
  } finally {
    allowModule()
  }
  for (const app of clients) {
    console.log('Launching', app.code)
    if (Object.hasOwn(embedded, app.code)) {
      const back = await openClient(app)
      await back.click()
      await page.locator('iframe').waitFor({ state: 'detached' })
      await tile(app).waitFor()
    } else {
      await tile(app).click()
      await checkModule(app)
    }
  }
  console.log('Reopen the chooser after reaching the last app')
  await page.setViewportSize({ width: 320, height: 640 })
  await openClient(platform)
  const chooser = chooserDialog(frame)
  await chooser.locator('.app-row').last().scrollIntoViewIfNeeded()
  await button(chooser, '关闭平台选择').click()
  await chooser.waitFor({ state: 'hidden' })
  await button(frame, embedded.platform).click()
  await verifyChooser(frame, platform)
  await page.setViewportSize({ width: 375, height: 812 })
  console.log('Switch from platform to master data')
  // Hold the grant check open so a fast test server cannot hide a missing startup view.
  let allowDirectory
  waitForDirectory = new Promise(resolve => { allowDirectory = resolve })
  try {
    await button(frame, mdm.name).click()
    const loading = page.locator('.mobile-startup').filter({ hasText: mdm.name })
    await loading.getByText('正在进入' + mdm.name + '…', { exact: true }).waitFor()
    await button(loading, '返回工作台').waitFor()
  } finally {
    allowDirectory()
    waitForDirectory = undefined
  }
  await button(frame, '物料编码').waitFor()
  assert.equal(await frame.getByText('待接入').count(), 0)
  await button(frame, '计量单位').click()
  await button(frame, '查看千克').click()
  await button(frame, '删除').click()
  await frame.getByText('MAT-001', { exact: true }).waitFor()
  assert.equal(deleted, false)
  await button(frame, '关闭关联记录检查').click()
  await button(frame, '关闭详情').click()
  await button(frame, '新增计量单位').click()
  await frame.locator('#unit_code-input').fill('cm')
  await frame.locator('#unit_name-input').fill('厘米')
  await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/mdm_unit_of_measure') && response.request().method() === 'POST'),
    button(frame, '保存').click()
  ])
  await frame.locator('#unit_code-input').waitFor({ state: 'detached' })
  assert.equal(created.unit_code, 'CM')
  assert.equal(created.tenant_id, tenant)
  assert.equal(created.base_unit_id, null)
  await button(frame, '返回上一页').click()
  await frame.getByText('我的', { exact: true }).last().click()
  await frame.getByText('外观设置', { exact: true }).first().click()
  await frame.getByText('跟随系统', { exact: true }).first().waitFor()
  await button(frame, '返回上一页').click()
  await frame.getByRole('link', { name: '工作台', exact: true }).click()
  await button(frame, '切换业务平台').click()
  await button(frame, platform.name).click()
  await button(frame, embedded.platform).click()
  await verifyChooser(frame, platform)
  await button(chooser, '返回工作台').click()
  await tile(platform).waitFor()
  await openClient(platform)
  await button(frame, '运输管理').click()
  await button(frame, embedded.tms).click()
  await verifyChooser(frame, apps.find(app => app.code === 'tms'))
  await button(chooser, '返回工作台').click()
  await tile(platform).waitFor()
  assert.equal(passwords, 1)
  // A stale tile cannot grant access after the directory has revoked it.
  hidePlatform = true
  await tile(platform).click()
  await button(frame, '返回工作台').last().waitFor()
  assert.equal(await button(frame, embedded.platform).count(), 0)
  hidePlatform = false
  await page.goto(root + 'apps/platform/')
  await page.locator('input[autocomplete=username]').fill(user.email)
  await page.locator('input[autocomplete=current-password]').fill('fixture-only-password')
  await button(page, '登录').click()
  await button(page, embedded.platform).click()
  await verifyChooser(page, platform, false)
  await button(page, mdm.name).waitFor()
  assert.equal(await button(page, '返回工作台').count(), 0)
  await button(page, mdm.name).click()
  await page.waitForURL(url => url.pathname.endsWith('/apps/mdm/'))
  readonly = true
  await page.locator('input[autocomplete=username]').fill(user.email)
  await page.locator('input[autocomplete=current-password]').fill('fixture-only-password')
  await button(page, '登录').click()
  await button(page, '计量单位').click()
  await button(page, '查看千克').waitFor()
  assert.equal(await button(page, '新增计量单位').count(), 0)
  await button(page, '返回上一页').click()
  await button(page, embedded.mdm).click()
  await verifyChooser(page, mdm, false)
  await button(page, platform.name).waitFor()
  assert.equal(await button(page, '返回工作台').count(), 0)
  for (const reducedMotion of ['no-preference', 'reduce']) {
    console.log('Check legacy master data bookmark', reducedMotion)
    await page.emulateMedia({ reducedMotion })
    await page.goto(root + 'mdm/', { waitUntil: 'commit' })
    await button(frame, embedded.mdm).click()
    const dialog = await verifyChooser(frame, mdm)
    await button(dialog, '返回工作台').click()
    await page.locator('iframe').waitFor({ state: 'detached' })
    await tile(mdm).waitFor()
  }
  assert.equal(passwords, 3)
  assert.deepEqual(errors, [])
  console.log('Verified workspace sign-in, app switching, revocation and direct sign-in')
} finally {
  await browser.close()
}
