import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { mobileCoreFiles, readMobileCore } from '../mobile-core-source.mjs'
import { h5PageRedirect, readMobilePages, weixinAppPages } from '../mobile-pages.mjs'
import { restoredPageUrl } from '../../packages/mobile-core/src/utils/navigation/page-alias.ts'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'mobile-layout-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  function write(path, text) {
    const file = join(root, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
  return { root, write }
}

test('shared entries, private components, typed modules and styles resolve after staging', t => {
  const { root, write } = fixture(t)
  write('components/forms/Field/index.vue',
    "import Hint from './modules/Hint.vue'\nimport { useField } from '../../../composables/forms/useField'\n" +
    "@use '../../../styles/controls/form';\n<image src=\"../../../assets/help.png\"/>")
  write('components/forms/Field/modules/Hint.vue', '<template/>')
  write('components/forms/Clock/index.uvue', "import Field from '../Field/index.vue?raw'")
  write('components/forms/Field/modules/calendar/Day.vue', "import Clock from '../../../Clock/index.uvue'")
  write('composables/forms/useField.ts', "export { format } from '../../utils/forms/format'")
  write('utils/forms/format.ts', 'export const format = String')
  write('assets/help.png', Buffer.from([0, 255, 137]))
  write('utils/forms/links.ts', "new URL('./', script)\nnew URL('../../assets/help.png', import.meta.url)")
  write('styles/controls/form.scss', "@use '../base/spacing';")
  write('styles/base/spacing.scss', '')
  const files = mobileCoreFiles(root)
  const read = id => readMobileCore(files.get(id), root)
  assert.equal(read('components/Field.vue').toString(),
    "import Hint from './Hint.vue'\nimport { useField } from '../useField'\n" +
    "@use '../styles/form';\n<image src=\"../assets/help.png\"/>")
  assert.equal(read('useField.ts').toString(), "export { format } from './format'")
  assert.equal(read('components/Clock.uvue').toString(), "import Field from './Field.vue?raw'")
  assert.equal(read('components/Day.vue').toString(), "import Clock from './Clock.uvue'")
  assert.equal(read('styles/form.scss').toString(), "@use './spacing';")
  assert.deepEqual(read('assets/help.png'), Buffer.from([0, 255, 137]))
  assert.equal(read('links.ts').toString(), "new URL('./', script)\nnew URL('./assets/help.png', import.meta.url)")
  write('components/layout/Hint/index.vue', '<template/>')
  assert.throws(() => mobileCoreFiles(root), /Duplicate mobile-core module/)
})

test('page aliases preserve encoded queries and never forward unknown or private routes', t => {
  const { root, write } = fixture(t)
  write('pages.json', JSON.stringify({
    pages: [{ path: 'pages/home/index' }, { path: 'pages/settings/Appearance' }],
    subPackages: [{ root: 'pages/orders/', pages: [{ path: 'StaffCreate' }, { path: 'index' }] }]
  }))
  const redirect = h5PageRedirect(root)
  const state = { back: 0 }
  function visit(hash) {
    let result
    runInNewContext(redirect, { location: { hash }, history: { state, replaceState(s, _, url) {
      assert.equal(s, state)
      result = url
    } } })
    return result
  }
  assert.equal(visit('#/pages/settings/appearance'), '#/pages/settings/Appearance')
  assert.equal(visit('#/pages/orders/staff-create?next=%2Ffoo%3Fa%3D1&b=+'), '#/pages/orders/StaffCreate?next=%2Ffoo%3Fa%3D1&b=+')
  assert.equal(visit('pages/orders/staff-create'), undefined)
  for (const path of ['orders/StaffCreate', 'home/index', 'orders/modules/Hint', 'unknown/detail']) {
    assert.equal(visit('#/pages/' + path), undefined)
  }
})

test('old WeChat share links go to the same registered pages without changing the query fields', t => {
  const { root, write } = fixture(t)
  write('pages.json', JSON.stringify({
    pages: [{ path: 'pages/home/index' }, { path: 'pages/settings/Appearance' }],
    subPackages: [{ root: 'pages/orders', pages: [{ path: 'StaffCreate' }] }],
  }))
  const plugin = weixinAppPages(root)
  const app = join(root, 'App.vue')
  const code = plugin.transform('<script setup lang="ts"></script>', app)
  const hook = code.slice(code.indexOf('onMissingMobilePage('), code.indexOf('</script>'))
  const redirects = []
  let visit
  runInNewContext(hook, {
    restoredPageUrl,
    onMissingMobilePage(handle) { visit = handle },
    uni: { redirectTo({ url }) { redirects.push(url) } },
  })
  const query = { '用户 选择': '中文+#', next: '/pages/home/index?x=1&y=2', blank: '' }
  visit({ path: 'pages/orders/staff-create', query })
  visit({ path: '/pages/settings/appearance' })
  for (const path of ['pages/orders/StaffCreate', 'pages/orders/modules/Field', 'unknown', '__proto__', 'constructor']) {
    visit({ path, query })
  }
  assert.equal(redirects.length, 2)
  const target = new URL(redirects[0], 'https://example.test')
  assert.equal(target.pathname, '/pages/orders/StaffCreate')
  assert.deepEqual(Object.fromEntries(target.searchParams), query)
  assert.equal(redirects[1], '/pages/settings/Appearance')
  assert.equal(plugin.transform(code, app), undefined)
  assert.equal(plugin.transform('<script setup>onPageNotFound(handler)</script>', app), undefined)
})

test('registered lower-case routes, ambiguous aliases and private modules are never rewritten', t => {
  const { root, write } = fixture(t)
  write('pages.json', JSON.stringify({
    pages: ['pages/page/Help', 'pages/page/help', 'pages/page/API', 'pages/page/Api', 'pages/page/modules/Title']
      .map(path => ({ path })),
  }))
  assert.equal(h5PageRedirect(root), '')
  assert.equal(weixinAppPages(root).transform('<script setup></script>', join(root, 'App.uvue')), undefined)
})

test('WeChat handles registered subpackage pages and skips their private children', t => {
  const { root, write } = fixture(t)
  write('pages.json', '{\n// pages\n"pages":[{"path":"pages/home/index"}],"subPackages":[{"root":"pages/items","pages":[{"path":"Detail"}]}]}')
  assert.deepEqual(readMobilePages(root).map(p => p.route), ['pages/home/index', 'pages/items/Detail'])
  const plugin = weixinAppPages(root)
  const source = '<script setup lang="ts"></script><template><view/></template>'
  const page = id => plugin.transform(source, join(root, id))
  assert.equal(page('pages/items/Detail.vue').match(/<page-container /g)?.length, 1)
  assert.equal(page('pages/items/modules/Detail.vue'), undefined)
  assert.equal(page('Detail.vue'), undefined)
})
