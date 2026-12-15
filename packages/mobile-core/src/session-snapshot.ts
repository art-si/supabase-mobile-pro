// Only the refresh credential belongs to the current H5 tab. A snapshot
// cannot establish a signed-in identity until the server accepts it.
export function sessionToken(value: unknown): string {
  return typeof value === 'string' && /^[!-~]{1,8192}$/.test(value) ? value : ''
}

export function createSessionSnapshot(snapshotKey: string, api: string) {
  let refreshCredential = ''

  function saveRefresh(token: string) {
    refreshCredential = sessionToken(token)
    // #ifdef H5
    try {
      if (api && refreshCredential) window.sessionStorage.setItem(snapshotKey, JSON.stringify({ api, refreshToken: refreshCredential }))
      else window.sessionStorage.removeItem(snapshotKey)
    } catch { /* Storage can be unavailable; the live session remains memory-only. */ }
    // #endif
  }

  function readRefresh(): string {
    if (refreshCredential) return refreshCredential
    // #ifdef H5
    let raw: string | null = null
    try { raw = window.sessionStorage.getItem(snapshotKey) } catch { /* Storage may be blocked. */ }
    if (raw) {
      try {
        const data = JSON.parse(raw)
        const token = sessionToken(data.refreshToken)
        if (api && data.api === api && token) return token
      } catch { /* Invalid stored data does not authorize access. */ }
      saveRefresh('')
    }
    // #endif
    return ''
  }

  return { saveRefresh, readRefresh }
}
