interface RecoveryConfig {
  verifierKey: string
  redirectUrl?: string
  requestPlatformPasswordRecovery: (email: string, redirect: string, challenge: string) => Promise<unknown>
  exchangeRecoveryCode: (code: string, verifier: string) => Promise<string>
}

export function createMobileRecovery(config: RecoveryConfig) {
  const { verifierKey, redirectUrl, requestPlatformPasswordRecovery, exchangeRecoveryCode } = config
  const ttl = 60 * 60 * 1000
  let resetToken = ''
  let callbackError = ''

  function authRedirect(): URL | null {
    // #ifdef H5
    try {
      const value = redirectUrl?.trim()
      if (!value) return null
      const candidate = new URL(value)
      const current = new URL(window.location.href)
      if (candidate.username || candidate.password || candidate.search || candidate.hash || candidate.origin !== current.origin || candidate.pathname !== current.pathname) return null
      if (candidate.protocol === 'https:' || (import.meta.env.DEV && /^(localhost|127\.0\.0\.1)$/.test(candidate.hostname) && window.isSecureContext)) return candidate
    } catch { /* unusable configuration */ }
    // #endif
    return null
  }

  function supportsMobileRecovery() {
    // #ifdef H5
    return Boolean(authRedirect() && globalThis.crypto?.subtle)
    // #endif
    return false
  }

  function urlToken(bytes: Uint8Array) {
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  async function sendMobileRecovery(email: string) {
    // #ifdef H5
    const redirect = authRedirect()
    if (!redirect || !globalThis.crypto?.subtle) throw new Error('当前移动端地址尚未配置找回密码回调')
    const verifier = urlToken(globalThis.crypto.getRandomValues(new Uint8Array(48)))
    const state = urlToken(globalThis.crypto.getRandomValues(new Uint8Array(24)))
    const challenge = urlToken(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
    redirect.hash = '/pages/login/index?mobile_auth=recovery&mobile_state=' + encodeURIComponent(state)
    try { localStorage.setItem(verifierKey, JSON.stringify({ verifier, state, createdAt: Date.now() })) }
    catch { throw new Error('当前浏览器不能保存恢复状态，请先允许本站使用本地存储') }
    try {
      await requestPlatformPasswordRecovery(email, redirect.toString(), challenge)
    } catch (error) {
      if (readPending()?.state === state) localStorage.removeItem(verifierKey)
      throw error
    }
    return
    // #endif
    throw new Error('当前移动端尚未配置可用的找回密码回调')
  }

  type RecoveryPending = { verifier: string; state: string; createdAt: number }
  function readPending(): RecoveryPending | null {
    // #ifdef H5
    try {
      const item = JSON.parse(localStorage.getItem(verifierKey) || 'null') as RecoveryPending | null
      if (item && /^[A-Za-z0-9_-]{64}$/.test(item.verifier) && /^[A-Za-z0-9_-]{32}$/.test(item.state)
        && typeof item.createdAt === 'number' && Date.now() - item.createdAt >= 0 && Date.now() - item.createdAt <= ttl) return item
    } catch { /* no valid recovery state */ }
    // #endif
    return null
  }

  function recoveryParams(url: URL) {
    const queryAt = url.hash.indexOf('?')
    return new URLSearchParams(queryAt < 0 ? '' : url.hash.slice(queryAt + 1))
  }

  function hasMobileRecoveryCallback() {
    // #ifdef H5
    return recoveryParams(new URL(window.location.href)).get('mobile_auth') === 'recovery'
    // #endif
    return false
  }

  function prepareMobileRecoveryCallback() {
    // #ifdef H5
    const url = new URL(window.location.href)
    if (url.searchParams.get('mobile_auth') === 'oauth' || recoveryParams(url).get('mobile_auth') === 'recovery') return
    const fragment = new URLSearchParams(url.hash.replace(/^#\/?/, ''))
    if (!fragment.has('error') && !fragment.has('error_code')) return
    const pending = readPending()
    if (!pending || !authRedirect()) return
    // GoTrue can replace the route fragment on expired or rejected recovery.
    // Normalize it before Uni routing, without reflecting provider error text.
    url.hash = '/pages/login/index?mobile_auth=recovery&mobile_state=' + encodeURIComponent(pending.state)
    url.searchParams.delete('code')
    history.replaceState(history.state, document.title, url.toString())
    // #endif
  }

  async function consumeRecoveryCallback() {
    // #ifdef H5
    try {
      const url = new URL(window.location.href)
      const state = recoveryParams(url).get('mobile_state')
      const code = url.searchParams.get('code')
      history.replaceState(history.state, document.title, url.pathname + '#/pages/login/index')
      const pending = readPending()
      if (!authRedirect() || !pending || state !== pending.state || !code) throw new Error('链接无效或已过期，请在发送邮件的同一浏览器重新获取')
      localStorage.removeItem(verifierKey)
      resetToken = await exchangeRecoveryCode(code, pending.verifier)
    } catch (error) {
      resetToken = ''
      callbackError = error instanceof Error ? error.message : '重置链接无效或已过期'
    }
    // #endif
  }

  function takeRecoveryState() {
    const result = { token: resetToken, error: callbackError }
    resetToken = ''
    callbackError = ''
    return result
  }

  return {
    supportsMobileRecovery, sendMobileRecovery, hasMobileRecoveryCallback,
    prepareMobileRecoveryCallback, consumeRecoveryCallback, takeRecoveryState
  }
}
