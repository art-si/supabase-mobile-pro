import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { androidIdentity, androidManifest } from '../android/manifest.mjs'
import { androidLinks } from '../android/links.mjs'
import { createNativeOAuthFlow } from '../../packages/mobile-core/src/utils/account/login/native-oauth-flow.ts'
import { createBrowserPKCE, createMobileOAuth, parseMobileOAuthChannels } from '../../packages/mobile-core/src/api/auth/mobile-oauth.ts'

const android = name => readFileSync(new URL('../android/' + name, import.meta.url), 'utf8')

test('browser and Android sign-in create a fresh URL-safe S256 proof per attempt', async () => {
  const [verifier, challenge] = await createBrowserPKCE(globalThis)
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/)
  assert.equal(challenge, createHash('sha256').update(verifier).digest('base64url'))
  assert.notEqual((await createBrowserPKCE(globalThis))[0], verifier)
})

const hosts = {
  workspace: ['com.artsi.workspace.debug', 'com.artsi.mobileworkspace'],
  driver: ['com.artsi.tms.driver.debug', 'com.artsi.tms.driver'],
  shipper: ['com.artsi.tms.shipper.debug', 'com.artsi.tms.shipper'],
}
for (const [role, [namespace, scheme]] of Object.entries(hosts)) {
  test(`Android ${role} owns one Vapor callback and its own project`, t => {
    const main = mkdtempSync(join(tmpdir(), 'android-links-'))
    t.after(() => rmSync(main, { recursive: true, force: true }))
    const profile = { bundle: namespace, authScheme: scheme, location: role === 'driver' }
    const metadata = androidIdentity(profile, { name: role, version: { name: '1.0.0', code: 1 } })
    const xml = androidManifest(metadata)
    assert.equal(xml.split('android:scheme=').length, 2)
    assert.ok(xml.includes('android:scheme="' + scheme + '" android:host="auth" android:path="/callback"'))
    assert.match(xml, /io\.dcloud\.uniappxv\.UniAppActivity/)
    assert.match(xml, /android:launchMode="singleTask"/)
    assert.equal(metadata.bundle, namespace)
    assert.equal(metadata.localId, true)
    assert.doesNotMatch(xml, /BridgeActivity|capacitor/i)
    const key = role === 'workspace' ? 'VITE_WORKSPACE_API_URL' : 'VITE_SUPABASE_URL'
    const origin = 'https://' + role + '.example.test'
    const callback = scheme + '://auth/callback'
    assert.equal(androidLinks(scheme, role === 'workspace', main, {}).origin, '')
    writeFileSync(join(main, '.env.local'), key + '=https://local.example.test')
    assert.equal(androidLinks(scheme, role === 'workspace', main, {}).origin, 'https://local.example.test')
    assert.equal(androidLinks(scheme, role === 'workspace', main, { [key]: origin + '/other' }).origin, '')
    const config = androidLinks(scheme, role === 'workspace', main, { [key]: origin + '/' })
    assert.deepEqual(config, { origin, callback, openApps: role === 'workspace' })
    const login = createNativeOAuthFlow(config.origin, config.callback, ['huawei'])
    const url = login.begin({ key: 'huawei', provider: 'custom:huawei' }, ['a'.repeat(43), 'b'.repeat(43)])
    assert.equal(url, origin + '/auth/v1/authorize?provider=custom%3Ahuawei&redirect_to=' + encodeURIComponent(callback)
      + '&code_challenge_method=s256&code_challenge=' + 'b'.repeat(43))
    for (const [, other] of Object.values(hosts)) {
      if (other !== scheme) assert.equal(login.consume(other + '://auth/callback?code=fixture-123456789'), undefined)
    }
    assert.equal(login.consume(callback + '?code=fixture-123456789')?.provider, 'custom:huawei')
  })
}

test('Historical WorkspaceLinks authorization rejects unsafe native URLs', () => {
  const links = android('WorkspaceLinks.java')
  assert.ok(links.includes('getConfig().getString("callback", "")'))
  assert.ok(links.includes('getConfig().getString("origin", "")'))
  assert.ok(links.includes('Pattern.quote(Uri.encode(callback))'))
  assert.ok(links.includes('https://oauth-login.cloud.huawei.com/oauth2/v3/authorize'))
  assert.ok(links.includes('url.startsWith(HUAWEI + "?")'))
  assert.ok(links.includes('origin + "/auth/v1/callback"'))
  assert.ok(links.includes('!huawei && redirect == null'))
  assert.ok(links.includes('provider=custom%3A(huawei|wechat|dingtalk|wecom|feishu)'))
  assert.match(links, /pendingLogin == null/)
  assert.match(links, /!isLinkRedirect\(url\)/)
  assert.match(links, /\|mode\|agent_id\|/)
  assert.match(links, /callback\.equals\(target\)/)
  assert.match(links, /expected\.equals\(redirect\)/)
  assert.match(links, /uri.getQueryParameters\(name\).size\(\) != 1/)
  assert.doesNotMatch(links, /code_verifier|refresh_token|access_token/)
})

test('workspace launcher clips no corners', () => {
  const splash = android('workspace_splash.xml')
  assert.match(splash, /android:drawable="@drawable\/workspace_launcher"/)
  const size = Number(splash.match(/android:width="(\d+)dp"/)?.[1])
  assert.ok(size > 0 && size * Math.SQRT2 <= 192)
  assert.match(splash, new RegExp('android:height="' + size + 'dp"'))
})

