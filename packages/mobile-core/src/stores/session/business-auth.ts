import { UserFacingError } from '../../utils/errors/user-facing-error.ts'
import { computed, shallowRef } from 'vue'
import { redirectToLogin } from '../../utils/account/login/login-navigation'
import { createSessionSnapshot, createSessionTask, exchangeRefresh, needsRefresh, RefreshGrantError, rotateRefresh, sessionToken } from './session-snapshot'
import { isUnauthorized, normalizeSession } from '../../api/transport/supabase-rest'
import { leaveWorkspace, requestWorkspaceSession, workspaceAccount } from '../../api/auth/workspace-account'

export interface BusinessSession {
  access_token: string
  refresh_token: string
  expires_at?: number
  expires_in?: number
  user: { id: string; email?: string; phone?: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> }
}

interface BusinessAuthOptions {
  app: string
  storageKey: string
  api: string
  password: (account: string, password: string) => Promise<BusinessSession>
  phone: (code: string) => Promise<BusinessSession>
  refresh: (token: string) => Promise<BusinessSession>
  revoke: (token: string, local: boolean) => Promise<unknown>
  // Fetch business identity before publishing a session. Apply only to the same login attempt.
  verify: (token: string) => Promise<() => void>
  clear: () => void
  onHydrate?: (signedIn: boolean) => void
}

function checked(value: BusinessSession, borrowed = false) {
  if (!sessionToken(value?.access_token) || !sessionToken(value.user?.id) ||
      (!borrowed && !sessionToken(value.refresh_token))) throw new UserFacingError('登录服务未返回有效会话，请重试')
  return normalizeSession(value)!
}

