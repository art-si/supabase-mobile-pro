// Explicit developer check; never runs while rendering a login page or during install.
// Uses only the website's public channel configuration and stops before contacting a provider.
import { existsSync, readFileSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { parseEnv } from 'node:util'
import { join } from 'node:path'

const apps = ['workspace', 'platform']
const root = join(import.meta.dirname, '..', 'modules')
const data = {}
const checkReturns = process.argv[2] === '--callbacks'
if (process.argv.length > (checkReturns ? 3 : 2)) throw Error('Usage: node scripts/check-mobile-oauth-readiness.mjs [--callbacks]')
const providerHosts = {
  'custom:huawei': 'oauth-login.cloud.huawei.com',
  'custom:wechat': 'open.weixin.qq.com',
  'custom:dingtalk': 'login.dingtalk.com',
  'custom:wecom': 'login.work.weixin.qq.com',
  'custom:feishu': 'accounts.feishu.cn',
}
const hidden = '.env.development.local'
const scope = 'VITE_MOBILE_'
const source = name => join(root, 'supabase-mobile-' + name)

for (const app of apps) {
  const dir = source(app)
  const key = 'VITE_' + app.toUpperCase() + '_'
  const local = parseEnv(readFileSync(join(dir, hidden), 'utf8'))
  const env = { ...(existsSync(join(dir, '.env.local')) ? parseEnv(readFileSync(join(dir, '.env.local'), 'utf8')) : {}), ...local }
  const endpoint = (env[key + 'API_URL'] || '').replace(/\/$/, '')
  const apiKey = env[key + 'API_PUBLIC_KEY']
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(endpoint) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(apiKey || '')) {
    throw Error(app + ': expected a hosted Supabase project and publishable key, not a secret or legacy token')
  }
  data[app] = { key, local, endpoint, apiKey }
}

const { endpoint, apiKey } = data.workspace
if (endpoint !== data.platform.endpoint) throw Error('The two apps must use the same Auth project.')
const entries = {
  workspace: data.workspace.local.VITE_WORKSPACE_H5_OAUTH_REDIRECT_URL || data.platform.local[scope + 'WORKSPACE_ORIGIN'],
  platform: data.workspace.local[scope + 'APP_PLATFORM_URL'],
}
for (const app of apps) {
  const entry = entries[app]
  const preview = app === 'workspace' && /^http:\/\/workspace\.localhost:[1-9][0-9]{0,4}\/?$/.test(entry || '')
  if (!preview && !/^http:\/\/(?:localhost|127\.0\.0\.1):[1-9][0-9]{0,4}\/?$/.test(entry || '')) {
    throw Error(app + ': start the local workbench first. Only exact loopback H5 roots can be checked.')
  }
  entries[app] = new URL(entry).href
  console.log(app + ' requested return: ' + entries[app] + '?mobile_auth=oauth')
}
if (entries.workspace === entries.platform) throw Error('Workspace and Platform require distinct local origins.')

const ask = (url, headers = {}) => fetch(url, {
  headers, redirect: 'manual', credentials: 'omit', signal: AbortSignal.timeout(12000),
})
const policy = await ask(endpoint + '/rest/v1/sys_param?select=param_value&param_key=eq.website.config&enabled=eq.true&limit=1', { apikey: apiKey })
if (policy.status !== 200) throw Error('Website policy unavailable; no settings changed')
const record = (await policy.json())[0]?.param_value
const config = typeof record === 'string' ? JSON.parse(record) : record
if (!Array.isArray(config?.authChannels) || config.maintenanceEnabled === true) throw Error('Login policy unavailable; no settings changed')
const channels = config.authChannels.filter(row => row.enabled === true && Object.hasOwn(providerHosts, row.provider))
if (!channels.length || channels.length !== new Set(channels.map(row => row.provider)).size) {
  throw Error('No unambiguous supported providers')
}
const unavailable = []
const workspaceReturn = entries.workspace + '?mobile_auth=oauth'
const appReturn = 'com.artsi.mobileworkspace://auth/callback'
for (const channel of channels) {
  await inspect(channel, workspaceReturn)
  if (checkReturns && !unavailable.includes(channel.provider)) {
    await inspect(channel, entries.platform + '?mobile_auth=oauth')
    await inspect(channel, appReturn)
  }
}

