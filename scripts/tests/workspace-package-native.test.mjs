import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { collectWorkspaceExport, workspacePlatform, packageInput, packageQueries, selectPackage } from '../workspace-package.mjs'

const plan = { version: 1, targets: { android: ['tms-driver', 'fms'], harmony: ['hr'], ios: ['tms'] } }
const definitions = ['hr', 'fms'].map(code => ({ code, features: [{ name: code }] }))

test('Harmony preserves only its public opt-in OAuth settings and honors an explicit empty channel list', t => {
  const folder = mkdtempSync(join(tmpdir(), 'workspace-settings-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const file = join(folder, 'workspace.json')
  const env = join(folder, '.env')
  const redirect = 'VITE_WORKSPACE_HARMONY_OAUTH_REDIRECT_URL'
  const channels = 'VITE_WORKSPACE_HARMONY_OAUTH_CHANNELS'
  for (const name of [redirect, channels]) {
    const value = process.env[name]
    delete process.env[name]
    t.after(() => {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    })
  }
  writeFileSync(file, JSON.stringify(plan))
  writeFileSync(env, ['VITE_WORKSPACE_API_URL=https://fixture.invalid', 'VITE_WORKSPACE_API_PUBLIC_KEY=sb_publishable_example',
    redirect + '=com.example.workspace://auth/callback', channels + '=huawei, wecom', 'VITE_OTHER=ignore'].join('\n'))
  const input = target => packageInput(['--package', target, file], env)
  assert.deepEqual(input('harmony').oauth, { [redirect]: 'com.example.workspace://auth/callback', [channels]: 'huawei,wecom' })
  assert.equal(input('android').oauth, undefined)
  process.env[channels] = ''
  assert.equal(input('harmony').oauth[channels], '')
  process.env[redirect] = 'https://other.example/callback'
  assert.throws(() => input('harmony'), /回调地址/)
})

function fixture(t, target) {
  const app = mkdtempSync(join(tmpdir(), 'workspace-export-'))
  t.after(() => rmSync(app, { recursive: true, force: true }))
  const pack = { ...selectPackage(plan, target), key: 'sb_publishable_fixture', api: 'https://fixture.invalid' }
  const platform = workspacePlatform(pack)
  const parent = join(app, 'dist/uni-app-x')
  const project = join(parent, 'project-sample')
  const directory = join(project, 'unpackage/dist/build', platform)
  const dist = join(app, 'resources')
  const receipt = {
    project, directory, platform, compiler: { mode: 'Vapor' }, views: { target: 'bytecode', bundles: 2 },
    nativePlugins: ['mobile-pro-links', target === 'android' ? 'mobile-pro-glass' : 'mobile-pro-harmony'],
    deviceVerified: false
  }
  mkdirSync(join(app, 'src/assets/directory'), { recursive: true })
  writeFileSync(join(app, 'src/assets/directory/workspace-directory-queries.json'), JSON.stringify(packageQueries(definitions, pack.queries)))
  mkdirSync(join(directory, 'bytes'), { recursive: true })
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify({ 'uni-app-x': { vapor: true } }))
  writeFileSync(join(directory, 'app-service.js'), 'fixture')
  writeFileSync(join(directory, 'app-config.js'), '["pages/home/index", "pages/tools/Query"]')
  const collect = (overrides, android) => {
    writeFileSync(join(parent, platform + '-last-build.json'), JSON.stringify({ ...receipt, ...overrides }))
    collectWorkspaceExport(app, dist, pack, android)
  }
  return { dist, directory, collect }
}

test('the optional Android Studio host is staged from the same workspace before resources move', t => {
  const { collect, dist, directory } = fixture(t, 'android')
  collect({}, {
    sdk: 'test-sdk',
    stageAndroid(app, report, host, sdk) {
      assert.equal(host, join(dist, 'host'))
      assert.equal(dist, join(app, 'resources'))
      assert.equal(sdk, 'test-sdk')
      assert.equal(report.directory, directory)
      assert.equal(readFileSync(join(directory, 'app-service.js'), 'utf8'), 'fixture')
      return { renderer: 'Vapor', bundle: 'com.artsi.workspace.debug' }
    }
  })
  const result = JSON.parse(readFileSync(join(dist, 'workspace-package.json'), 'utf8'))
  assert.equal(result.host.directory, 'host')
  assert.equal(result.host.bundle, 'com.artsi.workspace.debug')
  assert.equal(result.assembled, false)
})

test('Pages and the iOS shell keep their web workflow', () => {
  assert.equal(workspacePlatform(), undefined)
  assert.equal(workspacePlatform(selectPackage(plan, 'ios')), undefined)
})

for (const target of ['android', 'harmony']) {
  test(target + ' exports the selected query modules without claiming embedded clients or a signed app', t => {
    const { dist, collect } = fixture(t, target)
    collect()
    const json = readFileSync(join(dist, 'workspace-package.json'), 'utf8')
    const manifest = JSON.parse(json)
    assert.doesNotMatch(json, /sb_publishable|fixture\.invalid/)
    assert.equal(manifest.directory, 'app-' + target)
    assert.equal(readFileSync(join(dist, manifest.directory, 'app-service.js'), 'utf8'), 'fixture')
    assert.deepEqual(manifest.queries, target === 'android' ? ['fms'] : ['hr'])
    assert.deepEqual(manifest.clients, [])
    assert.deepEqual(manifest.unbundledClients, target === 'android' ? ['tms-driver'] : [])
    assert.equal(manifest.assembled, false)
    assert.equal(manifest.host, undefined)
    assert.equal(manifest.deviceVerified, false)
  })
  test(target + ' rejects a stale or incomplete export', t => {
    const { directory, collect } = fixture(t, target)
    for (const bad of [{ directory: tmpdir() }, { platform: 'h5' }, { compiler: { mode: 'classic' } },
      { nativePlugins: [] }, { views: { target: 'bytecode', bundles: 0 } }, { deviceVerified: true }]) {
      assert.throws(() => collect(bad))
    }
    writeFileSync(join(directory, 'app-config.js'), '["pages/home/index"]')
    assert.throws(() => collect(), /查询模块/)
  })
}
