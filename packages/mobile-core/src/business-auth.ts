import { computed, shallowRef } from 'vue'
import { redirectToLogin } from './login-navigation'
import { createSessionSnapshot, createSessionTask, exchangeRefresh, needsRefresh, RefreshGrantError, rotateRefresh, sessionToken } from './session-snapshot'
import { isUnauthorized, normalizeSession } from './supabase-rest'
import { leaveWorkspace, requestWorkspaceSession, workspaceAccount } from './workspace-account'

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
      (!borrowed && !sessionToken(value.refresh_token))) throw new Error('登录服务未返回有效会话，请重试')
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

  function assertCurrent(expected: number) {
    if (expected !== revision) throw new Error('登录状态已变更，请重新登录')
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

  async function enterFromWorkspace() {
    hydrate()
    const expected = revision
    let scope = ''
    const host = await requestWorkspaceSession(options.app, id => { scope = id })
    assertCurrent(expected)
    if (session.value && session.value.user.id !== host.user.id) throw new Error('账号已切换，请重新进入。')
    if (!session.value && scope) {
      const tab = createSessionSnapshot(options.storageKey + ':workspace', options.api, scope + ':' + host.user.id)
      snapshot = tab
      const saved = tab.readRefresh()
      if (saved) {
        try {
          const next = await rotateRefresh(saved, options.refresh, () => expected === revision, tab.saveRefresh)
          return verify(checked(next.result), expected)
        } catch (error) {
          if (expected !== revision || !(error instanceof RefreshGrantError && error.rejected)) throw error
          tab.saveRefresh('')
        }
      }
    }
    await verify(checked(host, true), expected)
  }

  async function signIn(request: () => Promise<BusinessSession>) {
    hydrate()
    const expected = ++revision
    const value = checked(await request())
    try {
      assertCurrent(expected)
      options.clear()
      await verify(value, expected)
      return value
    } catch (error) {
      void options.revoke(value.access_token, workspaceAccount()).catch(() => undefined)
      if (expected === revision) clearSession()
      throw error
    }
  }

  function refreshSession(redirect = true) {
    const expected = revision
    return renew(expected, async () => {
      const previous = session.value
      if (workspaceAccount() && !previous?.refresh_token) return enterFromWorkspace()
      if (!previous?.refresh_token) {
        clearSession(redirect)
        throw new Error('登录已过期，请重新登录')
      }
      try {
        const value = checked(await exchangeRefresh(previous.refresh_token, options.refresh))
        assertCurrent(expected)
        if (value.user.id !== previous.user.id) throw new Error('账号已切换，请重新进入。')
        save(value)
      } catch (error) {
        if (expected === revision && error instanceof RefreshGrantError && error.rejected) clearSession(redirect)
        throw error
      }
    })
  }

  async function ensureValidSession(redirect = true) {
    hydrate()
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
    const expected = revision
    if (!session.value) throw new Error('请先登录')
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
    if (previous?.refresh_token) {
      try { await options.revoke(previous.access_token, embedded) } catch { /* local session already cleared */ }
    }
    if (!session.value && !leaveWorkspace()) redirectToLogin()
  }

  return {
    session, token, user, isLoggedIn, hydrate, clearSession, enterFromWorkspace,
    ensureValidSession, withFreshAccess, refreshSession, logout,
    login: (account: string, password: string) => signIn(() => options.password(account.trim(), password)),
    async loginWithWechatPhone(code: string) { await signIn(() => options.phone(code)) }
  }
}
