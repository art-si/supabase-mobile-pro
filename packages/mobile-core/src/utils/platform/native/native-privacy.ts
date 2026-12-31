/** Observe the native SDK only. Hosts own policy copy/version and the real consent button. */
export type NativePrivacyState = 'checking' | 'required' | 'accepted' | 'error'

export interface NativePrivacySdk {
  getPrivacySetting(options: {
    success: (result: { needAuthorization: boolean }) => void
    fail: (error: unknown) => void
  }): void
  onPrivacyAuthorizationChange(callback: (result: { needAuthorization: boolean }) => void): number
  offPrivacyAuthorizationChange(id: number): void
}

export function observeNativePrivacy(
  sdk: NativePrivacySdk,
  changed: (state: NativePrivacyState) => void,
  timeoutMs = 8000
) {
  let state: NativePrivacyState = 'checking'
  let subscription: number | undefined
  let started = false, disposed = false, revision = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  function clearTimer() {
    clearTimeout(timer)
    timer = undefined
  }

  function publish(next: NativePrivacyState) {
    if (disposed) return
    state = next
    changed(next)
  }

  function apply(needAuthorization: unknown) {
    publish(typeof needAuthorization === 'boolean' ? needAuthorization ? 'required' : 'accepted' : 'error')
  }

  function refresh() {
    if (disposed) return
    if (!started) { start(); return }
    const attempt = ++revision
    clearTimer()
    publish('checking')
    timer = setTimeout(() => {
      if (disposed || attempt !== revision) return
      revision++
      timer = undefined
      publish('error')
    }, timeoutMs)
    const finish = (result?: { needAuthorization: boolean }) => {
      if (disposed || attempt !== revision) return
      revision++
      clearTimer()
      if (result) apply(result.needAuthorization)
      else publish('error')
    }
    try {
      sdk.getPrivacySetting({ success: result => finish(result), fail: () => finish() })
    } catch {
      finish()
    }
  }

  function start() {
    if (disposed || started) return
    started = true
    try {
      subscription = sdk.onPrivacyAuthorizationChange(result => {
        if (disposed) return
        revision++
        clearTimer()
        apply(result?.needAuthorization)
      })
    } catch {
      started = false
      publish('error')
      return
    }
    refresh()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    revision++
    clearTimer()
    if (subscription !== undefined) {
      try { sdk.offPrivacyAuthorizationChange(subscription) } catch { /* disposed callbacks are ignored */ }
      subscription = undefined
    }
  }

  return { start, refresh, dispose, get state() { return state } }
}
