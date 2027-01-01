import assert from 'node:assert/strict'
import test from 'node:test'
import { inspectLocalAuthConfig, inspectMobileLayout, inspectMobileSource, inspectPageFiles, pageLinkChecker } from '../check-mobile-quality.mjs'

test('authored components use named directories and page-level children stay private', () => {
  const root = 'modules/supabase-mobile-example/src/'
  for (const file of ['components/forms/DateField/index.vue', 'components/forms/DateField/modules/CalendarDay.vue',
    'components/forms/DateField/modules/calendar/MonthRow.vue',
    'pages/home/index.vue', 'pages/order/StaffCreate.vue', 'pages/order/modules/OrderPicker.vue', 'App.vue']) {
    assert.equal(inspectMobileLayout(root + file), undefined, file)
  }
  for (const file of ['pages/order/staff-create.vue', 'pages/order/create.vue', 'components/DateField.vue',
    'components/forms/dateField/index.vue', 'components/forms/DateField/modules/index.vue',
    'pages/order/modules/form/index.vue', 'pages/order/modules/Staff/Picker.vue', 'pages/Order/Create.vue', 'components/forms/DateField/modules/calendar/index.vue',
    'components/forms/DateField/modules/dayItem.vue', 'android/Window.java', 'orders.ts', 'services/order.ts']) {
    assert.ok(inspectMobileLayout(root + file), file)
  }
  assert.equal(inspectMobileLayout('modules/supabase-mobile-note/src/components/common/NoteIcon.vue'), undefined)
})

test('the shared package cannot own an app entry point or register business routes', () => {
  for (const path of ['pages/home/index.vue', 'pages.json', 'App.uvue', 'main.ts', 'main.uts', 'manifest.json']) {
    assert.match(inspectMobileLayout('packages/mobile-core/src/' + path), /入口和页面路由/, path)
    assert.equal(inspectMobileLayout('modules/supabase-mobile-example/src/' + path), undefined, path)
  }
  assert.equal(inspectMobileLayout('packages/mobile-core/src/components/auth/Login/index.vue'), undefined)
})

test('shared components and styles use layout options instead of application page selectors', () => {
  const classes = new Set(['example-page'])
  const issues = (path, text) => inspectMobileSource(path, text, undefined, undefined, undefined, classes)
  const css = '.example-page .action { gap: 8px }'
  assert.match(issues('packages/mobile-core/src/styles/layout.scss', css)[0].rule, /子仓页面类名/)
  assert.match(issues('packages/mobile-core/src/utils/layout.ts', "classes.includes('example-page')")[0].rule, /子仓页面类名/)
  assert.deepEqual(issues('modules/supabase-mobile-example/src/styles/layout.scss', css), [])
  assert.deepEqual(issues('packages/mobile-core/src/utils/layout.ts', "classes.includes('mobile-compact')"), [])
})

test('live sources exclude mock modules and test account switches while unit inputs stay isolated', () => {
  const root = 'modules/supabase-mobile-example/'
  for (const path of ['api/mocks/index.ts', 'stores/accounts.mock.ts', 'assets/fixtures/users.json',
    'assets/__fixtures__/rows.csv', 'static/demoData.csv', 'utils/format.test.ts', 'utils/test-data.ts',
    'utils/tests/helpers.ts', 'api/MockApi.ts', 'stores/fake-records.ts',
    'static/demo/avatar.png', 'api/fake/data.json', 'stores/user.fixture.ts']) {
    assert.match(inspectMobileLayout(root + 'src/' + path), /测试账号/)
  }
  assert.equal(inspectMobileLayout(root + 'tests/fixtures/control.ts'), undefined)
  for (const name of [
    'VITE_USE_MOCK', 'VITE_MOCK_API', 'VITE_TEST_EMAIL', 'VITE_DEMO_ACCOUNT',
    'VITE_ENABLE_DEMO', 'VITE_USE_DEMO', 'VITE_ENABLE_FAKE_LOGIN', 'VITE_TEST_LOGIN',
  ]) {
    const issues = inspectMobileSource(root + 'src/api/auth.ts', 'const configured = import.meta.env.' + name)
    assert.match(issues[0].rule, /测试账号/)
    assert.ok(!JSON.stringify(issues).includes(name))
  }
  assert.deepEqual(inspectMobileSource(root + 'src/api/auth.ts', 'const enabled = import.meta.env.VITE_AUTH_ENABLED'), [])
})

