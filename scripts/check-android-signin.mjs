// Exercise a packaged Android workbench in Chrome. No credentials or requests leave the fixture.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'

const root = resolve(process.argv[2] || 'artifacts/workspace-android')
assert.equal(JSON.parse(readFileSync(resolve(root, 'workspace-package.json'))).target, 'android')
const origin = 'https://workspace.artsi.invalid'
const callback = 'com.artsi.mobileworkspace://auth/callback'
const channels = Object.entries({ wechat: '微信', wecom: '企业微信', feishu: '飞书' })
  .map(([key, label]) => ({ key, label, enabled: true, provider: 'custom:' + key }))
const user = { id: '11111111-2222-4333-8444-555555555555', email: 'qa@example.invalid' }
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  for (const { label, provider } of channels) {
    const page = await browser.newPage({ viewport: { width: 393, height: 760 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
    page.setDefaultTimeout(25000)
    const codes = []
    const launches = []
    let admitted = false
    await page.exposeFunction('testBrowser', ({ url }) => {
      const target = new URL(url)
      assert.equal(target.pathname, '/auth/v1/authorize')
      assert.equal(target.searchParams.get('provider'), provider)
      assert.equal(target.searchParams.get('redirect_to'), callback)
      assert.equal(target.searchParams.get('code_challenge_method'), 's256')
      assert.equal(target.searchParams.has('code_verifier'), false)
      launches.push(target.searchParams.get('code_challenge'))
      assert.equal(new Set(launches).size, launches.length)
      if (launches.length === 1) return { callback: '' }
      const code = 'fixture-code-for-' + launches.length
      codes.push(code)
      return { callback: callback + '?code=' + code }
    })
    await page.addInitScript(() => {
      // @capacitor/core determines getPlatform() again when its module loads.
      window.CapacitorCustomPlatform = { name: 'android' }
      window.Capacitor = {
        getPlatform: () => 'android',
        Plugins: { WorkspaceLinks: { authorize: args => window.testBrowser(args) } }
      }
    })
    await page.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin === origin) {
        const file = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)))
        assert.ok(file.startsWith(root + sep))
        return route.fulfill({ path: file })
      }
      const headers = {
        'access-control-allow-origin': origin,
        'access-control-allow-headers': 'apikey, authorization, content-type, prefer',
        'access-control-allow-methods': 'GET, POST, OPTIONS'
      }
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      const reply = json => route.fulfill({ headers, json })
      switch (url.pathname) {
        case '/rest/v1/sys_param': return reply([{ param_value: { authChannels: channels, captchaEnabled: false } }])
        case '/auth/v1/token': {
          assert.equal(url.searchParams.get('grant_type'), 'pkce')
          const { auth_code, code_verifier } = request.postDataJSON()
          assert.equal(auth_code, codes.shift())
          assert.equal(createHash('sha256').update(code_verifier).digest('base64url'), launches.at(-1))
          const identity = launches.length === 2 ? 'custom:other' : provider
          return reply({ access_token: 'fixture-only-session', expires_in: 3600, user: { ...user, identities: [{ provider: identity }] } })
        }
        case '/auth/v1/logout': return reply({})
        case '/auth/v1/user': return reply(user)
        case '/functions/v1/check_user_status': admitted = true; return reply({ allowed: true })
        default: return reply([])
      }
    })
    await page.goto(origin)
    const entry = page.getByRole('button', { name: '使用' + label + '登录' })
    await entry.tap()
    await page.getByText(label + '授权未完成', { exact: false }).waitFor()
    assert.equal(admitted, false)
    await entry.tap()
    await page.getByText('登录方式与返回的账号不匹配').waitFor()
    assert.equal(admitted, false)
    await entry.tap()
    await page.waitForURL(url => url.hash.includes('/pages/home/index'))
    assert.equal(admitted, true)
    assert.equal(launches.length, 3)
    assert.equal(codes.length, 0)
    console.log(label + ' passed cancellation, retry, provider mismatch, S256 and admission')
    await page.close()
  }
} finally {
  await browser.close()
}
