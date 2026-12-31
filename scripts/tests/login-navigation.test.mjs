import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resetInlineLoginScroll, returnFromRecovery, showLinkedAccount } from '../../packages/mobile-core/src/utils/account/login/login-navigation.ts'

test('a new inline login resets the document, but returning from recovery preserves it', () => {
  const calls = []
  globalThis.window = { scrollTo(x, y) { calls.push(['scroll', x, y]) } }
  globalThis.getCurrentPages = () => [{ route: 'pages/login/index' }, { route: 'pages/recover/index' }]
  globalThis.uni = { navigateBack() { calls.push(['back']) } }
  try {
    returnFromRecovery(false)
    assert.deepEqual(calls, [['back']])
    resetInlineLoginScroll()
    assert.deepEqual(calls, [['back'], ['scroll', 0, 0]])
  } finally {
    delete globalThis.window
    delete globalThis.getCurrentPages
    delete globalThis.uni
  }
})

test('the app selects the destination after linking and confirms only a successful relaunch', () => {
  const calls = []
  globalThis.uni = {
    reLaunch(options) { calls.push(options) },
    showToast(options) { calls.push(options) },
  }
  try {
    showLinkedAccount('账号', '/pages/account/Methods')
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/pages/account/Methods')
    calls[0].success()
    assert.deepEqual(calls[1], { title: '账号已绑定', icon: 'none' })
  } finally {
    delete globalThis.uni
  }
})