test('local auth config keeps seeding and fixed OTPs disabled without logging entries', () => {
  const file = 'supabase/config.toml'
  assert.deepEqual(inspectLocalAuthConfig(file, [
    '[db.seed]', 'enabled = false', '# enabled = true',
    '[auth.sms]', 'test_otp = {}', '[auth.sms.test_otp]', '# key = "value"',
    '[auth.sms.provider]', 'enabled = true',
  ].join('\r\n')), [])
  const rules = inspectLocalAuthConfig(file, [
    '[db.seed]', 'enabled = true # local', '[auth.sms.test_otp]', 'private_key = "private_value"',
    '[auth.sms]', 'test_otp = { private_key = "private_value" }',
  ].join('\n'))
  assert.deepEqual(rules.map(entry => entry.line), [2, 4, 6])
  assert.doesNotMatch(JSON.stringify(rules), /private_key|private_value/)
  assert.equal(inspectLocalAuthConfig(file, 'db.seed.enabled = true').length, 1)
})

test('shipped code cannot pull isolated checks back in through an import outside src', () => {
  const app = 'modules/supabase-mobile-example/src/utils/view.ts'
  const shared = 'packages/mobile-core/src/composables/glass/preview.ts'
  for (const [file, source] of [
    [app, "import '../../tests/helpers'"],
    [app, "const file = new URL('../../scripts/fixtures/content.json', import.meta.url)"],
    [app, "export * from '@/../scripts/api.mock.ts'"],
    [app, "const read = () => import('../../testing/identity')"],
    [shared, "import '../../../../../scripts/fixtures/MobileGlass.vue'"],
  ]) {
    const issues = inspectMobileSource(file, source)
    assert.equal(issues.length, 1)
    assert.match(issues[0].rule, /不能导入测试文件/)
  }
  assert.deepEqual(inspectMobileSource(app, "import '../../supabase/functions/_shared/format'"), [])
  assert.deepEqual(inspectMobileSource('scripts/fixtures/Controls.vue',
    "<script setup>import './fixtures/size'</script>"), [])
})

test('template images and stylesheet links resolve with exact case, including partials and aliases', () => {
  const file = 'modules/supabase-mobile-example/src/pages/home/index.vue'
  const files = new Set(['assets/Brand.png', 'styles/_spacing.scss', 'styles/landing.scss'])
  const core = new Map([['styles/base.scss', 'styles/base/base.scss']])
  const issues = (source, path = file) => inspectMobileSource(path, source, undefined, core, files).map(f => f.line).sort((a, b) => a - b)
  const vue = [
    '<template>',
    '  <image src="../../assets/Brand.png?inline" />',
    '  <image src="@/assets/brand.png" />',
    '  <image :src="imageUrl" />',
    '</template>',
    '<style src="../../styles/landing.scss"></style>',
    '<style lang="scss">',
    '@use "../../styles/spacing";',
    '@use "@mobile-core/styles/Base";',
    '.title { background: url(../../assets/brand.png) }',
    '</style>'
  ].join('\n')
  assert.deepEqual(issues(vue), [3, 9, 10])
  assert.deepEqual(issues([
    '/* @import "./missing"; */',
    '@forward "@mobile-core/styles/base";',
    '@use "./Spacing";',
    '.icon { background: url("../assets/Brand.png") }',
  ].join('\n'), file.replace('pages/home/index.vue', 'styles/landing.scss')), [3])
})

