import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { linkActivity } from '../android/manifest.mjs'

const plugin = new URL('../../packages/mobile-core/uni_modules/mobile-pro-links/utssdk/', import.meta.url)
const read = name => readFileSync(new URL(name, plugin), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '')
const bundle = 'org.example.target'
const staff = 'mobilepro://module/staff/alpha/job12/1234567890123'
const query = 'mobilepro://module/query/beta/listB/1234567890124'

class Intent {
  static ACTION_VIEW = 'android.intent.action.VIEW'
  constructor(action, parsed) { Object.assign(this, { action, uri: parsed.value }) }
  setClassName(name, component) { Object.assign(this, { bundle: name, component }) }
}

for (const platform of ['app-android', 'app-harmony']) {
  const script = stripTypeScriptTypes(read('link-policy.uts') + '\n' + read(platform + '/index.uts'))
  function host(status = 'ready') {
    const calls = []
    function start(request) {
      calls.push({ ...request })
      if (status === 'rejected') throw Error('Destination unavailable')
    }
    const api = runInNewContext(script + '\n;({ openModuleLink, openDeviceLink })', {
      Intent,
      Uri: { parse: value => ({ value, getScheme: () => value.split(':')[0] }) },
      UTSAndroid: { getUniActivity: () => status === 'missing' ? null : { startActivity: start } },
      UTSHarmony: { getUIAbilityContext: () => status === 'missing' ? null : {
        startAbility: async want => start(want),
        openLink: url => calls.push({ browser: url })
      } }
    })
    return { ...api, calls }
  }

  test(platform + ' targets only the selected bundle and preserves each module URI', async () => {
    const app = host()
    for (const uri of [staff, query, staff.replace(/3$/, '5')]) {
      assert.equal(await app.openModuleLink(bundle, uri), true)
      assert.deepEqual(app.calls.shift(), platform === 'app-android'
        ? { action: Intent.ACTION_VIEW, bundle, component: linkActivity, uri }
        : { action: 'ohos.want.action.viewData', bundleName: bundle, uri })
      assert.equal(await app.openDeviceLink(uri), false)
      assert.equal(app.calls.length, 0)
    }
    const site = 'https://example.org/'
    assert.equal(await app.openDeviceLink(site), true)
    assert.deepEqual(app.calls, platform === 'app-android'
      ? [{ action: Intent.ACTION_VIEW, uri: site }]
      : [{ browser: site }])
  })

  test(platform + ' rejects missing packages and noncanonical routes before dispatch', async () => {
    const app = host()
    for (const name of ['', ' ', 'org', 'org..example', '.example', 'org.*', 'org.example/', bundle + '\n']) {
      assert.equal(await app.openModuleLink(name, staff), false, name)
    }
    for (const uri of [
      '', 'https://module/staff/alpha/job/1', 'mobilepro://auth/callback',
      'mobilepro://module/other/alpha/job/1', 'mobilepro://module/staff/Alpha/job/1',
      'mobilepro://module/query/alpha/job-1/1', 'mobilepro://module/query/alpha/job/1.0',
      'mobilepro://module/query/alpha/job/', 'mobilepro://module/query/a%2Fb/job/1',
      ' ' + staff, staff + '\n', staff + '/more', staff + '?user=1', staff + '#x'
    ]) assert.equal(await app.openModuleLink(bundle, uri), false, uri)
    assert.equal(app.calls.length, 0)
  })

  test(platform + ' does not retry through a browser or chooser when launch fails', async () => {
    for (const state of ['missing', 'rejected']) {
      const app = host(state)
      assert.equal(await app.openModuleLink(bundle, staff), false)
      assert.equal(app.calls.length, state === 'missing' ? 0 : 1)
      if (app.calls.length) assert.equal(app.calls[0].uri, staff)
    }
  })
}
