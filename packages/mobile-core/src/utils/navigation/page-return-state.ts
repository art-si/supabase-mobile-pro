// Transient UI state for a page that Web Vapor recreates after a help-page visit.
// The host chooses its fields and account scope; this never persists to storage.
export function createPageReturnState<T extends object>(lifetime = 300_000) {
  let pending: { entry: string; scope: string | number; expires: number; state: T } | undefined
  function entry() {
    if (typeof window === 'undefined') return undefined
    const state = window.history.state as { position?: unknown; current?: unknown } | null
    if (typeof state?.position !== 'number' || typeof state.current !== 'string') return undefined
    return JSON.stringify([window.location.pathname, window.location.search, state.position, state.current])
  }
  return {
    remember(state: T, scope: string | number = 0) {
      const key = entry()
      pending = key ? { entry: key, scope, expires: Date.now() + lifetime, state: { ...state } } : undefined
    },
    take(scope: string | number = 0) {
      const saved = pending
      pending = undefined
      if (saved && saved.entry === entry() && saved.scope === scope && saved.expires > Date.now()) return saved.state
    },
    clear() { pending = undefined }
  }
}
