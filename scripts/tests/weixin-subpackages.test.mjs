import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import test from 'node:test'
import { compileString } from 'sass'
import { auditMiniapp } from '../mobile-weixin-audit.mjs'
import { miniappComponents, pageManifest, placeMiniappComponents } from '../mobile-weixin-packages.mjs'

const root = resolve(import.meta.dirname, '../..')
const require = createRequire(import.meta.url)

test('WeChat compiles the icon face without embedding a body font in app.wxss', () => {
  const { preprocess } = require('@dcloudio/uni-cli-shared/lib/preprocess')
  const { css } = compileString('@use "global.scss" as ui; @include ui.apply("check");', {
    loadPaths: [resolve(root, 'packages/mobile-core/src/styles'), resolve(root, 'node_modules')],
    quietDeps: true,
  })
  const mini = preprocess(css, { MP: true, MP_WEIXIN: true }, { type: 'css' })
  const h5 = preprocess(css, { H5: true }, { type: 'css' })
  for (const output of [mini, h5]) assert.ok(output.includes('data:font/ttf;base64,'))
  assert.ok(mini.includes('--check-font-family: -apple-system'))
  assert.ok(!mini.includes('data:font/woff2;base64,'))
  assert.ok(h5.includes('data:font/woff2;base64,'))
  assert.ok(h5.includes("--check-font-family: 'TMS Sans SC'"))
})

const manifest = {
  pages: ['pages/home/index'],
  subPackages: ['pages/settings', 'pages/help'].map(root => ({ root, pages: ['index'] })),
}

function inputs() {
  return new Map([
    ['app.json', JSON.stringify(manifest)],
    ['pages/settings/index.js', 'const item=()=>"../../components/forms/Choice/index.js"'],
    ['pages/settings/index.json', '{"usingComponents":{"item":"/components/forms/Choice/index"}}'],
    ['components/forms/Choice/index.json', JSON.stringify({ component: true, usingComponents: {
      label: '../../../_mobile-core/components/Label', external: 'plugin://kit/control', library: '@vendor/menu',
    } })],
    ['components/forms/Choice/index.js', 'require("../../../common/vendor.js")'],
    ['components/forms/Choice/index.wxml', '<label/>'],
    ['components/forms/Choice/index.wxss', '.choice{display:flex}'],
    ['_mobile-core/components/Label.json', '{"component":true}'],
    ['_mobile-core/components/Label.js', 'Component({})'],
    ['_mobile-core/components/Label.wxml', '<text/>'],
    ['pages/help/index.json', '{"usingComponents":{"label":"/_mobile-core/components/Label"}}'],
  ])
}

test('subpackage placement keeps shared modules, plugins and npm IDs usable', () => {
  const files = inputs()
  const changes = placeMiniappComponents(files)
  const moved = changes.get('components/forms/Choice/index.json')
  assert.equal(moved.fileName, 'pages/settings/components/forms/Choice/index.json')
  assert.deepEqual(JSON.parse(moved.content).usingComponents, {
    label: '../../../../../_mobile-core/components/Label', external: 'plugin://kit/control', library: '@vendor/menu',
  })
  assert.equal(changes.get('pages/settings/index.js').content, 'const item=()=>"./components/forms/Choice/index.js"')
  assert.equal(changes.get('components/forms/Choice/index.js').content, 'require("../../../../../common/vendor.js")')
  assert.ok(!changes.has('_mobile-core/components/Label.json'))
  assert.ok(!changes.has('pages/help/index.json'))
  for (const [path, entry] of changes) {
    files.delete(path)
    files.set(entry.fileName, entry.content)
  }
  assert.equal(placeMiniappComponents(files).size, 0)
})

