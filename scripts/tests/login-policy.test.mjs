import assert from 'node:assert/strict'
import test from 'node:test'
import { currentCaptchaToken, passwordLoginRequest, readPublicLoginPolicy } from '../../packages/mobile-core/src/api/auth/login-policy.ts'
import { UserFacingError } from '../../packages/mobile-core/src/utils/errors/user-facing-error.ts'

test('public login settings accept JSON or a record, read on each request and discard unrelated values', async () => {
  const options = {
    captchaEnabled: true, captchaType: 'turnstile', turnstileSiteKey: ' key ',
    maintenanceEnabled: true, maintenanceMessage: ' notice ', registerEnabled: true,
    siteName: ' site ', loginTitle: ' title ', loginDescription: ' description ', unrelated: true,
  }
  let reads = 0
  const read = async (...args) => {
    assert.deepEqual(args, ['/rest/v1/sys_param?select=param_value&param_key=eq.website.config&enabled=eq.true&limit=1'])
    return [{ param_value: ++reads === 1 ? JSON.stringify(options) : options }]
  }
  const first = await readPublicLoginPolicy(read)
  assert.deepEqual(first, {
    captcha: true, captchaSiteKey: 'key', registration: true, maintenance: true, maintenanceMessage: 'notice',
    brandName: 'site', logoUrl: '', title: 'title', subtitle: 'description', authChannels: undefined,
  })
  options.maintenanceEnabled = false
  assert.equal((await readPublicLoginPolicy(read)).maintenance, false)
  assert.equal(reads, 2)
})

test('missing, ambiguous or malformed policies never disable the login checks', async () => {
  const invalid = [undefined, null, 'not-json', [], {}, { captchaEnabled: 0 }, { captchaEnabled: false, maintenanceEnabled: 'false' }]
  for (const rows of [null, [], [null], [{}, {}], ...invalid.map(param_value => [{ param_value }])]) {
    await assert.rejects(readPublicLoginPolicy(async () => rows), UserFacingError)
  }
  const disabled = await readPublicLoginPolicy(async () => [{ param_value: { captchaEnabled: false } }])
  assert.equal(disabled.registration, false)
  assert.equal(disabled.maintenance, false)
})

test('a challenge is never reused after a site key or provider change', async () => {
  const policy = { captcha: true, captchaSiteKey: 'key' }
  assert.equal(currentCaptchaToken(policy, 'key', 'proof'), 'proof')
  assert.equal(currentCaptchaToken(policy, 'old', 'proof'), '')
  assert.equal(currentCaptchaToken({ ...policy, captcha: false }, 'key', 'proof'), '')
  const other = await readPublicLoginPolicy(async () => [{ param_value: { captchaEnabled: true, captchaType: 'other' } }])
  assert.equal(currentCaptchaToken(other, '', 'proof'), '')
})

test('password transport normalizes identifiers, preserves whitespace and sends only the matching challenge field', () => {
  const email = passwordLoginRequest(' A@B ', ' ', 'proof')
  assert.equal(email.path, '/auth/v1/token?grant_type=password')
  assert.deepEqual(email.body, { email: 'a@b', password: ' ', gotrue_meta_security: { captcha_token: 'proof' } })
  const phone = passwordLoginRequest(' 0 ', ' ', 'proof')
  assert.equal(phone.path, '/functions/v1/login-with-phone')
  assert.deepEqual(phone.body, { phone: '0', password: ' ', captchaToken: 'proof' })
  for (const id of ['a@b', '0']) {
    const { body } = passwordLoginRequest(id, '', '')
    assert.ok(!('captchaToken' in body) && !('gotrue_meta_security' in body))
  }
})
