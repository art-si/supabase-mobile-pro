import test from 'node:test'
import assert from 'node:assert/strict'
import { ApiRequestError, getUserFacingErrorMessage } from '../../packages/mobile-core/src/utils/errors/supabase-errors.ts'
import { UserFacingError } from '../../packages/mobile-core/src/utils/errors/user-facing-error.ts'

test('diagnostic copy stays out of public errors unless the caller supplies a user-facing message', () => {
  for (const message of ['账号未绑定', 'token expired', '状态不允许', '敏感字段']) {
    const failure = new ApiRequestError({ code: 'UNKNOWN', message }, undefined, 400)
    assert.equal(getUserFacingErrorMessage(failure, '操作未完成'), '操作未完成')
    assert.equal(getUserFacingErrorMessage({ message }, '操作未完成'), '操作未完成')
    assert.equal(getUserFacingErrorMessage(new Error(message), '操作未完成'), '操作未完成')
    assert.equal(getUserFacingErrorMessage(new UserFacingError(message)), message)
  }
})