test('native identity linking checks the challenge, original account and current channel policy', async t => {
  const endpoint = 'https://login.example.test'
  const callback = 'com.artsi.mobileworkspace://auth/callback'
  const huawei = 'https://oauth-login.cloud.huawei.com/oauth2/v3/authorize?state=signed&redirect_uri=' +
    encodeURIComponent(endpoint + '/auth/v1/callback')
  const account = 'aaaaaaaa-bbbb-4ccc-8ddd-111111111111'
  const email = { identity_id: account, provider: 'email' }
  const session = { token: 'original', current: () => true, expired: () => assert.fail('original session expired') }
  const code = 'fixture-code-0123456789'
  let mode = '', provider = '', challenge = '', linked = false, exchanges = 0, retired = 0
  const channels = parseMobileOAuthChannels(['wechat', 'wecom', 'feishu', 'huawei', 'dingtalk'].map(key => ({
    key, provider: 'custom:' + key, label: key, enabled: true, allowLinking: true,
  })))
  const auth = createMobileOAuth({
    app: 'workspace', endpoint, publicKey: 'sb_publishable_example', redirect: '', dev: false,
    linkBrowser: {
      callback, available: channel => channel.provider === 'custom:' + channel.key,
      async open(url) {
        assert.equal(url, provider === 'custom:huawei' ? huawei :
          endpoint + '/functions/v1/oauth-provider-bridge/' + provider.slice(7) + '/authorize?state=signed')
        if (mode === 'withdraw') channels[0].allowLinking = false
        if (mode === 'cancel') return ''
        return callback + '?code=' + code + (mode === 'fragment' ? '#token=invalid' : '')
      },
    },
  })
  t.after(() => { delete globalThis.window })
  globalThis.window = {
    crypto, isSecureContext: true, setTimeout, clearTimeout,
    async fetch(input, init) {
      const { origin, pathname, searchParams } = new URL(input)
      assert.equal(origin, endpoint)
      const token = init.headers.Authorization
      if (pathname === '/auth/v1/user/identities/authorize') {
        assert.equal(token, 'Bearer original')
        assert.equal(searchParams.get('redirect_to'), callback)
        assert.equal(searchParams.get('code_challenge_method'), 's256')
        assert.equal(searchParams.get('skip_http_redirect'), 'true')
        provider = searchParams.get('provider')
        challenge = searchParams.get('code_challenge')
        if (provider === 'custom:huawei') {
          const cases = {
            'wrong-host': huawei.replace('.cloud.huawei.com', '.example.test'),
            'wrong-path': huawei.replace('/v3/', '/v2/'),
            'wrong-project': huawei.replace('login.example.test', 'other.example.test'),
            'no-state': huawei.replace('state=signed&', ''),
            'two-states': huawei + '&state=again',
            'two-redirects': huawei + '&redirect_uri=again',
          }
          return Response.json({ url: cases[mode] ?? huawei })
        }
        const host = mode === 'foreign' ? 'https://other.example.test' : endpoint
        return Response.json({ url: host + '/functions/v1/oauth-provider-bridge/' + provider.slice(7) + '/authorize?state=signed' })
      }
      if (pathname === '/auth/v1/token') {
        exchanges++
        const proof = JSON.parse(init.body)
        assert.equal(proof.auth_code, code)
        assert.equal(createHash('sha256').update(proof.code_verifier).digest('base64url'), challenge)
        linked = true
        return Response.json({ access_token: 'temporary' })
      }
      if (pathname === '/auth/v1/logout') {
        assert.equal(searchParams.get('scope'), 'local')
        assert.equal(token, 'Bearer temporary')
        retired++
        return Response.json({})
      }
      assert.equal(pathname, '/auth/v1/user')
      assert.ok(['Bearer original', 'Bearer temporary'].includes(token))
      const other = 'aaaaaaaa-bbbb-4ccc-8ddd-222222222222'
      const changed = mode === 'switched' && token === 'Bearer temporary'
      const seen = linked && !(mode === 'not-saved' && token === 'Bearer original')
      return Response.json({ id: changed ? other : account, identities: seen ? [email, { identity_id: other, provider }] : [email] })
    },
  }
  assert.equal(auth.supportsMobileOAuth(), false)
  assert.equal(auth.supportsLoginMethods(), true)
  const methods = auth.loginMethods(() => session, async () => channels)
  for (mode of ['cancel', 'fragment', 'foreign', 'withdraw', 'switched', 'not-saved']) {
    linked = false
    const [row] = await methods.read()
    await assert.rejects(methods.link(row, session.current), /未完成|地址无效|已变更|无法确认|未能确认/)
    channels[0].allowLinking = true
  }
  for (mode of ['wrong-host', 'wrong-path', 'wrong-project', 'no-state', 'two-states', 'two-redirects']) {
    linked = false
    const row = (await methods.read()).find(item => item.channel.key === 'huawei')
    await assert.rejects(methods.link(row, session.current), /地址无效/)
  }
  assert.equal(exchanges, 2)
  mode = 'success'
  for (const channel of channels) {
    linked = false
    const row = (await methods.read()).find(item => item.channel.key === channel.key)
    assert.equal(await methods.link(row, session.current), 'linked')
    const updated = (await methods.read()).find(item => item.channel.key === channel.key)
    assert.equal(updated.identity.provider, channel.provider)
    assert.equal(updated.disabled, true, 'cannot unlink without a verified password fallback')
    await assert.rejects(methods.unlink(updated, session.current), /已变更/)
  }
  assert.equal(exchanges, 2 + channels.length)
  assert.equal(retired, 2 + channels.length)
})