test('image, media and font assets belong to an asset root or a subpackage static directory', () => {
  const root = 'modules/supabase-mobile-example/src/'
  for (const path of ['assets/fonts/Body.woff2', 'static/brand/mark.svg', 'pages/detail/static/photo.jpg',
    'nativeResources/android/icon.png']) {
    assert.equal(inspectMobileLayout(root + path), undefined, path)
  }
  for (const path of ['components/Badge.svg', 'pages/home/header.PNG', 'styles/fonts/Body.ttf', 'utils/audio.wav']) {
    assert.match(inspectMobileLayout(root + path), /assets.*static/, path)
  }
})

test('worker URLs, static images and external Vue blocks preserve on-disk spelling', () => {
  const file = 'modules/supabase-mobile-example/src/pages/home/index.vue'
  const files = new Set(['static/map/Pin.png', 'utils/media/Worker.ts', 'pages/home/content.html', 'pages/home/start.ts'])
  const issues = source => inspectMobileSource(file, source, undefined, undefined, files).map(f => f.line)
  assert.deepEqual(issues([
    '<template><image src="/static/map/pin.png" /><image src="/static/map/Pin.png" /></template>',
    '<script setup>',
    "new Worker(new URL('../../utils/media/worker.ts', import.meta.url))",
    "new Worker(new URL('../../utils/media/Worker.ts', import.meta.url))",
    "const link = new URL('./server', location.href)",
    '</script>'
  ].join('\n')), [1, 3])
  assert.deepEqual(issues('<template src="./content.html"></template>\n<script src="./start.ts"></script>'), [])
  assert.deepEqual(issues('<template src="./Content.html"></template>\n<script src="./Start.ts"></script>'), [1, 2])
})

test('source assets require exact case and apps use public module IDs', () => {
  const file = 'modules/supabase-mobile-example/src/pages/home/check.ts'
  const files = new Set(['assets/icons/Brand.svg'])
  const imports = [
    "import logo from '@/assets/icons/Brand.svg?raw'",
    "import wrong from '../../assets/icons/brand.svg?url'",
    "import { theme as generated } from '@/_mobile-core/theme'",
    "import { setting } from '../../../../../packages/mobile-core/src/stores/appearance/theme'",
    "import { theme } from '@mobile-core/theme'",
  ].join('\n')
  const issues = inspectMobileSource(file, imports, undefined, new Map([['theme.ts', 'stores/appearance/theme.ts']]), files)
  assert.deepEqual(issues.map(f => f.line), [2, 3, 4])
  assert.match(issues[0].rule, /大小写/)
  for (const issue of issues.slice(1)) assert.match(issue.rule, /@mobile-core/)
})

test('private imports stay inside their owner, including aliases and nested modules', () => {
  const catalog = new Map([['components/Hint.vue', 'components/forms/Field/modules/Hint.vue']])
  const root = 'modules/supabase-mobile-example/src/'
  const inspect = (path, source) => inspectMobileSource(root + path, source, undefined, catalog)
  const imports = [
    "import Filter from '../list/modules/Filter.vue'",
    "const drawer = () => import('@/pages/list/modules/dialogs/Drawer.vue')",
    "import Panel from '@/components/forms/Range/modules/Panel.vue?raw'",
    "export { default as Hint } from '@mobile-core/components/Hint.vue'",
    "import Range from '@/components/forms/Range/index.vue'",
    "const label = '../list/modules/Filter.vue'",
  ].join('\n')
  assert.deepEqual(inspect('pages/details/imports.ts', imports).map(f => f.line), [1, 2, 3, 4])
  assert.deepEqual(inspect('pages/list/modules/dialogs/Local.ts', "import Filter from '../Filter.vue'"), [])
  assert.deepEqual(inspect('pages/list/entry.ts', "import Drawer from '@/pages/list/modules/dialogs/Drawer.vue'"), [])
  assert.deepEqual(inspect('components/forms/Range/index.vue',
    "<script setup>import Panel from './modules/Panel.vue'\ndefineOptions({ name: 'Range' })</script>"), [])
})