test('emitted file and chunk references follow subpackage ownership together', () => {
  const bundle = Object.fromEntries([...inputs()].map(([fileName, source]) => [
    fileName, fileName.endsWith('.js')
      ? { type: 'chunk', fileName, code: source, imports: [], dynamicImports: [] }
      : { type: 'asset', fileName, source },
  ]))
  const page = bundle['pages/settings/index.js']
  page.dynamicImports.push('components/forms/Choice/index.js')
  miniappComponents().generateBundle.handler({}, bundle)
  assert.deepEqual(page.dynamicImports, ['pages/settings/components/forms/Choice/index.js'])
  for (const ext of ['js', 'json', 'wxml', 'wxss']) {
    const path = 'components/forms/Choice/index.' + ext
    assert.ok(!bundle[path])
    assert.equal(bundle['pages/settings/' + path].fileName, 'pages/settings/' + path)
  }
})

test('absolute and bound image sources do not pin a component to the main package', () => {
  const path = 'components/forms/Choice/index.wxml'
  const files = inputs().set(path, '<image src="{{src}}"/><image src="/static/mark.png"/>')
  const moved = placeMiniappComponents(files).get(path)
  assert.equal(moved.fileName, 'pages/settings/' + path)
  assert.equal(moved.content, files.get(path))
})

test('resource-bearing, source-mapped and main package components stay put', () => {
  for (const [key, value] of [
    ['pages/home/index.json', '{"usingComponents":{"item":"/components/forms/Choice/index"}}'],
    ['components/forms/Choice/index.js.map', '{}'],
    ['components/forms/Choice/index.wxss', '.choice{background:url(./icon.png)}'],
    ['components/forms/Choice/index.wxml', '<wxs src="./math.wxs"/>'],
    ['components/forms/Choice/index.wxml', '<image src = "icons/mark.png" />'],
    ['components/forms/Choice/index.wxml', '<image src="../mark.png"/>'],
    ['components/forms/Choice/index.css', '.choice{background: url(mark.png)}'],
  ]) assert.equal(placeMiniappComponents(inputs().set(key, value)).size, 0, key)
  assert.throws(() => pageManifest({ ...manifest, tabBar: { list: [{ pagePath: 'pages/settings/index' }] } }), /main package/)
  assert.throws(() => placeMiniappComponents(inputs().set('pages/settings/components/forms/Choice/index.js', '')), /collision/)
})

test('the release audit resolves moved component trees and rejects a live main-to-subpackage import', () => {
  const input = inputs()
  input.set('app.js', 'App({})')
  input.set('app.wxss', '')
  input.set('common/vendor.js', 'module.exports = {}')
  input.set('components/forms/Choice/index.json', JSON.stringify({
    component: true, usingComponents: { label: '../../../_mobile-core/components/Label' },
  }))
  const { routes } = pageManifest(manifest)
  for (const route of routes) {
    if (!input.has(route + '.js')) input.set(route + '.js', 'Page({})')
    if (!input.has(route + '.json')) input.set(route + '.json', '{}')
    input.set(route + '.wxml', '<view/>')
  }
  for (const [path, { fileName, content }] of placeMiniappComponents(input)) {
    input.delete(path)
    input.set(fileName, content)
  }
  const files = new Map([...input].map(([path, content]) => [path, Buffer.from(content)]))
  const audit = auditMiniapp(files, manifest)
  assert.deepEqual(audit.issues, [])
  assert.equal(audit.routes, routes.length)
  assert.equal(audit.totalBytes, Object.values(audit.packages).reduce((sum, bytes) => sum + bytes, 0))
  assert.ok(audit.packages['pages/settings'] > audit.packages['pages/help'])
  assert.equal(auditMiniapp(files, manifest, { packageBudget: 1 }).passed, false)
  files.set('app.js', Buffer.from('require("./pages/settings/components/forms/Choice/index.js")'))
  assert.match(auditMiniapp(files, manifest).issues.join(' '), /Illegal cross-package/)
  files.delete('pages/settings/components/forms/Choice/index.wxml')
  assert.match(auditMiniapp(files, manifest).issues.join(' '), /Missing dependency/)
})
