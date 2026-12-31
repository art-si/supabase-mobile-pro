import { UserFacingError } from '../../errors/user-facing-error.ts'
import { createRecoveryGrant, readRecoveryGrant, recoveryRedirect } from './browser-pkce.ts'
import { getUserFacingErrorMessage } from '../../errors/supabase-errors.ts'
interface RecoveryConfig {
  verifierKey: string
  redirectUrl?: string
  requestPlatformPasswordRecovery: (email: string, redirect: string, challenge: string) => Promise<unknown>
  exchangeRecoveryCode: (code: string, verifier: string) => Promise<string>
}

export function createMobileRecovery(config: RecoveryConfig) {
  const { verifierKey, redirectUrl, requestPlatformPasswordRecovery, exchangeRecoveryCode } = config
  let resetToken = ''
  let callbackError = ''

  function authRedirect() {
    // #ifdef H5
    return recoveryRedirect(redirectUrl, import.meta.env.DEV)
    // #endif
    return null
  }

  function supportsMobileRecovery() {
    // #ifdef H5
    return Boolean(authRedirect() && globalThis.crypto?.subtle)
    // #endif
    return false
  }

  async function sendMobileRecovery(email: string) {
    // #ifdef H5
    const redirect = authRedirect()
    if (!redirect || !globalThis.crypto?.subtle) throw new UserFacingError('当前移动端地址尚未配置找回密码回调')
    const { verifier, state, challenge } = await createRecoveryGrant(globalThis.crypto)
    redirect.hash = '/pages/login/index?mobile_auth=recovery&mobile_state=' + encodeURIComponent(state)
    try { localStorage.setItem(verifierKey, JSON.stringify({ verifier, state, createdAt: Date.now() })) }
    catch { throw new UserFacingError('当前浏览器不能保存恢复状态，请先允许本站使用本地存储') }
    try {
      await requestPlatformPasswordRecovery(email, redirect.toString(), challenge)
    } catch (error) {
      if (readRecoveryGrant(verifierKey)?.state === state) localStorage.removeItem(verifierKey)
      throw error
    }
    return
    // #endif
    throw new UserFacingError('当前移动端尚未配置可用的找回密码回调')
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
    const pending = readRecoveryGrant(verifierKey)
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
      const pending = readRecoveryGrant(verifierKey)
      if (!authRedirect() || !pending || state !== pending.state || !code) throw new UserFacingError('链接无效或已过期，请在发送邮件的同一浏览器重新获取')
      localStorage.removeItem(verifierKey)
      resetToken = await exchangeRecoveryCode(code, pending.verifier)
    } catch (error) {
      resetToken = ''
      callbackError = getUserFacingErrorMessage(error, '重置链接无效或已过期')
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
