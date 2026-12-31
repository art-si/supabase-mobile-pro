function base64Url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function createPkcePair(provider: Crypto, size = 32): Promise<[string, string]> {
  const verifier = base64Url(provider.getRandomValues(new Uint8Array(size)))
  const digest = await provider.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return [verifier, base64Url(new Uint8Array(digest))]
}

export async function createRecoveryGrant(provider: Crypto) {
  const [verifier, challenge] = await createPkcePair(provider, 48)
  const state = base64Url(provider.getRandomValues(new Uint8Array(24)))
  return { verifier, challenge, state }
}

const recoveryLifetimeMs = 60 * 60 * 1000

export function recoveryRedirect(value: string | undefined, development: boolean) {
  if (!value?.trim() || typeof window === 'undefined' || !window.isSecureContext) return null
  try {
    const url = new URL(value.trim())
    const here = window.location
    if (url.username || url.password || url.search || url.hash ||
        url.origin !== here.origin || url.pathname !== here.pathname) return null
    const local = development && ['localhost', '127.0.0.1'].includes(url.hostname)
    if (url.protocol === 'https:' || (local && url.protocol === 'http:')) return url
  } catch { /* invalid configuration */ }
  return null
}

export function readRecoveryGrant(key: string, path?: string) {
  try {
    const pending = JSON.parse(localStorage.getItem(key) || 'null')
    if (!pending || (path !== undefined && pending.path !== path)) return null
    const { verifier, state, createdAt } = pending
    const age = Date.now() - createdAt
    if (typeof verifier === 'string' && /^[\w-]{64}$/.test(verifier) &&
        typeof state === 'string' && /^[\w-]{32}$/.test(state) &&
        typeof createdAt === 'number' && age >= 0 && age <= recoveryLifetimeMs) {
      return { verifier, state }
    }
    localStorage.removeItem(key)
  } catch { /* no usable local storage */ }
  return null
}
