import assert from 'node:assert/strict'
import { test } from 'node:test'
import { businessLoginPolicy, huaweiGrant } from '../../packages/mobile-core/src/utils/account/login/huawei-login.ts'
import { createNativeOAuthFlow } from '../../packages/mobile-core/src/utils/account/login/native-oauth-flow.ts'
import { createMobileOAuth, parseMobileOAuthChannels } from '../../packages/mobile-core/src/api/auth/mobile-oauth.ts'
import { loginProviderItems } from '../../packages/mobile-core/src/utils/account/login/login-provider-items.ts'

const huawei = { key: 'huawei', provider: 'custom:huawei', label: '华为', enabled: true }
const site = (row, extra = {}) => [{ param_value: JSON.stringify({ authChannels: [row], ...extra }) }]
const grant = {
  access_token: 'test-access', refresh_token: 'test-refresh', provider_token: 'never-forward',
  user: {
    id: 'business-user', app_metadata: { provider: 'email' },
    identities: [{ provider: 'custom:huawei', user_id: 'business-user' }],
  },
}

test('Huawei and DingTalk stay visible but only active providers are selectable', () => {
  const rows = ['huawei', 'wechat', 'dingtalk', 'wecom', 'feishu'].map(key => ({
    key, label: key, provider: 'custom:' + key, enabled: ['wecom', 'feishu'].includes(key),
  }))
  const active = parseMobileOAuthChannels(rows)
  const checked = []
  const items = loginProviderItems(rows, active, channel => { checked.push(channel.key); return true })
  assert.deepEqual(checked, ['wecom', 'feishu'])
  assert.deepEqual(items.filter(x => x.pending && x.disabled).map(x => x.label), ['华为', '钉钉'])
  assert.deepEqual(items.map(x => x.key), ['huawei', 'dingtalk', 'wecom', 'feishu'])
  for (const supported of [true, false]) {
    const business = businessLoginPolicy([{ param_value: { authChannels: rows } }], supported)
    assert.deepEqual(business.items, items.map(item => ({ ...item, disabled: true })))
    assert.equal(business.channel, undefined)
    const open = businessLoginPolicy(site(huawei, { authChannels: [huawei, ...rows.slice(1)] }), supported)
    assert.deepEqual(open.items.map(item => item.disabled), [!supported, true, true, true])
    assert.equal(open.channel?.provider, supported ? 'custom:huawei' : undefined)
  }
  assert.equal(businessLoginPolicy(site(huawei, { maintenanceEnabled: true }), true), undefined)
  const remapped = businessLoginPolicy(site({ ...huawei, provider: 'custom:wechat' }), true)
  assert.equal(remapped.channel, undefined)
  assert.equal(remapped.items[0].disabled, true)
  assert.equal(businessLoginPolicy([{ param_value: 'invalid' }], true), undefined)
  assert.equal(businessLoginPolicy([], true), undefined)
})

test('business login checks the exchanged identity and omits provider credentials', () => {
  const result = huaweiGrant(grant)
  assert.equal(result.user.id, 'business-user')
  assert.equal(result.provider_token, undefined)
  assert.equal(result.user.identities, undefined)
  for (const identities of [undefined, [], [{ provider: 'custom:wechat' }], [{ provider: 'custom:huawei', user_id: 'other' }]]) {
    assert.throws(() => huaweiGrant({ ...grant, user: { ...grant.user, identities } }), /不匹配/)
  }
  assert.throws(() => huaweiGrant({ ...grant, refresh_token: '' }), /不匹配/)
})

test('native attempts only accept the initiating app and expire after five minutes', () => {
  const callback = 'com.artsi.tms.driver://auth/callback'
  const flow = createNativeOAuthFlow('https://fixture.invalid', callback, ['huawei'])
  const proof = ['a'.repeat(43), 'b'.repeat(43)]
  const code = '?code=fixture-code-abc123'
  assert.throws(() => flow.begin({ key: 'wechat', provider: 'custom:wechat' }, proof))
  flow.begin(huawei, proof, 1000)
  assert.equal(flow.consume('com.artsi.mobileworkspace://auth/callback' + code, 1001), undefined)
  assert.equal(flow.consume(callback + code, 1002).verifier, proof[0])
  assert.equal(flow.consume(callback + code, 1003), undefined)
  flow.begin(huawei, proof, 1000)
  assert.throws(() => flow.consume(callback + code, 301001), /过期/)
  flow.begin(huawei, proof, 1000)
  assert.throws(() => flow.consume(callback + '#error=access_denied', 1002), /未完成/)
  assert.equal(flow.consume(callback + code, 1003), undefined)
})

test('H5 returns the exchange grant to opted-in clients only and clears the code before checking policy', async t => {
  const redirect = 'https://driver.example.test/'
  const endpoint = 'https://fixture.invalid'
  const [channel] = parseMobileOAuthChannels([huawei])
  const storage = new Map()
  let requests = 0
  const win = {
    isSecureContext: true, crypto: globalThis.crypto, setTimeout, clearTimeout,
    sessionStorage: { getItem: key => storage.get(key), removeItem: key => storage.delete(key) },
    history: { replaceState: (_, __, url) => { win.location = new URL(url, redirect) } },
    fetch: async () => { requests++; return { ok: true, json: async () => grant } },
  }
  globalThis.window = win
  t.after(() => { delete globalThis.window })
  for (const allow of [false, true]) {
    const auth = createMobileOAuth({ app: 'driver', endpoint, publicKey: 'sb_publishable_fixture', dev: false,
      redirect, returnLoginGrant: allow })
    const callback = redirect + '?mobile_auth=oauth'
    const start = () => {
      win.location = new URL(callback + '&code=fixture-code-abc123')
      storage.set('driver-mobile:oauth-pkce:v1', JSON.stringify({ ...huawei, endpoint, callback,
        createdAt: Date.now(), verifier: 'a'.repeat(43) }))
    }
    start()
    await assert.rejects(auth.consumeMobileOAuthCallback(async () => ({ ...channel, enabled: false })), /未开放/)
    assert.equal(storage.size, 0)
    start()
    const result = await auth.consumeMobileOAuthCallback(async () => {
      assert.equal(win.location.search, '')
      assert.equal(storage.size, 0)
      return channel
    })
    assert.equal(result.grant, allow ? grant : undefined)
    assert.equal(await auth.consumeMobileOAuthCallback(assert.fail), null)
  }
  assert.equal(requests, 2)
})
