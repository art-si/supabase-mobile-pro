import { UserFacingError } from '../../errors/user-facing-error.ts'
// One browser flow at a time. No verifier, callback or code in persistent storage.
type Channel = { key: string; provider: string }

export function createNativeOAuthFlow(origin: string, callback: string, enabled: readonly string[]) {
  let pending: { key: string; provider: string; verifier: string; time: number } | undefined
  function available(channel: Channel) {
    return /^[a-z][a-z0-9.-]+:\/\/auth\/callback$/.test(callback) && /^https:\/\/[a-z0-9.-]+$/.test(origin) &&
      /^[a-z][a-z0-9_-]{1,39}$/.test(channel.key) && enabled.includes(channel.key) && channel.provider === 'custom:' + channel.key
  }
  function begin(channel: Channel, proof: string[], now = Date.now()) {
    pending = undefined
    if (!available(channel) || proof.length !== 2 || !proof.every(v => /^[\w-]{43}$/.test(v)) || proof[0] === proof[1]) {
      throw new UserFacingError('此授权方式尚未开通')
    }
    pending = { key: channel.key, provider: channel.provider, verifier: proof[0], time: now }
    return origin + '/auth/v1/authorize?provider=' + encodeURIComponent(channel.provider) +
      '&redirect_to=' + encodeURIComponent(callback) + '&code_challenge_method=s256&code_challenge=' + proof[1]
  }
  function consume(uri: string, now = Date.now()) {
    // Auth can return denial details in the query, fragment or both. Consume
    // the attempt even on a fragment-only error. Never surface provider text.
    if (!pending || (!uri.startsWith(callback + '?') && !uri.startsWith(callback + '#'))) return
    const flow = pending
    pending = undefined
    if (now < flow.time || now - flow.time > 300000) throw new UserFacingError('授权已过期，请重新登录')
    const match = /^\?code=([A-Za-z0-9_-]{16,256})$/.exec(uri.slice(callback.length))
    if (!match) throw new UserFacingError('第三方授权未完成，请重新登录')
    return { key: flow.key, provider: flow.provider, verifier: flow.verifier, code: match[1] }
  }
  return { available, begin, consume, cancel() { pending = undefined } }
}