test('app index components keep the same public name in runtime inspection', () => {
  const file = 'modules/supabase-mobile-example/src/components/forms/DateField/index.vue'
  for (const script of ["defineOptions({ name: 'Field' })", "const id = 'DateField'"]) {
    const issues = inspectMobileSource(file, '<script setup>' + script + '</script>')
    assert.equal(issues.length, 1)
    assert.match(issues[0].rule, /defineOptions.*DateField/)
  }
  const setup = "<script setup>defineOptions({ options: { virtualHost: true }, name: 'DateField' })</script>"
  assert.deepEqual(inspectMobileSource(file, setup), [])
  assert.deepEqual(inspectMobileSource(file.replace('-example/', '-note/'), '<template><view /></template>'), [])
})

test('module paths use disk spelling on every host and imports stay in the same app', () => {
  const here = 'modules/supabase-mobile-example/src/'
  const catalog = new Map([['theme.ts', 'stores/appearance/theme.ts']])
  const files = new Set(['components/list/Row/index.vue', 'api/items.ts', 'utils/date/index.ts'])
  const inspect = source => inspectMobileSource(here + 'pages/list/index.vue',
    '<script setup>\n' + source.join('\n') + '\n</script>', undefined, catalog, files)
  assert.deepEqual(inspect([
    "import Row from '@/components/list/Row/index.vue?raw'",
    "import { list } from '../../api/items'",
    "const date = import('@/utils/date')",
    "import { theme } from '@mobile-core/theme'",
    "import Resource from '@/uni_modules/platform-plugin'",
    "import { parse } from '../../../supabase/functions/_shared/date'",
  ]), [])
  const findings = inspect([
    "import Row from '@/components/list/row/index.vue'",
    "export { list } from '../../api/Items'",
    "const theme = import('@mobile-core/Theme')",
    "const other = require('../../../../supabase-mobile-other/src/api/read')",
  ])
  assert.deepEqual(findings.map(f => f.line), [2, 3, 4, 5])
  assert.match(findings[2].rule, /公共模块/)
  assert.match(findings[3].rule, /其他子仓/)
})

test('only pages own route entries and their local modules', () => {
  const home = { route: 'pages/home/index' }
  const component = 'components/forms/Picker/index'
  const child = 'pages/order/modules/form/SubmitButton.vue'
  const files = new Set([home.route + '.vue', component + '.vue', child])
  const pages = [home, { route: component }, { route: 'pages/../' + component }, {}]
  const issues = inspectPageFiles(pages, files)
  assert.equal(issues.filter(issue => issue.path === 'pages.json' && issue.rule.includes('pages/')).length, 3)
  assert.equal(pageLinkChecker(pages)('/pages/home/index'), false)
  assert.ok(issues.some(issue => issue.path === child && issue.rule.includes('所属')))
  const order = { route: 'pages/order/create/index' }
  files.add(order.route + '.vue')
  assert.deepEqual(inspectPageFiles([home, order], files), [])
})

test('route matching is case-sensitive on Windows as well as Linux', () => {
  const files = new Set(['pages/orders/index.vue', 'pages/orders/Detail.vue', 'pages/orders/modules/DetailRow.vue'])
  const pages = [{ route: 'pages/orders/index' }, { route: 'pages/orders/Detail' }]
  assert.deepEqual(inspectPageFiles(pages, files), [])
  const issues = inspectPageFiles([{ route: 'pages/orders/index' }, { route: 'pages/orders/detail' }], files)
  assert.ok(issues.some(issue => issue.path === 'pages.json' && issue.rule.includes('detail')))
  assert.ok(issues.some(issue => issue.path === 'pages/orders/Detail.vue'))
  assert.ok(inspectPageFiles([...pages, { route: 'pages/orders/modules/DetailRow' }], files).length)
})

test('local page links retain route spelling in templates, expressions and static links', () => {
  const check = pageLinkChecker([{ route: 'pages/order/StaffCreate' }])
  const source = [
    '<template><navigator url="/pages/order/staff-create"/></template>',
    '<script setup lang="ts">',
    'const path = `/pages/order/staffcreate?id=${id}`',
    "const returnUrl = '#/pages/order/staffCreate?from=list'",
    "const page = '/pages/order/StaffCreate?id=1'",
    "const external = 'https://example.test/#/pages/order/staff-create'",
    "const other = '/pages/another/index'",
    'const dynamic = `/pages/order/${type}`',
    '</script>',
  ].join('\n')
  assert.deepEqual(inspectMobileSource('Page.vue', source, check).map(f => f.line), [1, 3, 4])
})

