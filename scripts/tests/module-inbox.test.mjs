import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { androidIdentity, androidManifest } from '../android/manifest.mjs'
import { glassScript } from './glass-platform.mjs'

const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8')
const app = (name, p) => read('modules/supabase-mobile-' + name + '/' + p)
const core = coreSource
const script = s => stripTypeScriptTypes(s.replace(/^import .*$/gm, '').replace(/^export /gm, ''))
const inbox = script(core('module-inbox.ts'))
const clock = 1800000000000
function device(extra = '', context = {}) {
  let now = clock
  let appScheme = ''
  return {
    launch: url => { appScheme = url },
    advance: ms => { now += ms },
    ...runInNewContext(inbox + '\n' + extra, {
      Date: { now: () => now }, uni: { getEnterOptionsSync: () => ({ appScheme }) }, ...context
    })
  }
}

test('a pending module route survives login and is consumed once, including repeated onShow', () => {
  const d = device('createModuleInbox(({key}) => "/pages/demo/index?key="+key)')
  const uri = 'mobilepro://module/staff/alpha/task1/' + clock
  d.launch(uri)
  d.receive()
  d.advance(72000)
  d.launch('app://auth/callback')
  d.receive()
  d.launch(uri)
  d.receive()
  assert.equal(d.take(), '/pages/demo/index?key=task1')
  d.receive()
  assert.equal(d.take(), '')
  d.launch('mobilepro://module/query/alpha/item/' + (clock + 72000))
  d.receive()
  d.advance(301000)
  assert.equal(d.take(), '')
})

test('a request cannot supply a destination, extra parameters or an expired timestamp', () => {
  let calls = 0
  const d = device('createModuleInbox(resolve)', { resolve() { calls++; return 'https://example.org' } })
  const uri = 'mobilepro://module/query/alpha/item/'
  for (const s of [uri + (clock - 60001), uri + (clock + 10), uri + clock + '?next=other',
    uri + clock + '#fragment', uri.replace('/item/', '/a%2Fb/') + clock, uri.replace('query', 'auth') + clock]) {
    d.launch(s)
    d.receive()
    assert.equal(d.take(), '')
  }
  assert.equal(calls, 0)
  d.launch(uri + clock)
  d.receive()
  assert.equal(calls, 1)
  assert.equal(d.take(), '')
})

test('all 14 finance queries map to the receiving directory by label and only when available', () => {
  const definitions = JSON.parse(app('workspace', 'src/assets/directory/workspace-directory-queries.json'))
  const source = JSON.parse(app('fms', 'src/config/module.json')).features
  assert.equal(source.length, 14)
  const spec = definitions.find(row => row.code === 'fms')
  spec.features.reverse()
  const deviceCode = script(app('workspace', 'src/utils/navigation/native-directory-entry.ts'))
  const d = device(deviceCode + '\n;({ ...directoryInbox, moduleUri, moduleFeatureKey, hasEmployeeEntry })', {
    queryFor: code => code === 'fms' && spec, publishedClientUrl: () => 'https://example.org/shipper/'
  })
  function route(key, source = 'fms', kind = 'query') {
    d.advance(5)
    d.launch(d.moduleUri({ kind, source, key }))
    d.receive()
    return d.take()
  }
  for (const feature of source) {
    assert.equal(route(d.moduleFeatureKey(feature.name)), '/pages/tools/Query?id=fms&view=list&feature=' + encodeURIComponent(feature.name))
  }
  assert.equal(route('home'), '/pages/tools/Query?id=fms')
  assert.equal(route('home', 'other'), '')
  assert.equal(route('home', 'fms', 'staff'), '')
  assert.equal(route('unknown'), '')
  spec.features.length = 0
  assert.equal(route('home'), '')
  const employee = { code: 'tms-shipper', visible: true, available: true, url: 'https://example.org/shipper/' }
  assert.equal(d.hasEmployeeEntry(employee), true)
  for (const patch of [{ visible: false }, { available: false }, { url: 'https://other.invalid/' }, { appId: 'wx' },
    { trustedOrigin: 'https://other.invalid' }, { workspace: { 'tms-shipper': null } },
    { workspace: { 'tms-shipper': { status: 'active', login: 'separate', mode: 'builtin' } } }])
    assert.equal(d.hasEmployeeEntry({ ...employee, ...patch }), false)
})

