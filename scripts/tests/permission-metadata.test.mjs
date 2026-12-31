import assert from 'node:assert/strict'
import test from 'node:test'
import { enabledPermission } from '../../packages/mobile-core/src/utils/data/permission-metadata.ts'

test('legacy metadata and both spellings of enabled grant flags are supported', () => {
  for (const meta of [undefined, null, {}, { authMark: 'Entry:View' }]) {
    assert.equal(enabledPermission(meta), true)
  }
  for (const flag of [true, 'true', 1, '1', null, undefined]) {
    assert.equal(enabledPermission({ is_enable: flag, isEnable: flag }), true)
  }
})

test('malformed metadata and disabled or conflicting grant flags cannot enable an action', () => {
  for (const meta of [true, 1, 'enabled', '', [], [{}]]) assert.equal(enabledPermission(meta), false)
  for (const flag of [false, 'false', 0, '0', '', 'TRUE', 'true ', [], {}, -1]) {
    assert.equal(enabledPermission({ is_enable: flag, isEnable: true }), false)
    assert.equal(enabledPermission({ is_enable: '1', isEnable: flag }), false)
  }
})
