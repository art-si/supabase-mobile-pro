import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope } from 'vue'
import { usePasswordRecoveryForm } from '../../packages/mobile-core/src/composables/forms/password-recovery-form.ts'

function recovery(t) {
  const scope = effectScope()
  t.after(() => scope.stop())
  const form = scope.run(() => usePasswordRecoveryForm({ canSend: () => true }))
  return { ...form, scope }
}

test('the recovery form and its title always agree on the visible step', t => {
  const form = recovery(t)
  const step = () => [form.showForm.value, form.screenTitle.value]
  assert.deepEqual(step(), [true, '找回密码'])
  form.sent.value = true
  assert.deepEqual(step(), [false, '请查收邮件'])
  form.sent.value = false
  assert.deepEqual(step(), [true, '找回密码'])
  form.mode.value = 'reset'
  assert.deepEqual(step(), [true, '设置新密码'])
  form.complete.value = true
  assert.deepEqual(step(), [false, '密码已重置'])
})

test('expired recovery links reopen the form without sending a message or losing the error', t => {
  const form = recovery(t)
  form.sent.value = true
  form.beginReset({ token: '', error: '链接已失效' })
  assert.equal(form.enteredViaReset.value, true)
  assert.equal(form.showForm.value, true)
  assert.equal(form.mode.value, 'send')
  assert.equal(form.errorText.value, '链接已失效')
  assert.equal(form.rulesBusy.value, false)
})

test('field feedback clears on edit and cannot move focus after the form closes', async t => {
  const form = recovery(t)
  const empty = { email: '', password: '', confirmation: '' }
  await form.submit(empty)
  assert.equal(form.invalid.value, 'email')
  assert.ok(form.errorText.value)
  form.clearError()
  assert.equal(form.invalid.value, undefined)
  assert.equal(form.errorText.value, '')
  const pending = form.submit(empty)
  form.scope.stop()
  await pending
  assert.equal(form.invalid.value, undefined)
})
