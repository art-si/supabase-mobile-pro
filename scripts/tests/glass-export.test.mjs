import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, readFileSync, readdirSync, rmSync, existsSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { exportLiquidGlass, exportExample } from '../export-liquid-glass.mjs'

const read = p => readFileSync(p, 'utf8')
test('standalone Vapor host imports only relocatable components, local styles and shared assets', t => {
  const temp = mkdtempSync(join(tmpdir(), 'liquid-glass-test-'))
  t.after(() => rmSync(temp, { recursive:true, force:true }))
  const host = join(temp, 'app')
  const { folder, components, files } = exportExample(host, 'app-harmony', true)
  assert.equal(JSON.parse(read(join(host, 'manifest.json')))['uni-app-x'].vapor, true)
  assert.match(read(join(host, 'App.uvue')), /native\.css/)
  assert.throws(() => exportLiquidGlass(host), /empty output/)
  const spec = JSON.parse(read(join(folder, 'package.json')))
  assert.equal(spec.dcloudext.type, 'component-vue')
  assert.equal(spec.id, 'art-liquidglass')
  assert.equal(spec.author, 'art')
  assert.equal(spec.dcloudext.sale.regular.price, '0.00')
  assert.equal(spec.dcloudext.sale.sourcecode.price, '0.00')
  assert.deepEqual(spec.uni_modules.encrypt, [])
  const tabMotion = read(join(folder, 'lib/vendor/liquid-glass/glass-tab-bar-motion.ts'))
  assert.match(read(join(folder, 'index.ts')), /useSceneMotion.*from '.\/lib\/native-motion'/)
  assert.match(read(join(folder, 'lib/native-motion.ts')), /export function useSceneMotion/)
  assert.ok(existsSync(join(folder, 'lib/web-tab-transition.ts')))
  assert.ok(existsSync(join(folder, 'lib/styles/tab-transition.scss')))
  assert.ok(tabMotion.includes("from '../../native-dock-spring'"))
  assert.ok(tabMotion.includes('Copyright (c) 2026 Glass HQ'))
  assert.ok(spec.engines['uni-app-x'])
  assert.equal(spec.dcloudext.vapor, '√')
  assert.match(read(join(folder, 'BootstrapIcons-MIT.txt')), /Bootstrap Authors/)
  assert.match(read(join(folder, 'lib/glass-glyphs.ts')), /Copyright .*Hugeicons/)
  for (const file of ['main.ts', 'App.uvue', 'pages/index/index.uvue']) {
    assert.ok(read(join(host, file)).includes('uni_modules/' + spec.id + '/'))
  }
  assert.equal(spec.id, folder.split(/[\\/]/).pop())
  assert.equal(components.length, new Set(components).size)
  for (const extension of ['vue', 'uvue']) {
    const workspace = read(join(folder, 'components/lg-workspace/lg-workspace.' + extension))
    assert.doesNotMatch(workspace, /fishing-page/)
    assert.match(workspace, /const trackTitle = classes\.includes\('lg-page'\)/)
    assert.doesNotMatch(workspace, /trackTitle \|\|=/)
  }
  assert.equal(read(join(host, 'main.ts')).match(/app\.component\('probe-/g)?.length, components.length)
  for (const name of components) for (const ext of ['vue','uvue']) {
    assert.match(name, /^lg-[a-z-]+$/)
    assert.ok(existsSync(join(folder, 'components', name, name + '.' + ext)))
  }
  const paths = readdirSync(folder, {recursive:true}).filter(p => statSync(join(folder, p)).isFile())
  assert.equal(paths.length, files)
  for (const path of paths) {
    assert.doesNotMatch(path, /(?:^|[\\/])(?:node_modules|\.git|unpackage|manifest\.json|pages\.json|App\.u?vue|main\.ts|\.env)(?:$|[\\/])/)
    if (!/\.(?:u?vue|ts|mjs|scss|css)$/.test(path)) continue
    const file = join(folder, path)
    const source = read(file)
    assert.doesNotMatch(source, /@mobile-core\/|diaoyouji|mobile-pro-credentials|\.supabase\.co|VITE_MOBILE_WORKSPACE|receiveWorkspaceDisplay|MobileGlassGallery|MobileGlassExamples/)
    for (const [, dep] of source.matchAll(/(?:from\s+|import\s*\(?\s*|@(?:use|forward)\s+|src=)['"](\.[^'"\n]+)['"]/g)) {
      if (path.endsWith('vite.mjs')) continue
      const target = join(dirname(file), dep)
      assert.ok(target.startsWith(folder) && ['', '.ts', '.scss', '/index.ts'].some(e => existsSync(target + e)), path + ' -> ' + dep)
    }
  }
  assert.doesNotMatch(read(join(folder, 'native.css')), /font-display:|:focus-visible|display:\s*inline-flex/)
  for (const name of ['LICENSE','LICENSE.vue.txt']) assert.ok(existsSync(join(folder,'lib/vendor/liquid-glass',name)))
})
