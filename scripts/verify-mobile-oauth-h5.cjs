// Browser-only fixtures; never contact Supabase or a third party with test credentials.
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const path = require('node:path')
const fs = require('node:fs')
const { chromium } = require('playwright')
const [workspace, platform, output] = process.argv.slice(2)
if (!workspace || !platform || !output) throw Error('Pass Workspace and Platform fixture dist directories and a screenshot directory')
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' }
const names = ['微信', '钉钉', '企业微信', '飞书']
const channels = ['wechat', 'dingtalk', 'wecom', 'feishu'].map((key, index) => ({
  key, label: names[index], provider: 'custom:' + key, enabled: true, allowLinking: true,
  icon: 'ri:' + ['wechat-fill', 'dingding-fill', 'wechat-2-fill', 'building-2-line'][index],
}))
const id = '12345678-abcd-4567-89ab-123456789abc'
const emailId = '12345678-abcd-4567-89ab-123456789aaa'
const identity = '12345678-abcd-4567-89ab-123456789bbb'
const actor = { id, email: 'mobile-identity@example.test' }
const token = 'fixture.' + Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 900 })).toString('base64url') + '.signature'
const button = (page, name) => page.getByRole('button', { name, exact: true })
// --methods: build both H5 apps with VITE_<APP>_H5_OAUTH_UNAVAILABLE=custom:dingtalk.
// Exercise the real account row controls in addition to the same isolated PKCE exchange.
const methodsOnly = process.argv.includes('--methods')
async function inspectMethods(page, stage, screenshot) {
  const disabled = button(page, '绑定钉钉')
  assert(await disabled.isDisabled())
  assert.equal(await disabled.getAttribute('tabindex'), '-1')
  const checks = await page.evaluate(() => {
    const group = document.querySelector('.login-method__action').closest('.mobile-group')
    const css = node => getComputedStyle(node)
    function luminance(rgb) {
      const channels = rgb.match(/[.\d]+/g).slice(0, 3).map(Number).map(c => c <= 10 ? c / 3294.6 : ((c / 255 + .055) / 1.055) ** 2.4)
      return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722 + .05
    }
    function contrast(node) {
      let parent = node
      while (parent && css(parent).backgroundColor === 'rgba(0, 0, 0, 0)') parent = parent.parentElement
      const fg = luminance(css(node).color)
      const bg = luminance(css(parent).backgroundColor)
      return Math.max(fg / bg, bg / fg)
    }
    const actions = Array.from(group.querySelectorAll('.login-method__action'), node => {
      const rect = node.getBoundingClientRect()
      const face = node.querySelector('.login-method__face')
      const box = face.getBoundingClientRect()
      return { name: node.getAttribute('aria-label'), disabled: node.getAttribute('aria-disabled') === 'true',
        contrast: contrast(face), fill: css(face).backgroundColor, base: css(node).backgroundColor,
        shadow: css(face).boxShadow, ink: css(face).color, opacity: css(node).opacity,
        width: rect.width, height: rect.height, radius: parseFloat(css(face).borderRadius), faceHeight: box.height,
        center: Math.abs((rect.top + rect.bottom - box.top - box.bottom) / 2) }
    })
    const details = Array.from(group.querySelectorAll('.mobile-row__detail'), contrast)
    return { actions, details, overflow: Math.max(document.documentElement.scrollWidth - innerWidth, group.scrollWidth - group.clientWidth),
      dark: Boolean(group.closest('.mobile-appearance-dark')), reduced: matchMedia('(prefers-reduced-transparency: reduce)').matches }
  })
  assert(checks.actions.length >= 3)
  assert(checks.overflow <= 1)
  for (const ratio of checks.details) assert(ratio >= 4.5, 'Status contrast: ' + ratio)
  for (const item of checks.actions) {
    assert(item.width >= 44 && item.height >= 44 && item.center <= 1, JSON.stringify(item))
    assert(item.contrast >= 4.5, JSON.stringify(item))
    assert.equal(item.opacity, '1')
    assert.equal(item.base, 'rgba(0, 0, 0, 0)')
    if (item.disabled) {
      assert.equal(item.fill, 'rgba(0, 0, 0, 0)')
      assert.equal(item.shadow, 'none')
    } else {
      assert.notEqual(item.fill, 'rgba(0, 0, 0, 0)')
      assert(item.radius >= item.faceHeight / 2)
      assert.equal(item.shadow === 'none', checks.reduced, stage + ' ' + JSON.stringify(item))
    }
  }
  await screenshot(stage)
  return checks
}

