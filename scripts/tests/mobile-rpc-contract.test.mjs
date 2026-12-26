import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { ApiRequestError, getUserFacingErrorMessage } from '../../packages/mobile-core/src/supabase-errors.ts'
import { UserFacingError } from '../../packages/mobile-core/src/user-facing-error.ts'
import { accountDeleteReason } from '../../modules/supabase-mobile-platform/src/platform-delete-dependencies.ts'

test('diagnostic copy cannot select a permission, session or dependency outcome', () => {
  for (const message of ['账号未绑定', 'token expired', '状态不允许', '敏感字段']) {
    const failure = new ApiRequestError({ code: 'UNKNOWN', message }, undefined, 400)
    assert.equal(getUserFacingErrorMessage(failure, '操作未完成'), '操作未完成')
    assert.equal(getUserFacingErrorMessage({ message }, '操作未完成'), '操作未完成')
    assert.equal(getUserFacingErrorMessage(new Error(message), '操作未完成'), '操作未完成')
    assert.equal(getUserFacingErrorMessage(new UserFacingError(message)), message)
    assert.equal(accountDeleteReason(message), undefined)
  }
  assert.equal(accountDeleteReason('constructor'), undefined)
  assert.equal(accountDeleteReason('organization_reference'), 'organization')
  assert.equal(accountDeleteReason('business_reference'), 'business')
  assert.equal(accountDeleteReason('roles'), 'roles')
})

test('shipper edge distinguishes permissions, binding, read-only access and conflicts', async () => {
  const source = readFileSync(new URL('../../modules/supabase-mobile-tms-shipper/supabase/functions/tms-shipper/index.ts', import.meta.url), 'utf8')
  let handler, result
  const id = crypto.randomUUID()
  const claims = Buffer.from(JSON.stringify({ sub: id, session_id: crypto.randomUUID() })).toString('base64url')
  runInNewContext(stripTypeScriptTypes(source), {
    Deno: { serve: callback => { handler = callback }, env: { get: () => 'https://fixture.invalid' } },
    Response, atob, fetch: async url => url.endsWith('/user') ? Response.json({ id })
      : url.endsWith('/mobile_account_session_active') ? Response.json(true) : result
  })
  for (const [code, status, expected = code] of [
    ['SHIPPER_READ_ONLY', 403], ['SHIPPER_NOT_BOUND', 403], ['42501', 403, 'PERMISSION_DENIED'],
    ['SHIPPER_REQUEST_USED', 409], ['SHIPPER_ORDER_NOT_FOUND', 404], ['22P02', 400, 'SHIPPER_ORDER_INPUT'],
    ['UNKNOWN', 400, 'SHIPPER_UNAVAILABLE']
  ]) {
    result = Response.json({ code, message: 'SHIPPER_NOT_BOUND' }, { status })
    const response = await handler(new Request('https://fixture.invalid', {
      method: 'POST', headers: { Authorization: 'Bearer test.' + claims + '.test' },
      body: JSON.stringify({ action: 'profile', params: {} })
    }))
    assert.deepEqual(await response.json(), { code: expected })
    assert.equal(response.status, expected === 'SHIPPER_UNAVAILABLE' ? 503 : status)
  }
})
