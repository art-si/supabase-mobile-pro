// Exercise the built Pages site with an isolated browser. All requests are served here.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'

const site = resolve(import.meta.dirname, '../artifacts/pages')
const root = 'https://art-si.github.io/supabase-mobile-pro/'
const specs = JSON.parse(readFileSync(resolve(import.meta.dirname,
  '../modules/supabase-mobile-workspace/src/workspace-directory-queries.json'), 'utf8'))
const apps = specs.map(({ code, title }, sort) => ({
  code, name: title, shortName: code.toUpperCase(), sort, visible: true, available: true,
  appType: 'hosted', baseUrl: root + code + '/'
}))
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
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.href.startsWith(root)) {
      const name = url.pathname.slice(new URL(root).pathname.length)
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
      case '/auth/v1/token': return reply(session)
      case '/auth/v1/user': return reply(user)
      case '/rest/v1/rpc/get_accessible_applications': return reply(apps)
      default: return reply([])
    }
  })
  await page.goto(root)
  await page.locator('input[autocomplete=username]').fill(user.email)
  await page.locator('input[autocomplete=current-password]').fill('fixture-only-password')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  for (const app of apps) {
    const tile = page.getByRole('button', { name: app.name + ' ' + app.shortName, exact: true })
    await tile.click()
    if (['platform', 'tms', 'vms'].includes(app.code)) {
      const url = new URL(root + 'apps/' + app.code + '/')
      await page.waitForURL(actual => actual.origin === url.origin && actual.pathname === url.pathname && !actual.search)
      await page.locator('input[type=password]').first().waitFor()
    } else {
      await page.waitForURL(actual => actual.hash.includes('/pages/tools/query?id=' + app.code))
      await page.getByText(specs[app.sort].features[0].name, { exact: true }).first().waitFor()
    }
    console.log('Opened', app.code)
    await page.goBack()
    await tile.waitFor()
  }
  // Open an existing bookmark as a fresh document with a known session.
  await page.goto('about:blank')
  await page.goto(root + '#/pages/home/index?app=platform')
  await page.waitForURL(url => url.pathname === '/supabase-mobile-pro/apps/platform/')
  await page.locator('input[type=password]').first().waitFor()
  await page.goBack()
  await page.getByRole('button', { name: '平台管理 PLATFORM', exact: true }).waitFor()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
