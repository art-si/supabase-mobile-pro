import { UserFacingError } from '../../utils/errors/user-facing-error.ts'
import { createPkcePair } from '../../utils/account/recovery/browser-pkce.ts'
import { readText, readRecord as record } from '../../utils/data/api-values.ts'
const builtinProviders = new Set([
  'apple', 'azure', 'bitbucket', 'discord', 'facebook', 'figma', 'github', 'gitlab', 'google',
  'kakao', 'keycloak', 'linkedin', 'linkedin_oidc', 'notion', 'slack', 'slack_oidc', 'spotify',
  'twitch', 'twitter', 'workos', 'x', 'zoom',
])
const safeChannelKey = /^[a-z][a-z0-9_-]{1,39}$/
const safeCustomProvider = /^custom:[a-z0-9][a-z0-9:-]{0,42}[a-z0-9]$/
const safeIcon = /^[a-z0-9-]+:[a-z0-9-]+$/
const safeProviderParam = /^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/
const protectedProviderParams = new Set([
  'apikey', 'provider', 'redirect_to', 'redirect_uri', 'redirect', 'scopes', 'scope',
  'code_challenge', 'code_challenge_method', 'code_verifier', 'code', 'state', 'flow_type',
  'response_type', 'response_mode', 'client_id', 'client_secret', 'nonce', 'grant_type',
  'access_token', 'id_token', 'refresh_token', 'token', 'auth_action', 'mobile_auth',
  'skip_http_redirect', 'invite_token', '__code_verifier_id', 'pkce_flow_id',
])

export type MobileOAuthChannel = {
  key: string
  label: string
  provider: string
  icon: string
  description: string | null
  scopes: string | null
  queryParamName: string | null
  queryParamValue: string | null
  enabled: true
  allowLinking: boolean
}

type ProviderRef = Pick<MobileOAuthChannel, 'key' | 'provider'>
type PendingAttempt = ProviderRef & { verifier: string; callback: string; endpoint: string; createdAt: number; linkUserId?: string }
type OAuthBrowser = { browser: Window; callback: URL; endpoint: string; key: string }
const lifetime = 10 * 60 * 1000
const authParams = [
  'mobile_auth', 'code', 'error', 'error_code', 'error_description', 'error_uri',
  'access_token', 'refresh_token', 'provider_token', 'provider_refresh_token',
  'token_type', 'expires_at', 'expires_in',
]

function validProvider(provider: string) {
  return builtinProviders.has(provider) || safeCustomProvider.test(provider)
}

function validProviderParam(name: string) {
  return safeProviderParam.test(name) && !protectedProviderParams.has(name.toLowerCase())
}

/** Project only enabled channels from Web's website.config.authChannels contract. */
export function parseMobileOAuthChannels(value: unknown): MobileOAuthChannel[] {
  if (!Array.isArray(value)) return []
  const parsed: MobileOAuthChannel[] = []
  const seen = new Set<string>()
  for (const item of value) {
    const source = record(item)
    if (!source) continue
    const key = readText(source.key, 40).toLowerCase()
    const label = readText(source.label, 40)
    const provider = readText(source.provider, 50).toLowerCase()
    if (!safeChannelKey.test(key) || !label || !validProvider(provider) || seen.has(key)) continue
    seen.add(key)
    if (source.enabled === true) {
      const icon = readText(source.icon, 80).toLowerCase()
      const param = readText(source.queryParamName, 64)
      const paramValue = readText(source.queryParamValue, 160)
      const useParam = validProviderParam(param) && Boolean(paramValue)
      parsed.push({
        key, label, provider,
        icon: safeIcon.test(icon) ? icon : 'ri:login-circle-line',
        description: readText(source.description, 100) || null,
        scopes: readText(source.scopes, 200) || null,
        queryParamName: useParam ? param : null,
        queryParamValue: useParam ? paramValue : null,
        enabled: true,
        allowLinking: source.allowLinking !== false,
      })
    }
    if (seen.size === 20) break
  }
  return parsed
}

function h5Window(): Window | null {
  // #ifdef H5
  if (typeof window !== 'undefined') return window
  // #endif
  return null
}


