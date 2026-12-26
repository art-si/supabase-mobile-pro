import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import { enabledPermission } from '../../packages/mobile-core/src/permission-metadata.ts'
import * as errors from '../../packages/mobile-core/src/supabase-errors.ts'
import * as messages from '../../packages/mobile-core/src/user-facing-error.ts'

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

// Exercise the real consumer parsers when their submodules are present.
function client(app, replies) {
  const dependencies = {
    vue, '@mobile-core/supabase-errors': errors, '@mobile-core/user-facing-error': messages,
    '@mobile-core/permission-metadata': { enabledPermission },
    '@mobile-core/application-directory': { directoryRequest: () => ({}), parseApplicationDirectory: rows => rows },
    '@mobile-core/appearance-preference': { connectAppearanceAccount() {} },
    '@mobile-core/web-dictionary': {},
    '@mobile-core/json-request': { requestJson(options) {
      const endpoint = new URL(options.url).pathname.split('/').at(-1)
      assert.ok(Object.hasOwn(replies, endpoint), 'Unexpected call to ' + endpoint)
      Promise.resolve(replies[endpoint]).then(data => options.success({ statusCode: 200, data }))
    } },
  }
  function load(path) {
    const file = new URL('../../modules/supabase-mobile-' + app + '/src/' + path + '.ts', import.meta.url)
    const source = readFileSync(file, 'utf8').replaceAll('import.meta.env.', 'env.')
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    })
    const exports = {}
    Function('exports', 'require', 'env', outputText)(exports, key => dependencies[key], {
      VITE_PLATFORM_API_URL: 'https://test.invalid', VITE_PLATFORM_API_PUBLIC_KEY: 'sb_publishable_fixture',
    })
    return exports
  }
  if (app === 'tms') dependencies['./catalog'] = load('catalog')
  return load(app === 'tms' ? 'service' : 'domain/fleet')
}

for (const app of ['tms', 'vms']) {
  const installed = existsSync(new URL('../../modules/supabase-mobile-' + app + '/src/main.ts', import.meta.url))
  test(app + ' filters disabled grants, validates data and ignores superseded logins', { skip: !installed }, async () => {
    const tms = app === 'tms'
    const menu = { type: 'menu', path: tms ? '/tms/order-open' : '/vms/certificate-center' }
    const button = { type: 'button', name: tms ? 'TmsOrderOpen:Create' : 'CertificateCenter:View' }
    const replies = {
      check_user_status: { allowed: true }, get_accessible_applications: [{ code: app }],
      get_menus_for_current_applications: { [app]: [
        { type: 'menu', path: tms ? '/tms/order-list' : '/vms/vehicle-archive-manage' }, menu,
      ] },
      get_current_user_button_permissions: [button],
    }
    const service = client(app, replies)
    const action = tms ? service.canCreateOrder : service.canViewCertificates
    await service.acceptWorkspaceToken('first')
    assert.equal(action.value, true)
    button.meta = { is_enable: false, isEnable: true }
    await service.acceptWorkspaceToken('second')
    assert.equal(action.value, false)
    delete button.meta
    menu.meta = { isEnable: '0' }
    await service.acceptWorkspaceToken('third')
    assert.equal(action.value, false)
    const explain = tms ? service.explain : service.message
    assert.doesNotMatch(explain(new Error('internal diagnostic')), /diagnostic/)
    assert.equal(explain(new messages.UserFacingError('请重新登录')), '请重新登录')
    await assert.rejects(tms ? service.list('orders', NaN, '', '') : service.list('vehicle', '', 0), /页码/)
    if (!tms) {
      replies.vms_get_vehicle_archive_secure = { id: 'other' }
      await assert.rejects(service.detail('vehicle', 'wanted'), /档案已变更/)
    }
    // Workspace can issue the same bearer again after the operator has lost a grant.
    const previous = Promise.withResolvers()
    const endpoint = tms ? 'get_accessible_applications' : 'vms_get_vehicle_archive_secure'
    const original = replies[endpoint]
    replies[endpoint] = previous.promise
    const stale = tms ? service.loadApplications() : service.detail('vehicle', 'wanted')
    replies[endpoint] = original
    delete menu.meta
    replies.get_menus_for_current_applications[app] = [menu]
    await service.acceptWorkspaceToken('third')
    previous.resolve(tms ? [{ code: 'old' }] : { id: 'wanted' })
    await assert.rejects(stale, /会话已变更/)
    assert.equal(service.signedIn.value, true)
    const pending = Promise.withResolvers()
    replies.token = pending.promise
    const login = tms ? service.login : service.authenticate
    const attempt = login('test@example.invalid', 'fixture')
    await new Promise(resolve => setImmediate(resolve))
    if (tms) service.signOut()
    else service.endSession()
    pending.resolve({ access_token: 'obsolete' })
    await assert.rejects(attempt, /会话已变更/)
    assert.equal(service.signedIn.value, false)
  })
}
