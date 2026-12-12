// Explicit developer check; never runs while rendering a login page or during install.
// Uses only the website's public channel configuration and stops before contacting a provider.
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { join } from 'node:path'

const apps = ['workspace', 'platform']
const root = join(import.meta.dirname, '..', 'modules')
const data = {}
if (process.argv.length > 2) throw Error('Read-only check: no arguments are supported')
const providerHosts = {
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
  const env = parseEnv(readFileSync(join(dir, '.env.local'), 'utf8'))
  const local = parseEnv(readFileSync(join(dir, hidden), 'utf8'))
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
  workspace: data.platform.local[scope + 'WORKSPACE_ORIGIN'],
  platform: data.workspace.local[scope + 'APP_PLATFORM_URL'],
}
for (const app of apps) {
  const entry = entries[app]
  if (!/^http:\/\/(?:localhost|127\.0\.0\.1):[1-9][0-9]{0,4}\/?$/.test(entry || '')) {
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
const channels = config.authChannels.filter(row => row.enabled === true && /^custom:(wechat|dingtalk|wecom|feishu)$/.test(row.provider))
if (!channels.length || channels.length !== new Set(channels.map(row => row.provider)).size) {
  throw Error('No unambiguous supported providers')
}
const unavailable = []
for (const { provider, scopes } of channels) {
  const url = new URL('/auth/v1/authorize', endpoint)
  url.searchParams.set('provider', provider)
  url.searchParams.set('redirect_to', entries.workspace + '?mobile_auth=oauth')
  if (typeof scopes === 'string' && scopes) url.searchParams.set('scopes', scopes)
  // Neither bearer token nor PKCE verifier nor third-party credentials are needed.
  const response = await ask(url)
  if (response.status === 400) {
    const error = await response.json().catch(() => ({}))
    if (error.error_code === 'validation_failed' && /unsupported provider|provider.*not found/i.test(error.msg || '')) {
      unavailable.push(provider)
      console.log(provider + ': provider missing from Auth')
      continue
    }
  }
  const target = response.headers.get('location')
  if (response.status !== 302 || !target) throw Error(provider + ': no Auth redirect; not writing an uncertain result')
  const bridge = new URL(target)
  if (bridge.origin !== endpoint || bridge.pathname !== '/functions/v1/oauth-provider-bridge/' + provider.slice(7) + '/authorize') {
    throw Error(provider + ': unexpected bridge; verify its configuration')
  }
  const bridged = await ask(bridge)
  const redirect = bridged.headers.get('location')
  if (bridged.status !== 302 || !redirect || new URL(redirect).protocol !== 'https:') {
    throw Error(provider + ': bridge not ready; no settings changed')
  }
  const destination = new URL(redirect)
  if (destination.origin !== 'https://' + providerHosts[provider] || destination.username || destination.password) {
    throw Error(provider + ': unexpected provider origin; verify the deployment before enabling login')
  }
  console.log(provider + ': Auth 302 → bridge 302 → ' + destination.hostname + ' (not followed)')
}
console.log('Not verified: Auth redirect allowlist, manual linking, upstream consent and account admission.')
console.log('Read only. Apply these development values only after confirming the exact callbacks on an isolated Auth project:')
for (const app of apps) {
  console.log(data[app].key + 'H5_OAUTH_REDIRECT_URL=' + entries[app])
  console.log(data[app].key + 'H5_OAUTH_UNAVAILABLE=' + unavailable.join(','))
}