export type OAuthIdentity = { id: string; provider: string }
export type OAuthLoginRow = {
  channel: MobileOAuthChannel
  identity?: OAuthIdentity
  disabled: boolean
}
export type OAuthLoginMethods = {
  read(): Promise<OAuthLoginRow[]>
  link(row: OAuthLoginRow, active: () => boolean): Promise<void | 'linked'>
  unlink(row: OAuthLoginRow, active: () => boolean): Promise<void>
}
type AccountSession = {
  token: string
  passwordLogin?: string
  current(): boolean
  expired(): void
}
type LoginConfig = {
  app: string
  endpoint: string
  publicKey: string
  redirect: string
  unavailable?: string
  dev: boolean
  returnRefreshToken?: boolean
  // Business clients validate the returned provider and run their own admission checks.
  returnLoginGrant?: boolean
  linkBrowser?: {
    callback: string
    available(channel: MobileOAuthChannel): boolean
    open(url: string): Promise<string>
  }
}
type OAuthSession = { accessToken: string; refreshToken?: string; linkedLabel?: string; grant?: Record<string, unknown> }
type Account = { userId: string; identities: OAuthIdentity[]; hasPasswordFallback: boolean }

const validID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const changed = '账号或登录方式已变更，请刷新后重试'
const unreachable = '连接授权服务失败，请稍后重试'

async function accountRequest(target: OAuthBrowser, session: AccountSession, url: string, method = 'GET') {
  if (!session.current()) throw new UserFacingError(changed)
  const controller = new AbortController()
  const timer = target.browser.setTimeout(() => controller.abort(), 12000)
  try {
    const response = await target.browser.fetch(url, {
      method, headers: { apikey: target.key, Authorization: 'Bearer ' + session.token },
      credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal,
    }).catch(() => { throw new UserFacingError(unreachable) })
    if (!session.current()) throw new UserFacingError(changed)
    if (response.status === 401) {
      session.expired()
      throw new UserFacingError('登录已过期，请重新登录')
    }
    if (!response.ok) {
      if (response.status === 429) throw new UserFacingError('操作太频繁，请稍后再试')
      if (method === 'DELETE') throw new UserFacingError('解绑未完成，请刷新后重试')
      throw new UserFacingError('登录方式暂不可用，请稍后再试')
    }
    if (method === 'DELETE') return
    const result = await response.json().catch(() => null)
    if (!session.current()) throw new UserFacingError(changed)
    return record(result)
  } finally {
    target.browser.clearTimeout(timer)
  }
}

async function readAccount(target: OAuthBrowser, session: AccountSession): Promise<Account> {
  const result = await accountRequest(target, session, target.endpoint + '/auth/v1/user')
  const user = record(result?.user) ?? result
  if (typeof user?.id !== 'string' || !validID.test(user.id) || !Array.isArray(user.identities)) {
    throw new UserFacingError('无法核对当前账号的登录方式')
  }
  const identities: OAuthIdentity[] = []
  const seen = new Set<string>()
  for (const item of user.identities) {
    const identity = record(item)
    const id = identity?.identity_id
    const provider = identity?.provider
    if (typeof id !== 'string' || !validID.test(id) || typeof provider !== 'string' || !provider ||
        (identity?.user_id != null && identity.user_id !== user.id) || seen.has(id)) {
      throw new UserFacingError('无法核对当前账号的登录方式')
    }
    seen.add(id)
    identities.push({ id, provider })
  }
  // A second identity alone is not proof that its credential can still be used. A linked
  // OAuth account may have a synthetic email; require a verified password sign-in this session.
  const name = session.passwordLogin
  const kind = name?.includes('@') ? 'email' : 'phone'
  const confirmed = user[kind + "_confirmed_at"]
  const contact = user[kind]
  const hasPasswordFallback = Boolean(name && typeof confirmed === 'string' && Number.isFinite(Date.parse(confirmed)) &&
    typeof contact === 'string' && contact.trim().toLowerCase() === name && identities.some(item => item.provider === kind))
  return { userId: user.id, identities, hasPasswordFallback }
}

