import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'

const loopback = host => ['127.0.0.1', 'localhost', '[::1]'].includes(host)

class LiveAuditError extends Error {}

function address(value, label) {
  let url
  try { url = new URL(value) } catch { throw new LiveAuditError('请配置 ' + label) }
  if (url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback(url.hostname)))) {
    throw new LiveAuditError(label + ' 需要 HTTPS 或本机 HTTP 地址。')
  }
  if (url.search || /[?&](?:code|token|access_token|refresh_token)=/i.test(url.hash)) {
    throw new LiveAuditError(label + ' 请使用不含登录凭据的页面地址。')
  }
  return url
}

function authorizedPage(page, target) {
  const url = new URL(page.url())
  return url.origin === target.origin && url.pathname === target.pathname && (!target.hash || url.hash === target.hash)
}

function businessRead(url, request, readPath, readAction) {
  if (url.pathname !== readPath) return false
  if (request.method() === 'GET') return !readAction && /^\/rest\/v1\/[a-z][a-z0-9_]*$/.test(readPath)
  if (request.method() !== 'POST') return false
  if (!readAction) return /^\/rest\/v1\/rpc\/(?:\w+_)?(?:get|list|search)_\w+$/.test(readPath)
  if (!/^\/functions\/v1\/[\w-]+$/.test(readPath) && !/^\/rest\/v1\/rpc\/\w+_read$/.test(readPath)) return false
  try { return request.postDataJSON()?.action === readAction } catch { return false }
}

async function observe(page, appOrigin, apiOrigin, readPath, readAction, timeout, open) {
  let bearer
  let closed = false
  let complete
  let denied
  const evidence = new Promise((resolve, reject) => { complete = resolve; denied = reject })
  async function observeResponse(response) {
    const url = new URL(response.url())
    if (url.origin !== apiOrigin || response.fromServiceWorker()) return
    const request = response.request()
    if (new URL(request.frame().url()).origin !== appOrigin) return
    const userCheck = request.method() === 'GET' && url.pathname === '/auth/v1/user'
    const tokenExchange = request.method() === 'POST' && url.pathname === '/auth/v1/token'
    if (userCheck || tokenExchange) {
      bearer = undefined
      if (!response.ok()) return
      const body = await response.json()
      const user = userCheck ? body : body?.user
      if (typeof user?.id !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(user.id) || user.is_anonymous === true ||
          !(user.is_anonymous === false || user.email_confirmed_at || user.phone_confirmed_at)) return
      const credentials = userCheck ? await request.headerValue('authorization') :
        typeof body.access_token === 'string' && body.access_token ? 'Bearer ' + body.access_token : undefined
      if (!closed && credentials && /^Bearer \S+$/i.test(credentials)) bearer = credentials
      return
    }
    if (!bearer || !businessRead(url, request, readPath, readAction) ||
        await request.headerValue('authorization') !== bearer) return
    if ([401, 403].includes(response.status())) {
      denied(new LiveAuditError('已验证真实账号身份，该业务接口拒绝了此次读取。'))
      return
    }
    if (!response.ok()) {
      denied(new LiveAuditError('已验证真实账号身份，业务接口返回读取失败。'))
      return
    }
    const payload = await response.json()
    if (payload === null || typeof payload !== 'object' || (!Array.isArray(payload) && Object.keys(payload).length === 0)) return
    if (payload.error || payload.success === false || payload.authorized === false || payload.ok === false) {
      denied(new LiveAuditError('已验证真实账号身份，业务接口返回读取失败。'))
    } else {
      complete()
    }
  }
  // Keep response order while Supabase's identity body is being decoded.
  let pending = Promise.resolve()
  const listener = response => {
    pending = pending.then(() => observeResponse(response)).catch(() => {})
  }
  page.on('response', listener)
  let timer
  try {
    const expired = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new LiveAuditError('未观察到真实身份验证与业务读取成功。请在该页面登录、打开账户并查看业务列表。')), timeout)
    })
    await Promise.race([Promise.all([open(), evidence]), expired])
  } finally {
    clearTimeout(timer)
    page.off('response', listener)
    closed = true
    bearer = undefined
  }
}