async function inspect({ provider, scopes }, returnTo) {
  const url = new URL('/auth/v1/authorize', endpoint)
  url.searchParams.set('provider', provider)
  url.searchParams.set('redirect_to', returnTo)
  if (checkReturns) {
    url.searchParams.set('code_challenge_method', 's256')
    url.searchParams.set('code_challenge', createHash('sha256').update(randomBytes(32).toString('base64url')).digest('base64url'))
  }
  if (typeof scopes === 'string' && scopes) url.searchParams.set('scopes', scopes)
  // Neither bearer token nor PKCE verifier nor third-party credentials are needed.
  const response = await ask(url)
  if (response.status === 400) {
    const error = await response.json().catch(() => ({}))
    if (error.error_code === 'validation_failed' && /unsupported provider|provider.*not found/i.test(error.msg || '')) {
      unavailable.push(provider)
      console.log(provider + ': provider missing from Auth')
      return
    }
  }
  const target = response.headers.get('location')
  if (response.status !== 302 || !target) throw Error(provider + ': no Auth redirect; not writing an uncertain result')
  const bridge = new URL(target)
  const direct = provider === 'custom:huawei'
  if (direct ? bridge.origin !== 'https://oauth-login.cloud.huawei.com' || bridge.pathname !== '/oauth2/v3/authorize'
    : bridge.origin !== endpoint || bridge.pathname !== '/functions/v1/oauth-provider-bridge/' + provider.slice(7) + '/authorize') {
    throw Error(provider + ': unexpected bridge; verify its configuration')
  }
  const bridged = direct ? response : await ask(bridge)
  const redirect = bridged.headers.get('location')
  if (bridged.status !== 302 || !redirect || new URL(redirect).protocol !== 'https:') {
    throw Error(provider + ': bridge not ready; no settings changed')
  }
  const destination = new URL(redirect)
  if (destination.origin !== 'https://' + providerHosts[provider] || destination.username || destination.password) {
    throw Error(provider + ': unexpected provider origin; verify the deployment before enabling login')
  }
  console.log(provider + (direct ? ': Auth 302 → ' : ': Auth 302 → bridge 302 → ') + destination.hostname + ' (not followed)')
  if (provider === 'custom:wechat' && destination.pathname === '/connect/oauth2/authorize') {
    console.log('WeChat official account: open inside WeChat. This is not website QR login.')
  }
  if (!checkReturns) return

  // Exercise only cancellation for our own fresh request. Never follow the return or log state.
  const callback = new URL(provider === 'custom:dingtalk' ? '/functions/v1/oauth-provider-bridge/dingtalk/callback' : '/auth/v1/callback', endpoint)
  const state = destination.searchParams.get('state')
  if (!state || destination.searchParams.get('redirect_uri') !== callback.href) {
    throw Error(provider + ': unexpected provider callback')
  }
  callback.search = new URLSearchParams({ state, error: 'access_denied', error_description: 'Test user cancelled' })
  let denied = await ask(callback)
  if (provider === 'custom:dingtalk') {
    const forward = new URL(denied.headers.get('location') || '', endpoint)
    if (denied.status !== 302 || forward.origin !== endpoint || forward.pathname !== '/auth/v1/callback' ||
        forward.searchParams.get('state') !== state || forward.searchParams.get('error') !== 'access_denied' ||
        forward.searchParams.has('code')) throw Error('Unexpected DingTalk cancellation')
    denied = await ask(forward)
  }
  const location = denied.headers.get('location')
  if (denied.status !== 302 || !location) throw Error(provider + ': missing cancellation redirect')
  const actual = new URL(location)
  if (actual.searchParams.get('error') !== 'access_denied') throw Error(provider + ': unexpected callback result')
  actual.searchParams.delete('error')
  actual.searchParams.delete('error_description')
  actual.hash = ''
  if (actual.href !== returnTo) throw Error(provider + ': Auth did not return to ' + returnTo)
  console.log(provider + ': cancellation returned to ' + returnTo)
}
if (checkReturns && unavailable.length) throw Error('Some enabled providers are missing from Auth')
if (!checkReturns) console.log('Use --callbacks to check workspace H5 and native cancellation redirects.')
console.log('Not verified: device handoff, manual linking, upstream consent and account admission.')
console.log('Read only. Apply these development values only after confirming the exact callbacks on an isolated Auth project:')
for (const app of apps) {
  console.log(data[app].key + 'H5_OAUTH_REDIRECT_URL=' + entries[app])
  console.log(data[app].key + 'H5_OAUTH_UNAVAILABLE=' + unavailable.join(','))
}
