import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import test from 'node:test'
import { androidIdentity, androidManifest } from '../android/manifest.mjs'
import { androidSigningCertificate, stageAndroid } from '../android/vapor.mjs'
import { android } from '../android.mjs'

const root = resolve(import.meta.dirname, '../..')
const json = file => JSON.parse(readFileSync(file, 'utf8'))
const manifest = { name: 'Example', version: { name: '1.2.3', code: 14 } }

test('APK verification reads Build Tools 36 and 37 output and requires a single signer', () => {
  const digest = 'ab'.repeat(32)
  const single = 'Number of signers: 1\r\n'
  for (const label of ['Signer #1', 'V2 Signer:']) {
    const line = label + ' certificate SHA-256 digest: ' + digest
    assert.equal(androidSigningCertificate(single + line + '\r\n' + label + ' public key SHA-256 digest: ' + digest), digest)
    for (const invalid of [line, 'Number of signers: 2\n' + line, single + line.slice(0, -1),
      single + line + '\n' + line, single + line.replace(label, 'Signer #2')])
      assert.throws(() => androidSigningCertificate(invalid), /one verified APK signing certificate/)
  }
})

test('Android creates separate local identities without accepting missing or malformed packages', () => {
  const profile = { bundle: 'dev.mobile.example.debug' }
  const first = androidIdentity(profile, manifest)
  assert.equal(first.localId, true)
  assert.notEqual(first.appId, androidIdentity({ bundle: 'dev.other' }, manifest).appId)
  assert.equal(androidIdentity(profile, { ...manifest, id: '__UNI__LOCAL_A123' }).appId, '__UNI__LOCAL_A123')
  for (const bundle of [undefined, '', 'org.demo/unsafe', 'org..demo', 'org.3', 'org.demo"'])
    assert.throws(() => androidIdentity({ bundle }, manifest))
  assert.throws(() => androidIdentity({ ...profile, icon: 'src/static/../hidden.png' }, manifest))
  assert.throws(() => androidIdentity({ ...profile, location: 'false' }, manifest))
  const xml = androidManifest(first)
  assert.match(xml, /ACCESS_FINE_LOCATION" tools:node="remove"/)
  assert.doesNotMatch(xml, /capacitor|android:scheme|amap\.api/i)
  assert.throws(() => androidManifest(first, 'unexpected map'))
})

test('Android host rejects Note, alternate renderers, incorrect platform and incomplete exports', async () => {
  await assert.rejects(android(['build', 'note']), /Note/)
  const report = { compiler: { mode: 'Vapor' }, platform: 'app-android', nativePlugins: ['mobile-pro-glass'] }
  for (const patch of [{ platform: 'app-harmony' }, { compiler: { mode: 'VDOM' } },
    { nativePlugins: [] }, { nativePlugins: ['mobile-pro-glass', 'foreign'] }]) {
    assert.throws(() => stageAndroid(root, { ...report, ...patch }), /Vapor/)
  }
})

test('native targets cannot be reached through an implicit or explicit Capacitor command', () => {
  for (const args of [['sync'], ['add', 'android'], ['sync', 'ios'], ['open', 'harmony']]) {
    const result = spawnSync(process.execPath, [join(root, 'scripts/mobile-cli.mjs'), 'cap', ...args],
      { encoding: 'utf8', cwd: root, windowsHide: true })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /Vapor/)
  }
})

test('every checked out managed app has both Vapor targets and a distinct Android profile', t => {
  const bundles = new Set()
  for (const code of ['workspace', 'platform', 'tms-driver', 'tms-shipper', 'fishing', 'hr', 'wms', 'vms',
    'fms', 'mdm', 'tms', 'pmis', 'scm', 'mes', 'smis']) {
    const cwd = join(root, 'modules/supabase-mobile-' + code)
    if (!existsSync(join(cwd, 'package.json'))) { t.diagnostic('Not checked out: ' + code); continue }
    const { scripts } = json(join(cwd, 'package.json'))
    const config = json(join(cwd, 'mobile-x.json'))
    assert.equal(config.manifest['uni-app-x'].vapor, true, code)
    for (const target of ['android', 'harmony']) {
      assert.ok(config.platforms.includes('app-' + target), code)
      const command = 'mobile-pro x build app-' + target
      const withMap = code === 'fishing' && target === 'android'
      assert.equal(scripts['build:x:app-' + target], withMap ? 'node scripts/build-android.mjs' : command)
      for (const prefix of ['build:', 'build:native:']) {
        const recipe = scripts[prefix + target]
        assert.ok(recipe === command || recipe === 'pnpm build:x:app-' + target, code + ' ' + recipe)
      }
    }
    const identity = androidIdentity(config.androidDebug, manifest)
    assert.ok(!bundles.has(identity.bundle), code)
    bundles.add(identity.bundle)
    if (identity.icon) assert.ok(existsSync(join(cwd, identity.icon)), code)
    if (code === 'fishing') {
      assert.ok(config.platforms.includes('app-ios'))
      assert.equal(scripts['build:x:app-ios'], 'mobile-pro x build app-ios')
    }
    for (const recipe of Object.values(scripts)) assert.doesNotMatch(recipe, /\bmobile-pro cap\b/, code)
  }
})