async function checkAppearances(page, screenshot) {
  const devtools = await page.context().newCDPSession(page)
  const matrix = []
  try {
    for (const width of [320, 393, 440]) {
      await page.setViewportSize({ width, height: 760 })
      for (const scheme of ['light', 'dark']) for (const reduced of [false, true]) {
        const features = [
          { name: 'prefers-color-scheme', value: scheme },
          { name: 'prefers-reduced-transparency', value: reduced ? 'reduce' : 'no-preference' },
          { name: 'prefers-reduced-motion', value: 'reduce' },
        ]
        await devtools.send('Emulation.setEmulatedMedia', { features })
        await page.waitForFunction(dark => Boolean(document.querySelector('.login-method__action')?.closest('.mobile-appearance-dark')) === dark, scheme === 'dark')
        // CSS media changes and the app's scheme listener may settle on different frames.
        await page.waitForTimeout(300)
        const state = await inspectMethods(page, [width, scheme, reduced ? 'solid' : 'glass'].join('-'), screenshot)
        assert.equal(state.reduced, reduced)
        matrix.push(...state.actions)
      }
    }
  } finally { await devtools.detach() }
  console.log('12 appearance cases; minimum contrast', Math.min(...matrix.map(row => row.contrast)).toFixed(2))
}

async function run(browser, app, channel, width, colorScheme) {
  const origin = 'https://' + app + '-mobile.example.test'
  const api = 'https://' + app + '-qa.invalid'
  const root = path.resolve(app === 'workspace' ? workspace : platform)
  const page = await browser.newPage({ viewport: { width, height: 760 }, isMobile: true, hasTouch: true, colorScheme, reducedMotion: 'reduce' })
  page.setDefaultTimeout(methodsOnly ? 20000 : 10000)
  const linked = methodsOnly ? channels[2] : channels[(channels.indexOf(channel) + 1) % channels.length]
  const log = []
  let deny = true
  let next, challenge, confirmed = false
  const errors = []
  page.on('pageerror', err => errors.push(String(err)))
  await page.context().route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    const endpoint = url.pathname
    if (url.origin === origin) {
      const f = path.resolve(root, '.' + (endpoint === '/' ? '/index.html' : decodeURIComponent(endpoint)))
      if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.fulfill({ status: 404 })
      return route.fulfill({ path: f, contentType: types[path.extname(f)] || 'application/octet-stream' })
    }
    if (url.origin !== api) return route.abort()
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET,POST,OPTIONS,DELETE', 'access-control-allow-headers': 'apikey,authorization,content-type' }
    const reply = (json, status = 200) => route.fulfill({ headers, status, json })
    // A real HTTP redirect chain can escape Playwright route interception. The
    // mock issuer hands off via navigation so the callback is always isolated.
    const callback = target => {
      assert.equal(new URL(target).origin, origin)
      return route.fulfill({ contentType: 'text/html', body: '<script>location.replace(' + JSON.stringify(target) + ')</script>' })
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (endpoint === '/rest/v1/sys_param') return reply([{ param_value: { siteName: '亿企工场', captchaEnabled: false, authChannels: channels } }])
    if (endpoint === '/auth/v1/authorize' || endpoint === '/auth/v1/user/identities/authorize') {
      const linking = endpoint.includes('identities/')
      const params = url.searchParams
      assert.equal(params.get('provider'), linking ? linked.provider : channel.provider)
      assert.equal(params.get('redirect_to'), origin + '/?mobile_auth=oauth')
      if (!linking && req.resourceType() === 'fetch') {
        assert(!params.has('code_challenge'))
        if (deny) { log.push('blocked'); return reply({ error_code: 'validation_failed' }, 400) }
        log.push('preflight')
        return route.fulfill({ status: 302, headers: { ...headers, location: api + '/external-login' } })
      }
      assert.equal(params.get('code_challenge_method'), 's256')
      assert(!url.search.includes(token))
      challenge = params.get('code_challenge')
      assert.match(challenge, /^[A-Za-z0-9_-]{43}$/)
      if (linking) {
        assert.equal(req.headers().authorization, 'Bearer ' + token)
        assert.equal(params.get('skip_http_redirect'), 'true')
        log.push('link')
        next = params.get('redirect_to') + '&code=link-code'
        return reply({ url: api + '/functions/v1/oauth-provider-bridge/' + linked.key + '/authorize?state=test' })
      }
      log.push('authorize')
      return callback(params.get('redirect_to') + '&code=login-code')
    }
    if (endpoint === '/functions/v1/oauth-provider-bridge/' + linked.key + '/authorize') {
      assert.equal(req.headers().authorization, undefined)
      confirmed = true
      return callback(next)
    }
    if (endpoint === '/functions/v1/check_user_status' && !req.headers().authorization) {
      assert.equal(req.postDataJSON().email, actor.email)
      return reply({ allowed: true })
    }
    if (endpoint === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      log.push('password')
      return reply({ access_token: token, user: actor, expires_in: 900 })
    }
    if (endpoint === '/auth/v1/token') {
      assert.equal(url.searchParams.get('grant_type'), 'pkce')
      const body = req.postDataJSON()
      assert.equal(body.auth_code, confirmed ? 'link-code' : 'login-code')
      assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'), challenge)
      log.push('exchange')
      return reply({ access_token: token, refresh_token: 'fixture-refresh', user: actor, expires_in: 900 })
    }
    assert.equal(req.headers().authorization, 'Bearer ' + token)
    if (endpoint === '/functions/v1/check_user_status') { log.push('admission'); return reply({ allowed: true }) }
    if (endpoint === '/auth/v1/user') {
      const identities = [{ user_id: id, provider: 'email', identity_id: emailId }]
      if (confirmed) identities.push({ user_id: id, provider: linked.provider, identity_id: identity })
      return reply({ ...actor, email_confirmed_at: '2025-01-01T01:01:01Z', identities })
    }
    if (endpoint === '/auth/v1/user/identities/' + identity && req.method() === 'DELETE') {
      assert(confirmed)
      log.push('unlink')
      confirmed = false
      return reply({})
    }
    if (endpoint === '/rest/v1/sys_user') return reply([{ id, auth_user_id: id, user_name: '验收人员', nick_name: '验收人员' }])
    if (endpoint === '/rest/v1/rpc/get_accessible_applications') return reply([{ code: 'platform', name: '平台管理', visible: true, available: true, baseUrl: 'https://platform-mobile.example.test/', categoryName: '平台', icon: 'ri:building-4-line', sort: 1 }])
    if (endpoint === '/rest/v1/rpc/get_menus_for_current_applications') return reply({ platform: [{ path: '/system/user', type: 'menu' }] })
    if (endpoint === '/rest/v1/rpc/get_current_user_button_permissions') return reply([])
    throw Error('Unexpected request: ' + endpoint)
  })
  const screenshot = title => page.screenshot({ path: path.join(output, [app, channel.key, title].join('-') + '.png') })
  try {
    await page.goto(origin)
    const login = button(page, '使用' + channel.label + '登录')
    await login.click()
    await page.getByText(channel.label + '登录暂不可用，请换一种方式').waitFor()
    assert.deepEqual(log, ['blocked'])
    deny = false
    await login.click()
    await page.getByText('我的', { exact: true }).first().click()
    assert(!page.url().includes('code='))
    await page.getByText('登录方式', { exact: true }).first().click()
    await button(page, '绑定' + linked.label).waitFor()
    await screenshot('methods')
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (methodsOnly) {
      await checkAppearances(page, screenshot)
      const disabled = button(page, '绑定钉钉')
      await disabled.evaluate(node => node.click())
      await button(page, '绑定微信').focus()
      await page.keyboard.press('Tab')
      assert(await button(page, '绑定' + linked.label).evaluate(node => document.activeElement === node && getComputedStyle(node).outlineStyle !== 'none'))
      await page.keyboard.press('Enter')
    } else await button(page, '绑定' + linked.label).click()
    await page.getByText('已绑定', { exact: true }).waitFor()
    assert(!page.url().includes('code='))
    assert.equal(await button(page, '解绑' + linked.label).count(), 0)
    if (methodsOnly) await inspectMethods(page, 'protected', screenshot)
    else await screenshot('protected')
    await page.evaluate(() => sessionStorage.clear())
    await page.goto(origin)
    await page.locator('input[name=username]').fill(actor.email)
    await page.locator('input[name=password]').fill('OnlySynthetic5!x')
    await button(page, '登录').click()
    await page.getByText('我的', { exact: true }).first().click()
    await page.getByText('登录方式', { exact: true }).first().click()
    await button(page, '解绑' + linked.label).waitFor()
    if (methodsOnly) await inspectMethods(page, 'linked', screenshot)
    else await screenshot('linked')
    await button(page, '解绑' + linked.label).click()
    await button(page, '取消').click()
    assert(confirmed)
    await button(page, '解绑' + linked.label).click()
    await button(page, '确认解绑').waitFor()
    await page.getByRole('alertdialog').waitFor()
    await page.waitForTimeout(280)
    await screenshot('confirm')
    await button(page, '确认解绑').click()
    await button(page, '绑定' + linked.label).waitFor()
    assert(!confirmed)
    assert.deepEqual(log, ['blocked', 'preflight', 'authorize', 'exchange', 'admission', 'link', 'exchange', 'admission', 'password', 'admission', 'unlink'])
    assert.deepEqual(errors, [])
    console.log('PASS', app, channel.key, 'login; bind, cancel and unlink', linked.key, width, colorScheme)
  } catch (error) {
    await screenshot('failed').catch(() => {})
    console.error(log, errors, (await page.locator('body').innerText()).slice(0, 330))
    throw error
  } finally { await page.close() }
}
async function main() {
  fs.mkdirSync(output, { recursive: true })
  const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || 'msedge' })
  try {
    for (const app of ['workspace', 'platform']) for (const [index, channel] of channels.entries()) {
      if (methodsOnly && index > 0) continue
      await run(browser, app, channel, [320, 375, 440, 375][index], index % 2 ? 'dark' : 'light')
    }
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
