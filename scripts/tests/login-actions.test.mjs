import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, ref } from 'vue'
import { useLoginActions } from '../../packages/mobile-core/src/composables/forms/login-actions.ts'

function setup(t, overrides = {}) {
  const scope = effectScope()
  t.after(() => scope.stop())
  const options = ref({ captcha: true, captchaSiteKey: 'A' })
  const active = ref(true)
  const authorizing = ref(false)
  const state = scope.run(() => useLoginActions(options, {
    signIn: () => assert.fail('unexpected submission'),
    isActive: () => active.value,
    authorizing: () => authorizing.value,
    ...overrides,
  }))
  return { ...state, active, authorizing, options }
}

test('a disabled or replaced challenge discards the previous input before submit', async t => {
  const form = setup(t)
  form.captchaToken.value = 'A'
  form.options.value = { captcha: true, captchaSiteKey: 'B' }
  assert.equal(form.captchaToken.value, '')
  await assert.rejects(form.submitPassword('', '', form.options.value), /人机验证/)
  form.captchaToken.value = 'B'
  form.options.value.captcha = false
  assert.equal(form.captchaToken.value, '')
  assert.equal(form.signingIn.value, false)
})

test('password actions are exclusive and a failed submission resets the challenge', async t => {
  const done = Promise.withResolvers()
  const form = setup(t, { signIn: () => done.promise })
  form.captchaToken.value = 'A'
  const first = form.submitPassword('', '', form.options.value)
  assert.equal(form.signingIn.value, true)
  await assert.rejects(form.submitPassword('', '', form.options.value), /授权/)
  form.openSupport('/support')
  assert.equal(form.formVersion.value, 0)
  done.reject(Error('cancelled'))
  await assert.rejects(first, /cancelled/)
  assert.equal(form.signingIn.value, false)
  assert.equal(form.captchaToken.value, '')
  assert.equal(form.captchaResetVersion.value, 1)
})

test('support navigation clears the unfinished form exactly once and unlocks on failure', t => {
  const saved = globalThis.uni
  t.after(() => {
    if (saved === undefined) delete globalThis.uni
    else globalThis.uni = saved
  })
  const calls = []
  globalThis.uni = { navigateTo: config => calls.push(config) }
  let cancelled = 0
  const form = setup(t, { beforeAction: () => cancelled++ })
  form.authorizing.value = true
  form.openSupport('/support')
  assert.equal(calls.length, 0)
  form.authorizing.value = false
  form.captchaToken.value = 'A'
  form.openSupport('/support')
  form.openSupport('/support')
  assert.equal(calls.length, 1)
  assert.equal(cancelled, 1)
  assert.equal(form.captchaToken.value, '')
  assert.equal(form.formVersion.value, 1)
  assert.equal(form.captchaResetVersion.value, 1)
  assert.equal(form.openingSupport.value, true)
  calls[0].fail()
  calls[0].complete()
  assert.match(form.callbackError.value, /未打开/)
  assert.equal(form.supportBusy.value, false)
  globalThis.uni.navigateTo = () => { throw Error('unavailable') }
  form.openSupport('/support')
  assert.equal(form.supportBusy.value, false)
  assert.equal(form.formVersion.value, 2)
  form.active.value = false
  form.openSupport('/support')
  assert.equal(form.formVersion.value, 2)
})

test('a late policy callback cannot replace the policy of a closed form', async t => {
  let policyChanged
  const form = setup(t, {
    signIn: async (_, __, attempt) => { policyChanged = attempt.onPolicy },
  })
  form.captchaToken.value = 'A'
  await form.submitPassword('', '', form.options.value)
  form.active.value = false
  policyChanged({ captcha: false })
  assert.equal(form.options.value.captcha, true)
  await assert.rejects(form.submitPassword('', '', form.options.value), /取消/)
})