/** Server errors must not replace the login page with a raw Supabase JSON error. */
async function verifyAuthorization(target: OAuthBrowser, authorize: URL, channel: MobileOAuthChannel) {
  const controller = new AbortController()
  const timer = target.browser.setTimeout(() => controller.abort(), 12000)
  try {
    const probe = new URL(authorize.href)
    probe.searchParams.delete('code_challenge')
    probe.searchParams.delete('code_challenge_method')
    const response = await target.browser.fetch(probe.href, {
      method: 'GET', redirect: 'manual', credentials: 'omit', referrerPolicy: 'no-referrer',
      cache: 'no-store', signal: controller.signal,
    }).catch(() => { throw new UserFacingError(unreachable) })
    if (response.type !== 'opaqueredirect' && !response.ok) {
      throw new UserFacingError(channel.label + '登录暂不可用，请换一种方式')
    }
  } finally {
    target.browser.clearTimeout(timer)
  }
}

/** Both the browser redirect and the Android browser handoff use S256. */
export async function createBrowserPKCE(browser: Window): Promise<[string, string]> {
  return createPkcePair(browser.crypto)
}

export function hasMobileOAuthCallback(): boolean {
  const browser = h5Window()
  return Boolean(browser && new URLSearchParams(browser.location.search).getAll('mobile_auth').includes('oauth'))
}