export function useBusinessAuth(options: BusinessAuthOptions) {
  const session = shallowRef<BusinessSession | null>(null)
  const token = computed(() => session.value?.access_token || '')
  const user = computed(() => session.value?.user || null)
  const isLoggedIn = computed(() => Boolean(token.value))
  const renew = createSessionTask<void>()
  let snapshot: ReturnType<typeof createSessionSnapshot> | undefined
  let revision = 0
  let booted = false
  let signingIn = false

  function assertReady() {
    if (signingIn) throw new UserFacingError('正在切换账号，请稍后重试')
  }

  function assertCurrent(expected: number) {
    if (expected !== revision) throw new UserFacingError('登录状态已变更，请重新登录')
  }

  function hydrate() {
    if (booted) return
    booted = true
    if (workspaceAccount()) return
    try {
      const raw = uni.getStorageSync(options.storageKey)
      if (raw) session.value = checked(typeof raw === 'string' ? JSON.parse(raw) : raw)
      options.onHydrate?.(!!session.value)
    } catch { session.value = null }
  }

  function save(value: BusinessSession | null) {
    if (workspaceAccount()) snapshot?.saveRefresh(value?.refresh_token || '')
    else if (value) uni.setStorageSync(options.storageKey, JSON.stringify(value))
    else uni.removeStorageSync(options.storageKey)
    session.value = value
  }

  function clearSession(redirect = false) {
    revision++
    signingIn = false
    booted = true
    session.value = null
    options.clear()
    save(null)
    if (redirect) redirectToLogin()
  }

  async function verify(value: BusinessSession, expected: number) {
    assertCurrent(expected)
    const apply = await options.verify(value.access_token)
    assertCurrent(expected)
    save(value)
    apply()
  }

  async function restoreWorkspace(expected: number) {
    assertReady()
    let scope = ''
    const host = await requestWorkspaceSession(options.app, id => { scope = id })
    assertCurrent(expected)
    if (session.value && session.value.user.id !== host.user.id) throw new UserFacingError('账号已切换，请重新进入。')
    if (!session.value && scope) {
      const tab = createSessionSnapshot(options.storageKey + ':workspace', options.api, scope + ':' + host.user.id)
      snapshot = tab
      const saved = tab.readRefresh()
      if (saved) {
        try {
          const next = await rotateRefresh(saved, options.refresh, () => expected === revision, tab.saveRefresh)
          assertCurrent(expected)
          const restored = checked(next.result)
          if (restored.user.id !== host.user.id) {
            tab.saveRefresh('')
            throw new UserFacingError('账号已切换，请重新进入。')
          }
          return verify(restored, expected)
        } catch (error) {
          if (expected !== revision || !(error instanceof RefreshGrantError && error.rejected)) throw error
          tab.saveRefresh('')
        }
      }
    }
    await verify(checked(host, true), expected)
  }

  function enterFromWorkspace() {
    hydrate()
    const expected = revision
    return renew(expected, () => restoreWorkspace(expected))
  }

  async function signIn(request: () => Promise<BusinessSession>) {
    hydrate()
    const expected = ++revision
    // The previous grant remains recoverable on a failed password attempt,
    // but must never start a refresh under the new account's revision.
    signingIn = true
    let value: BusinessSession | undefined
    try {
      value = checked(await request())
      assertCurrent(expected)
      options.clear()
      await verify(value, expected)
      return value
    } catch (error) {
      if (value) {
        // Discard only this attempt. A newer session may belong to the same user.
        void options.revoke(value.access_token, true).catch(() => undefined)
        if (expected === revision) clearSession()
      }
      throw error
    } finally {
      if (expected === revision) signingIn = false
    }
  }

  function refreshSession(redirect = true) {
    const expected = revision
    return renew(expected, async () => {
      assertReady()
      const previous = session.value
      if (workspaceAccount() && !previous?.refresh_token) return restoreWorkspace(expected)
      if (!previous?.refresh_token) {
        clearSession(redirect)
        throw new UserFacingError('登录已过期，请重新登录')
      }
      try {
        const value = checked(await exchangeRefresh(previous.refresh_token, options.refresh))
        assertCurrent(expected)
        if (value.user.id !== previous.user.id) throw new UserFacingError('账号已切换，请重新进入。')
        save(value)
      } catch (error) {
        if (expected === revision && error instanceof RefreshGrantError && error.rejected) clearSession(redirect)
        throw error
      }
    })
  }

  async function ensureValidSession(redirect = true) {
    hydrate()
    if (signingIn) return false
    if (!session.value) {
      if (redirect && !workspaceAccount()) redirectToLogin()
      return false
    }
    if (needsRefresh(session.value.expires_at)) {
      try { await refreshSession(redirect) } catch { return false }
    }
    return isLoggedIn.value
  }

  async function withFreshAccess<T>(read: (access: string) => Promise<T>, retry = true): Promise<T> {
    hydrate()
    assertReady()
    const expected = revision
    if (!session.value) throw new UserFacingError('请先登录')
    if (needsRefresh(session.value.expires_at)) await refreshSession()
    assertCurrent(expected)
    const access = token.value
    let result: T
    try {
      result = await read(access)
    } catch (error) {
      assertCurrent(expected)
      if (!retry || !isUnauthorized(error)) throw error
      if (access === token.value) await refreshSession()
      assertCurrent(expected)
      result = await read(token.value)
    }
    assertCurrent(expected)
    return result
  }

  async function logout() {
    const previous = session.value
    const embedded = workspaceAccount()
    clearSession()
    const expected = revision
    if (previous?.refresh_token) {
      try { await options.revoke(previous.access_token, embedded) } catch { /* local session already cleared */ }
    }
    if (expected === revision && !session.value && !leaveWorkspace()) redirectToLogin()
  }

  return {
    session, token, user, isLoggedIn, hydrate, clearSession, enterFromWorkspace,
    ensureValidSession, withFreshAccess, refreshSession, logout,
    login: (account: string, password: string) => signIn(() => options.password(account.trim(), password)),
    async loginWithHuawei(grant: BusinessSession) {
      assertReady()
      await signIn(async () => grant)
    },
    async loginWithWechatPhone(code: string) { await signIn(() => options.phone(code)) }
  }
}
