import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createBrowserPKCE, createMobileOAuth, parseMobileOAuthChannels } from '../../packages/mobile-core/src/mobile-oauth.ts'

const android = name => readFileSync(new URL('../android/' + name, import.meta.url), 'utf8')

test('browser and Android sign-in create a fresh URL-safe S256 proof per attempt', async () => {
  const [verifier, challenge] = await createBrowserPKCE(globalThis)
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/)
  assert.equal(challenge, createHash('sha256').update(verifier).digest('base64url'))
  assert.notEqual((await createBrowserPKCE(globalThis))[0], verifier)
})

test('only the workspace installs the exact browser callback and clips no launcher corners', () => {
  const template = android('AndroidManifest.xml')
  const build = android('../android.mjs')
  assert.match(template, /<!-- Workspace sign-in -->/)
  assert.match(build, /<!-- Workspace sign-in -->', app\.workspace \?/)
  assert.match(build, /android:scheme="com\.artsi\.mobileworkspace" android:host="auth" android:path="\/callback"/)
  const links = android('WorkspaceLinks.java')
  assert.match(links, /"com\.artsi\.mobileworkspace:\/\/auth\/callback"/)
  assert.match(links, /pendingLogin == null/)
  assert.match(links, /!isLinkRedirect\(url\)/)
  assert.match(links, /\|mode\|agent_id\|/)
  assert.match(links, /CALLBACK\.equals\(target\)/)
  assert.match(links, /expected\.equals\(redirect\)/)
  assert.match(links, /uri.getQueryParameters\(name\).size\(\) != 1/)
  assert.doesNotMatch(links, /code_verifier|refresh_token|access_token/)
  const splash = android('workspace_splash.xml')
  assert.match(splash, /android:drawable="@drawable\/workspace_launcher"/)
  const size = Number(splash.match(/android:width="(\d+)dp"/)?.[1])
  assert.ok(size > 0 && size * Math.SQRT2 <= 192)
  assert.match(splash, new RegExp('android:height="' + size + 'dp"'))
})

test('native identity linking checks the challenge, original account and current channel policy', async t => {
  const endpoint = 'https://login.example.test'
  const callback = 'com.artsi.mobileworkspace://auth/callback'
  const account = 'aaaaaaaa-bbbb-4ccc-8ddd-111111111111'
  const email = { identity_id: account, provider: 'email' }
  const session = { token: 'original', current: () => true, expired: () => assert.fail('original session expired') }
  const code = 'fixture-code-0123456789'
  let mode = '', provider = '', challenge = '', linked = false, exchanges = 0, retired = 0
  const channels = parseMobileOAuthChannels(['wechat', 'wecom', 'feishu'].map(key => ({
    key, provider: 'custom:' + key, label: key, enabled: true, allowLinking: true,
  })))
  const auth = createMobileOAuth({
    app: 'workspace', endpoint, publicKey: 'sb_publishable_example', redirect: '', dev: false,
    linkBrowser: {
      callback, available: channel => channel.provider === 'custom:' + channel.key,
      async open(url) {
        assert.equal(url, endpoint + '/functions/v1/oauth-provider-bridge/' + provider.slice(7) + '/authorize?state=signed')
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
  assert.equal(exchanges, 5)
  assert.equal(retired, 5)
})