export async function checkLiveAccount({ inspect, readPath: appReadPath, readAction: appReadAction } = {}) {
  const target = address(process.env.MOBILE_AUDIT_URL, 'MOBILE_AUDIT_URL')
  const api = address(process.env.MOBILE_AUDIT_API_ORIGIN, 'MOBILE_AUDIT_API_ORIGIN')
  const readPath = process.env.MOBILE_AUDIT_READ_PATH || appReadPath
  const readAction = process.env.MOBILE_AUDIT_READ_ACTION || (readPath === appReadPath ? appReadAction : undefined)
  if (!readPath || !/^\/(?:rest|functions)\/v1\/[\w/-]+$/.test(readPath) ||
      /(?:^|[\/_-])(?:auth|permission|permissions|grant|grants|access|accessible|status|session|config|param)(?:[\/_-]|$)/.test(readPath)) {
    throw new LiveAuditError('MOBILE_AUDIT_READ_PATH 需要具体业务数据的读取路径。')
  }
  const dispatch = /^\/functions\/v1\//.test(readPath) || /\/rpc\/\w+_read$/.test(readPath)
  if (dispatch && !['get', 'list', 'search', 'profile', 'detail', 'dashboard', 'me'].includes(readAction)) {
    throw new LiveAuditError('MOBILE_AUDIT_READ_ACTION 需要与指定业务接口的只读操作对应。')
  }
  if (!dispatch && (readAction || (/\/rpc\//.test(readPath) && !/(?:^|[\/_])(?:get|list|search)_\w+$/.test(readPath)))) {
    throw new LiveAuditError('MOBILE_AUDIT_READ_PATH 需要只读数据表或查询 RPC。')
  }
  const timeout = Number(process.env.MOBILE_AUDIT_TIMEOUT_MS ?? 180000)
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 3600000) {
    throw new LiveAuditError('MOBILE_AUDIT_TIMEOUT_MS 须为 1 至 3600000 毫秒。')
  }
  const endpoint = process.env.MOBILE_AUDIT_CDP && address(process.env.MOBILE_AUDIT_CDP, 'MOBILE_AUDIT_CDP')
  if (endpoint && !loopback(endpoint.hostname)) throw new LiveAuditError('MOBILE_AUDIT_CDP 须指向本机已授权的浏览器。')

  let browser
  try {
    browser = endpoint
      ? await chromium.connectOverCDP(endpoint.href, { noDefaults: true })
      : await chromium.launch({ headless: false, channel: process.env.BROWSER_CHANNEL || 'chrome' })
    let page
    if (endpoint) {
      const matches = browser.contexts().flatMap(context => context.pages()).filter(p => authorizedPage(p, target))
      if (matches.length !== 1) throw new LiveAuditError('请在指定浏览器中保留一个与 MOBILE_AUDIT_URL 匹配的页面。')
      page = matches[0]
    } else {
      const context = await browser.newContext({ acceptDownloads: false, serviceWorkers: 'block' })
      page = await context.newPage()
    }
    console.log('请在授权页面使用真实账号登录或刷新账户，再打开业务列表。')
    await observe(page, target.origin, api.origin, readPath, readAction, timeout, async () => {
      if (!endpoint) await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout })
    })
    if (new URL(page.url()).origin !== target.origin) throw new LiveAuditError('当前页面已离开授权应用。')
    if (inspect) {
      try {
        await inspect(Object.freeze({
          visible: selector => page.locator(selector).first().isVisible(),
          count: selector => page.locator(selector).count(),
          waitVisible: selector => page.locator(selector).first().waitFor({ state: 'visible', timeout }),
          bounds: selector => page.locator(selector).first().boundingBox({ timeout })
        }))
      } catch {
        throw new LiveAuditError('已验证真实账号身份和业务读取，目标界面检查未通过。')
      }
    }
    console.log('已验证真实账号身份及业务接口读取。')
  } catch (error) {
    if (error instanceof LiveAuditError) throw error
    throw new LiveAuditError('验收未完成，请检查浏览器连接、页面和后端配置。')
  } finally {
    // For a CDP connection Playwright closes its transport only.
    if (browser) await browser.close().catch(() => { throw new LiveAuditError('验收结束时未能关闭浏览器连接。') })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  checkLiveAccount().catch(error => {
    console.error(error instanceof LiveAuditError ? error.message : '验收未完成，请检查浏览器连接、页面和后端配置。')
    process.exitCode = 1
  })
}