test('shared modules cannot import application source, including re-exports and dynamic imports', () => {
  const file = 'packages/mobile-core/src/utils/example.ts'
  const source = [
    "import Example from '@/pages/example.vue'",
    "export { rule } from '../../../../modules/example/src/rule'",
    "const page = () => import('@/pages/example.vue')",
    "const rules = require('../../../../modules/example/src/rule')",
    "import local = require('@/api/local')",
    "type RecordItem = import('@/api/local').RecordItem",
    "import { open } from '@/uni_modules/mobile-pro-links'",
    "import { theme } from './theme'",
    "const description = '@/pages/example.vue'",
  ].join('\n')
  const findings = inspectMobileSource(file, source)
  assert.deepEqual(findings.map(({ rule, line }) => [rule, line]),
    [1, 2, 3, 4, 5, 6].map(line => ['公共代码引用子仓源码', line]))
  assert.deepEqual(inspectMobileSource('modules/example/src/home.ts', source), [])
})

test('mobile checks distinguish configuration and SDK contracts from embedded deployment settings', () => {
  const endpoint = 'https://example.supabase.co'
  assert.deepEqual(inspectMobileSource('project.json', JSON.stringify({ endpoint })), [])
  assert.deepEqual(inspectMobileSource('map.ts', "const sdk = 'https://webapi.amap.com/maps'"), [])
  assert.deepEqual(inspectMobileSource('host.ts', '// any http://localhost:1234\nconst api = import.meta.env.VITE_API'), [])
  for (const source of [
    "const url = '" + endpoint + "'",
    "const url = 'http://localhost:5173/'",
    "const url = 'http://localhost:' + 5186",
    "const url = 'https://10.0.0.1/api'",
    "const url = origin + ':3016'",
    "const url = 'https://org.github.io/app/'"
  ]) {
    assert.equal(inspectMobileSource('app.ts', source)[0]?.rule, '写死部署地址')
  }
})

test('both Vue script blocks and the template are checked with original line numbers', () => {
  const source = [
    '<script lang="ts">export const value: any = 0</script>',
    '<script setup lang="ts">',
    'const label = reason instanceof Error ? reason.message : fallback',
    'console.debug(label)',
    '</script>',
    '<template><a href="http://127.0.0.1:5180">go</a></template>'
  ].join('\n')
  const findings = inspectMobileSource('App.vue', source)
  assert.deepEqual(findings.map(item => item.line).sort(), [1, 3, 4, 6])
  assert.equal(inspectMobileSource('errors.ts', 'const show = e => e instanceof Error ? e.message : fallback')[0]?.rule, '透出未分类异常')
})

test('encoding checks accept both newline forms and flag malformed UTF-8 without disclosing the line', () => {
  assert.deepEqual(inspectMobileSource('Page.vue', '<template>\r\n  <text>日期</text>\n</template>'), [])
  for (const bytes of [[0xe4, 0xb8], [0xff], [0x00]]) {
    const text = '/* 正常 */\r\n/* private ' + Buffer.from(bytes).toString('utf8') + ' */'
    const [issue] = inspectMobileSource('fields.ts', text)
    assert.equal(issue.line, 2)
    assert.match(issue.rule, /UTF-8/)
    assert.doesNotMatch(JSON.stringify(issue), /private/)
  }
})

test('diagnostics omit credentials, including those in configuration and native files', () => {
  for (const value of ['sb_secret_testkey123456', '-----BEGIN PRIVATE KEY-----', 'VITE_SUPABASE_SERVICE_ROLE_KEY', 'VITE_AMAP_SECURITY_JS_CODE']) {
    for (const file of ['app.json', 'bridge.uts', 'Host.java', 'source.ts']) {
      const findings = inspectMobileSource(file, JSON.stringify({ value }))
      assert.equal(findings.length, 1)
      assert.ok(!JSON.stringify(findings).includes(value))
    }
  }
})