test('a launcher with no links has no proxy, and a module-only receiver uses the Vapor proxy', () => {
  const appId = '__UNI__EXAMPLE'
  const plain = androidManifest({ appId })
  assert.doesNotMatch(plain, /UniLaunchProxyActivity|launchMode|android:scheme=/)
  const moduleOnly = androidManifest({ appId, moduleEntry:'staff' })
  assert.doesNotMatch(moduleOnly, /launchMode|android:host="auth"/)
  assert.match(moduleOnly, /UniLaunchProxyActivity[\s\S]*android:pathPrefix="\/staff\/"/)
})

test('only the designated route is registered alongside the unchanged OAuth callback', () => {
  const manifest = { name: 'Test', version: { name: '1.2.3', code: 4 } }
  for (const [appName, kind] of [['workspace', 'query'], ['tms-shipper', 'staff']]) {
    const config = JSON.parse(app(appName, 'mobile-x.json'))
    const identity = androidIdentity(config.androidDebug, manifest)
    assert.equal(identity.moduleEntry, kind)
    const xml = androidManifest(identity)
    assert.ok(xml.includes('android:host="auth" android:path="/callback"'))
    assert.ok(xml.includes('android:host="module" android:pathPrefix="/' + kind + '/"'))
    assert.equal(xml.match(/android:scheme="mobilepro"/g).length, 1)
    const proxy = xml.split('io.dcloud.uniappxv.UniLaunchProxyActivity')[1]
    assert.match(proxy, /android:host="auth"/)
    assert.match(proxy, /android:host="module"/)
    assert.doesNotMatch(proxy, /android\.intent\.action\.MAIN/)
    const harmony = app(appName, 'harmony-configs/entry/src/main/module.json5')
    assert.ok(harmony.includes('"host": "module", "pathStartWith": "' + kind + '/"'))
    assert.ok(harmony.includes('"host": "auth", "path": "callback"'))
  }
  assert.throws(() => androidIdentity({ bundle: 'example.app', moduleEntry: '*' }, manifest))
})

for (const os of ['APP_ANDROID', 'APP_HARMONY']) {
  test(os + ' sends one explicit module request and stays in the app on launch failure', async () => {
    const attempts = [], notices = []
    const d = device(script(glassScript(core('module-link.ts'), os)) + '\n;({ openInstalledModule })', {
      openModuleLink: async (pkg, uri) => { attempts.push([pkg, uri]); return false },
      uni: { showToast: value => notices.push(value.title) }
    })
    const request = { kind: 'staff', source: 'alpha', key: 'entry' }
    const target = { android: 'example.android', harmony: 'example.harmony', name: '目标应用' }
    await Promise.all([d.openInstalledModule(target, request), d.openInstalledModule(target, request)])
    assert.deepEqual(attempts, [[os === 'APP_ANDROID' ? target.android : target.harmony,
      'mobilepro://module/staff/alpha/entry/' + clock]])
    assert.deepEqual(notices, ['请安装或更新目标应用'])
    for (const name of ['vms', 'tms', 'fms']) {
      const source = app(name, 'src/pages/home/index.vue').split('</script>')[0]
      const emitted = glassScript(source, os)
      assert.match(emitted, /openInstalledModule\(employeeApp/)
      assert.doesNotMatch(emitted, /openWorkspacePage|window\.parent|window\.location|github\.io/)
      const web = glassScript(source, 'H5')
      assert.match(web, /import \{[^}]*\bopenWorkspacePage\b[^}]*\} from ['"]@mobile-core\/application-navigation['"]/)
      assert.match(web, /openWorkspacePage\(/)
      assert.doesNotMatch(web, /openInstalledModule/)
    }
  })
}
