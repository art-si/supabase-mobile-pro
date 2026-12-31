import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { mobileCoreFiles, mobileCoreRoot } from '../mobile-core-source.mjs'
import { prepareMobileIcons } from '../mobile-core-sync.mjs'
import { completeHarmonyAssets, completeNativeAssets } from '../mobile-x.mjs'

function fixture(t) {
  const project = mkdtempSync(join(tmpdir(), 'harmony-static-'))
  const out = join(project, 'unpackage/dist/build/app-harmony')
  t.after(() => rmSync(project, { recursive: true, force: true }))
  const add = (base, file, data = file) => {
    const path = join(base, 'static', file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, data)
  }
  return { project, out, add }
}

test('only selected icon groups and their license reach the runtime directory', t => {
  const { project, out, add } = fixture(t)
  const icons = join(project, 'static/mobile-core')
  assert.ok([...mobileCoreFiles().keys()].every(id => !id.startsWith('static/')))
  prepareMobileIcons(project)
  assert.ok(!existsSync(icons))
  for (const invalid of ['auth-icons', ['../fonts'], ['brand'], [null]]) {
    assert.throws(() => prepareMobileIcons(project, invalid), /sharedIcons/)
  }
  add(project, 'brand/logo.png')
  prepareMobileIcons(project, ['auth-icons'])
  const auth = 'auth-icons/github-fill.png'
  const app = 'app-icons/forest/apps-2-line.png'
  const license = 'RemixIcon-LICENSE.txt'
  for (const file of [auth, license]) {
    assert.deepEqual(readFileSync(join(icons, file)), readFileSync(join(mobileCoreRoot, 'static', file)))
  }
  assert.ok(!existsSync(join(icons, app)))
  prepareMobileIcons(project, ['app-icons', 'auth-icons'])
  completeNativeAssets(project, out)
  for (const file of [auth, app, license]) {
    assert.deepEqual(readFileSync(join(out, 'static/mobile-core', file)), readFileSync(join(icons, file)))
  }
  prepareMobileIcons(project, ['app-icons'])
  assert.ok(!existsSync(join(icons, auth)))
  prepareMobileIcons(project)
  assert.ok(!existsSync(join(icons, app)))
  assert.ok(existsSync(join(project, 'static/brand/logo.png')))
})

test('icon sync never overwrites an unmarked directory', t => {
  const { project, add } = fixture(t)
  add(project, 'mobile-core/other.png')
  assert.throws(() => prepareMobileIcons(project, ['app-icons']), /手动保存/)
  assert.ok(existsSync(join(project, 'static/mobile-core/other.png')))
})

test('restore missing Harmony assets from the generated project, including nested theme icons', t => {
  const { project, out, add } = fixture(t)
  const missing = ['favicon.svg', 'login-atlas.png', 'app-icons/ocean/apps.png', 'auth-icons/logo.svg', 'brand/driver-mark.png',
    'fonts/mobile-pro-icons.ttf', 'fonts/Wot-LICENSE.txt', 'fonts/NotoSansSC-OFL.txt',
    'map/water-pin.png', 'medals/3.png', 'smis-auth-art.svg', 'app/brand/nav-fish-0F6B5B-body.png',
    'web-menu-icons/dark/atlas-01.png', 'business-icons/driver.png', 'web-menu-icons/RemixIcon-LICENSE.txt']
  const excluded = ['debug.svg', 'demo/receipt.png', 'web/brand.png', 'brand/.hidden.png', 'fonts/test.js', 'unrelated/a.jpg',
    'web-menu-icons/notes.txt', 'business-icons/map.json', 'app/other/logo.png', 'app/brand/credentials.json']
  for (const file of [...missing, ...excluded]) add(project, file)
  add(project, 'brand/compiled.png')
  add(out, 'brand/compiled.png', 'compiler version')
  assert.deepEqual(completeHarmonyAssets(project, out).sort(), missing.sort())
  for (const file of missing) assert.equal(readFileSync(join(out, 'static', file), 'utf8'), file)
  for (const file of excluded) assert.ok(!existsSync(join(out, 'static', file)))
  assert.equal(readFileSync(join(out, 'static/brand/compiled.png'), 'utf8'), 'compiler version')
  assert.deepEqual(completeHarmonyAssets(project, out), [])
})

test('a missing static tree is allowed, an empty asset stops packaging', t => {
  const { project, out, add } = fixture(t)
  assert.deepEqual(completeHarmonyAssets(project, out), [])
  add(project, 'brand/app-mark.png')
  assert.deepEqual(completeHarmonyAssets(project, out), ['brand/app-mark.png'])
  add(out, 'brand/app-mark.png', '')
  assert.throws(() => completeHarmonyAssets(project, out), /Invalid native output/)
})

test('restore both Android icon fonts while retaining the compiled login mark', t => {
  const { project, add } = fixture(t)
  const out = join(project, 'unpackage/dist/build/app-android')
  const assets = ['fonts/mobile-pro-icons.ttf', 'fonts/wd-icons.ttf', 'web-menu-icons/atlas-01.png', 'business-icons/shipper.svg',
    'app/brand/nav-fish-0F6B5B-tail.png']
  for (const file of ['favicon.svg', ...assets]) add(project, file)
  add(out, 'favicon.svg', 'compiled')
  assert.deepEqual(completeNativeAssets(project, out).sort(), assets.sort())
  assert.equal(readFileSync(join(out, 'static/favicon.svg'), 'utf8'), 'compiled')
  assert.deepEqual(completeNativeAssets(project, out), [])
})

test('an opted-in profile cannot omit a face in both the project and compiler output', t => {
  const { project, out, add } = fixture(t)
  add(project, 'fonts/mobile-pro-icons.ttf')
  assert.throws(() => completeNativeAssets(project, out, 'android'), /Missing native font: wd-icons.ttf/)
  add(project, 'fonts/wd-icons.ttf')
  assert.throws(() => completeNativeAssets(project, out, 'tms-sc'), /Missing native font: tms-sc-400.ttf/)
  assert.throws(() => completeNativeAssets(project, out, 'harmony'), /Missing native font: pro-sc-400.ttf/)
  assert.equal(completeNativeAssets(project, out, 'android').length, 2)
})

test('a nonempty stale icon or body font blocks a native export', t => {
  const { project, out, add } = fixture(t)
  for (const file of ['mobile-pro-icons.ttf', 'wd-icons.ttf', 'tms-sc-650.ttf', 'pro-sc-400.ttf']) {
    const asset = 'fonts/' + file
    add(project, asset, 'new')
    add(out, asset, 'old')
    assert.throws(() => completeNativeAssets(project, out), /Native font differs/)
    add(out, asset, 'new')
  }
})