function callbackHashParams(hash: string) {
  return new URLSearchParams(hash.slice(1).replace(/^\//, ''))
}

/** Run before Uni's hash router, which would otherwise treat a provider error as a page path. */
export function prepareMobileOAuthCallback(): void {
  const browser = h5Window()
  if (!browser || !hasMobileOAuthCallback()) return
  const current = new URL(browser.location.href)
  const hash = callbackHashParams(current.hash)
  if (!authParams.some(name => hash.has(name))) return
  current.hash = ''
  if (!current.searchParams.has('error')) current.searchParams.set('error', 'oauth_callback_in_fragment')
  browser.history.replaceState(browser.history.state, '', current.href)
}

export function createMobileOAuth(config: LoginConfig) {
  const unavailable = new Set((config.unavailable || '').split(',').map(value => value.trim()).filter(Boolean))
  const storageKey = config.app + '-mobile:oauth-pkce:v1'
  const available = (channel: ProviderRef) => !unavailable.has(channel.provider)

  function getBrowser(handoff?: LoginConfig['linkBrowser']): OAuthBrowser | null {
    const browser = h5Window()
    if (!browser?.crypto?.subtle || !browser.isSecureContext) return null
    const endpoint = String(config.endpoint || '').trim().replace(/\/$/, '')
    const key = String(config.publicKey || '').trim()
    if (!/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(endpoint) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return null

    if (handoff) {
      if (!/^[a-z][a-z0-9.+-]{1,80}:\/\/auth\/callback$/.test(handoff.callback)) return null
      return { browser, callback: new URL(handoff.callback), endpoint, key }
    }
    const configured = String(config.redirect || '').trim()
    // Do not let URL normalization turn credentials, dot segments or query/hash into another app's callback.
    if (!configured || /[?#\\]/.test(configured)) return null
    try {
      const callback = new URL(configured)
      const workspacePreview = config.app === 'workspace' && callback.hostname === 'workspace.localhost' &&
        callback.port !== '' && callback.pathname === '/'
      const allowLocalDev = config.dev && callback.protocol === 'http:' &&
        (['localhost', '127.0.0.1'].includes(callback.hostname) || workspacePreview)
      const canonical = callback.href === configured || callback.pathname === '/' && callback.href === configured + '/'
      if ((callback.protocol !== 'https:' && !allowLocalDev) ||
        callback.username || callback.password || !canonical ||
        callback.origin !== browser.location.origin || callback.pathname !== browser.location.pathname) return null
      callback.searchParams.set('mobile_auth', 'oauth')
      return { browser, callback, endpoint, key }
    } catch {
      return null
    }
  }

  function supportsMobileOAuth(): boolean {
    return getBrowser() !== null
  }

  async function begin(channel: MobileOAuthChannel, active: () => boolean, link?: {
    session: AccountSession; userId: string; policy: () => Promise<MobileOAuthChannel[]>
  }): Promise<void> {
    const handoff = link && config.linkBrowser
    const target = getBrowser(handoff)
    if (!target) throw new UserFacingError('当前环境未配置第三方登录回调')
    if (!available(channel) || channel.enabled !== true || !safeChannelKey.test(channel.key) || !validProvider(channel.provider)) {
      throw new UserFacingError('当前第三方登录渠道未启用')
    }
    const { browser, callback, endpoint } = target
    const [verifier, challenge] = await createBrowserPKCE(browser)
    const authorize = new URL(link ? '/auth/v1/user/identities/authorize' : '/auth/v1/authorize', endpoint)
    authorize.searchParams.set('provider', channel.provider)
    authorize.searchParams.set('redirect_to', callback.href)
    authorize.searchParams.set('code_challenge', challenge)
    authorize.searchParams.set('code_challenge_method', 's256')
    if (channel.scopes) authorize.searchParams.set('scopes', channel.scopes)
    if (channel.queryParamName && channel.queryParamValue && validProviderParam(channel.queryParamName)) {
      authorize.searchParams.set(channel.queryParamName, channel.queryParamValue)
    }

    let destination = authorize.href
    if (link) {
      authorize.searchParams.set('skip_http_redirect', 'true')
      const data = await accountRequest(target, link.session, authorize.href)
      if (typeof data?.url !== 'string') throw new UserFacingError('暂时无法打开绑定授权')
      const url = new URL(data.url)
      const provider = channel.provider.replace(/^custom:/, '')
      const bridge = endpoint + '/functions/v1/oauth-provider-bridge/' + provider + '/authorize'
      const huawei = channel.key === 'huawei' && channel.provider === 'custom:huawei' &&
        url.origin + url.pathname === 'https://oauth-login.cloud.huawei.com/oauth2/v3/authorize' &&
        url.searchParams.getAll('redirect_uri').length === 1 &&
        url.searchParams.get('redirect_uri') === endpoint + '/auth/v1/callback'
      if (!channel.provider.startsWith('custom:') || (!huawei && url.origin + url.pathname !== bridge) ||
        url.username || url.password || url.hash || !url.searchParams.get('state') || url.searchParams.getAll('state').length !== 1) {
        throw new UserFacingError('绑定授权地址无效')
      }
      destination = url.href
    } else {
      await verifyAuthorization(target, authorize, channel)
    }
    if (!active()) throw new UserFacingError('授权已取消')

    if (link && handoff) {
      const started = Date.now()
      const result = await handoff.open(destination)
      const age = Date.now() - started
      const code = result.startsWith(callback.href + '?code=') ? result.slice(callback.href.length + 6) : ''
      if (!active() || age < 0 || age > 300000 || !/^[a-zA-Z0-9_-]{16,256}$/.test(code)) {
        throw new UserFacingError(channel.label + '授权未完成，请重试')
      }
      const enabled = (await link.policy()).some(item => item.enabled && item.allowLinking &&
        item.key === channel.key && item.provider === channel.provider && handoff.available(item))
      if (!enabled || !active()) throw new UserFacingError(changed)
      await exchange(target, code, verifier, channel, link.userId, link.session)
      const verified = await readAccount(target, link.session)
      if (verified.userId !== link.userId || !verified.identities.some(item => item.provider === channel.provider)) {
        throw new UserFacingError('未能确认绑定结果，请刷新后再试')
      }
      return
    }

    const pending: PendingAttempt = {
      key: channel.key, provider: channel.provider,
      verifier, callback: callback.href, endpoint, createdAt: Date.now(), linkUserId: link?.userId,
    }
    try {
      browser.sessionStorage.setItem(storageKey, JSON.stringify(pending))
      browser.location.assign(destination)
    } catch {
      try { browser.sessionStorage.removeItem(storageKey) } catch { /* Storage can be disabled. */ }
      throw new UserFacingError('无法在当前浏览器启动第三方登录，请检查浏览器隐私设置后重试')
    }
  }

  function clearCallbackUrl(browser: Window, current: URL) {
    for (const name of authParams) current.searchParams.delete(name)
    const hash = callbackHashParams(current.hash)
    if (authParams.some(name => hash.has(name))) current.hash = ''
    browser.history.replaceState(browser.history.state, '', current.href)
  }

  /** Returns an untrusted access token; the caller must run the Web admission check before using it. */
  async function consumeMobileOAuthCallback(
    resolveProvider: (channel: ProviderRef) => Promise<MobileOAuthChannel>,
  ): Promise<OAuthSession | null> {
    const browser = h5Window()
    if (!browser || !hasMobileOAuthCallback()) return null
    const current = new URL(browser.location.href)
    const callbackQuery = new URLSearchParams(current.search)
    const callbackHash = callbackHashParams(current.hash)
    const target = getBrowser()

    // Consume once even on failure, and remove OAuth credentials/errors from the address bar before any network calls.
    clearCallbackUrl(browser, current)
    let pending: Record<string, unknown> | undefined
    try {
      const snapshot = browser.sessionStorage.getItem(storageKey)
      browser.sessionStorage.removeItem(storageKey)
      if (snapshot) pending = record(JSON.parse(snapshot))
    } catch { /* No usable verifier if storage is blocked or corrupt. */ }

    if (!target || callbackQuery.getAll('mobile_auth').length !== 1) {
      throw new UserFacingError('第三方登录回调与当前应用地址不匹配，请重新登录')
    }
    const age = typeof pending?.createdAt === 'number' ? Date.now() - pending.createdAt : NaN
    const verifier = pending?.verifier
    const key = pending?.key
    const provider = pending?.provider
    if (!pending || pending.callback !== target.callback.href || pending.endpoint !== target.endpoint ||
      (pending.linkUserId !== undefined && (typeof pending.linkUserId !== 'string' || !validID.test(pending.linkUserId))) ||
      typeof key !== 'string' || !safeChannelKey.test(key) || typeof provider !== 'string' || !validProvider(provider) ||
      typeof verifier !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(verifier) || !Number.isFinite(age) || age < 0 || age > lifetime) {
      throw new UserFacingError('第三方登录已失效，请在原浏览器页面重新发起')
    }
    if ([callbackQuery, callbackHash].some(params => ['error', 'error_code', 'error_description'].some(name => params.has(name)))) {
      throw new UserFacingError('第三方授权未完成，请重新登录')
    }
    const code = callbackQuery.get('code')
    if (!code || callbackQuery.getAll('code').length !== 1 || !/^[!-~]{1,2048}$/.test(code) ||
      [callbackQuery, callbackHash].some(params => ['access_token', 'refresh_token', 'provider_token', 'provider_refresh_token'].some(name => params.has(name)))) {
      throw new UserFacingError('未收到有效的第三方授权码，请重新登录')
    }

    // The site can withdraw or remap a channel while the provider is open.
    // Only use the initiating tab's channel identity, never URL parameters.
    const currentChannel = await resolveProvider({ key, provider })
    if (!available(currentChannel) || (pending.linkUserId && !currentChannel.allowLinking) || !currentChannel.enabled || currentChannel.key !== key || currentChannel.provider !== provider) {
      throw new UserFacingError('此方式当前未开放，请使用平台账号登录')
    }

    return exchange(target, code, verifier, currentChannel, pending.linkUserId)
  }

  async function exchange(target: OAuthBrowser, code: string, verifier: string, currentChannel: MobileOAuthChannel,
    linkUserId?: string, original?: AccountSession): Promise<OAuthSession> {
    const { browser } = target
    const controller = new AbortController()
    const timer = browser.setTimeout(() => controller.abort(), 12000)
    let temporary = ''
    try {
      const response = await browser.fetch(target.endpoint + '/auth/v1/token?grant_type=pkce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: target.key },
        body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      })
      if (!response.ok) throw new Error('OAuth token exchange failed')
      const session = record(await response.json())
      const token = session?.access_token
      if (typeof token !== 'string' || !token || /\s/.test(token)) throw new Error('Invalid OAuth session')
      const refresh = session?.refresh_token
      const result: OAuthSession = { accessToken: token }
      if (config.returnRefreshToken && typeof refresh === 'string' && /^[!-~]{1,8192}$/.test(refresh)) result.refreshToken = refresh
      if (!linkUserId && config.returnLoginGrant) result.grant = session
      if (linkUserId) {
        if (original && original.token !== token) temporary = token
        const verified = await readAccount(target, { token, current: original?.current ?? (() => true), expired: () => {} })
        if (verified.userId !== linkUserId || !verified.identities.some(item => item.provider === currentChannel.provider)) {
          throw new UserFacingError('未能验证当前账号的绑定结果')
        }
        result.linkedLabel = currentChannel.label
      }
      return result
    } catch {
      throw new UserFacingError(original ? '无法确认绑定结果，请刷新后重试' : '无法验证第三方授权，请重新登录')
    } finally {
      browser.clearTimeout(timer)
      // A native handoff must never replace the active account or its password sign-in proof.
      if (temporary) {
        const session = { token: temporary, current: () => true, expired: () => {} }
        await accountRequest(target, session, target.endpoint + '/auth/v1/logout?scope=local', 'POST').catch(() => undefined)
      }
    }
  }

  function loginMethods(current: () => AccountSession, policy: () => Promise<MobileOAuthChannel[]>): OAuthLoginMethods {
    let owner = ''
    async function snapshot(active = () => true) {
      const target = getBrowser(config.linkBrowser)
      if (!target) throw new UserFacingError('请在支持授权的浏览器中操作')
      const auth = current()
      const session = { ...auth, current: () => active() && auth.current() }
      const channels = await policy()
      const account = await readAccount(target, session)
      if (!session.current() || (owner && owner !== account.userId)) throw new UserFacingError(changed)
      owner = account.userId
      const rows = channels.flatMap<OAuthLoginRow>(channel => {
        const linked = account.identities.filter(identity => identity.provider === channel.provider)
        if (linked.length) return linked.map(identity => ({
          channel, identity, disabled: !account.hasPasswordFallback || linked.length !== 1,
        }))
        const disabled = !available(channel) || config.linkBrowser?.available(channel) === false
        return channel.allowLinking && channel.provider.startsWith('custom:') ? [{ channel, identity: undefined, disabled }] : []
      })
      return { account, rows, target, session }
    }
    async function action(row: OAuthLoginRow, active: () => boolean) {
      if (!owner) throw new UserFacingError(changed)
      const state = await snapshot(active)
      const checked = state.rows.find(item => item.channel.key === row.channel.key &&
        item.channel.provider === row.channel.provider && item.identity?.id === row.identity?.id)
      if (!checked || checked.disabled || !state.session.current()) throw new UserFacingError(changed)
      return { ...state, checked }
    }
    return {
      async read() { return (await snapshot()).rows },
      async link(row, active) {
        const { session, checked, account } = await action(row, active)
        if (checked.identity || !checked.channel.allowLinking) throw new UserFacingError(changed)
        await begin(checked.channel, session.current, { session, userId: account.userId, policy })
        if (config.linkBrowser) return 'linked'
      },
      async unlink(row, active) {
        const { session, checked, target, account } = await action(row, active)
        const identity = checked.identity
        if (!identity) throw new UserFacingError(changed)
        await accountRequest(target, session, target.endpoint + '/auth/v1/user/identities/' + identity.id, 'DELETE')
        const verified = await readAccount(target, session)
        if (verified.userId !== account.userId || !verified.identities.length ||
          verified.identities.some(item => item.id === identity.id || item.provider === identity.provider)) {
          throw new UserFacingError('未能确认解绑结果，请刷新后再试')
        }
      },
    }
  }
  return {
    supportsLoginMethods: () => getBrowser(config.linkBrowser) !== null,
    supportsMobileOAuth, startMobileOAuth: (channel: MobileOAuthChannel, active = () => true) => begin(channel, active),
    hasMobileOAuthCallback, prepareMobileOAuthCallback, consumeMobileOAuthCallback, loginMethods,
    oauthProviderAvailable: available,
  }
}
