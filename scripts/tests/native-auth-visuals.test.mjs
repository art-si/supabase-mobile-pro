import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { existsSync, globSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { test } from 'node:test'
import ts from 'typescript'
import { glassScript } from './glass-platform.mjs'
import { getApplications } from '../modules.mjs'
import { loginProviderItems } from '../../packages/mobile-core/src/utils/account/login/login-provider-items.ts'

const core = new URL('../../packages/mobile-core/src/', import.meta.url)
const workspace = new URL('../../modules/supabase-mobile-workspace/src/', import.meta.url)
const read = (file, root = core) => root === core ? coreSource(file) : readFileSync(new URL(file, root), 'utf8')
const require = createRequire(import.meta.url)
const { preprocess } = require('@dcloudio/uni-cli-shared/lib/preprocess')
const { initScopedPreContext } = require('@dcloudio/uni-cli-shared/dist/preprocess/context')
const targets = ['h5', 'app-android', 'app-harmony', 'app-ios', 'mp-weixin']

function providerSource(source, target, type) {
  const native = target.startsWith('app-')
  const app = target === 'app-android' || target === 'app-ios'
  const { preVueContext, preUVueContext } = initScopedPreContext(app ? 'app' : target, undefined, app ? target : undefined, native)
  const flags = native ? { ...preUVueContext, VUE3_VAPOR:true } : preVueContext
  return preprocess(source, flags, { type })
}

test('consumers bundle the login icons and keep the H5 provider group in each target template', () => {
  const group = /<Mobile(?:HuaweiLogin|AuthProviders)\b/
  for (const { present, alias, cwd } of getApplications().values()) {
    if (!present || alias === 'note') continue
    for (const page of globSync('src/pages/**/*.vue', { cwd })) {
      const source = readFileSync(join(cwd, page), 'utf8')
      if (!group.test(source)) continue
      const config = JSON.parse(readFileSync(join(cwd, 'mobile-x.json'), 'utf8').replace(/^\uFEFF/, ''))
      assert.ok(config.sharedIcons?.includes('auth-icons'), alias)
      const template = source.slice(source.indexOf('<template>'), source.lastIndexOf('</template>'))
      for (const target of targets) {
        const markup = providerSource(template, target, 'html')
        assert.match(markup, group, alias + ' ' + target)
        assert.doesNotMatch(markup, /hide-unavailable/, alias + ' ' + target)
      }
    }
  }
})

test('Workspace preserves H5 channel order even where the app cannot accept a callback', () => {
  const script = source => source.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1]
  const login = script(read('pages/login/index.vue', workspace))
  const shell = script(read('components/MobileWorkspace.vue'))
  const input = ['huawei', 'dingtalk', 'wecom', 'feishu'].map(key => ({ key, label:key, icon:key }))
  for (const target of ['H5', 'APP_ANDROID', 'APP_HARMONY']) {
    const source = glassScript(login, target)
    const tree = ts.createSourceFile('login.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
    const setup = tree.statements.filter(statement => ts.isVariableStatement(statement) &&
      statement.declarationList.declarations.some(({ name }) => ts.isIdentifier(name) && ['channels', 'providerItems'].includes(name.text)))
      .map(statement => statement.getText(tree)).join('\n')
    const js = ts.transpileModule(setup, {compilerOptions: {target:ts.ScriptTarget.ES2022}}).outputText
    const items = Function('options', 'computed', 'parseMobileOAuthChannels', 'canAuthorize', 'loginProviderItems',
      js + '\nreturn providerItems.value')(
      {value:{authChannels:input}}, getter => ({value:getter()}), list => list, item => item.key === 'wecom', loginProviderItems)
    assert.deepEqual(items.map(item => item.key), input.map(item => item.key), target)
    assert.deepEqual(items.map(item => item.disabled), [true, true, false, true], target)
    if (target === 'H5') continue
    assert.match(glassScript(shell, target), /nativeWorkspaceLoginMetrics\(styles, controlGlass\.value, adaptiveArt\)/, target)
  }
})

test('A configured, closed DingTalk tile stays in order without becoming an OAuth option', () => {
  const config = ['wechat', 'dingtalk', 'wecom', 'feishu', 'github'].map(key => ({
    key, label: key, provider: 'custom:' + key, icon: key, enabled: !['dingtalk', 'github'].includes(key),
  }))
  const enabled = config.filter(item => item.enabled)
  const checked = []
  const items = loginProviderItems(config, enabled, item => { checked.push(item.key); return true })
  assert.deepEqual(checked, ['wechat', 'wecom', 'feishu'])
  assert.deepEqual(items.map(item => item.key), ['wechat', 'dingtalk', 'wecom', 'feishu'])
  assert.deepEqual(items[1], { key:'dingtalk', label:'钉钉', icon:'ri:dingding-fill', disabled:true, pending:true })
  const current = [{ key:'huawei', provider:'custom:huawei', enabled:false }, { ...config[0], enabled:false }, ...config.slice(1)]
  const choices = loginProviderItems(current, enabled.slice(1), () => true)
  assert.deepEqual(choices.map(item => item.key), ['huawei','dingtalk','wecom','feishu'])
  assert.deepEqual(choices.map(item => item.disabled), [true,true,false,false])
  assert.equal(enabled.length, 3)
  assert.equal(loginProviderItems([null, ...enabled], enabled, () => true).length, 3)
  assert.deepEqual(loginProviderItems([], [], () => true), [])
  const open = config.slice(0, 4).map(item => ({ ...item, enabled: true }))
  assert.deepEqual(loginProviderItems(open, open, () => true).map(item => item.disabled), [false, false, false, false])
})

test('Harmony workspace account forms size the art on the root and tint only light glass fields', () => {
  const source = read('components/MobileWorkspace.vue')
  const art = source.match(/const supportPage = classes\.includes\('mobile-auth-support'\)[\s\S]+?\n  \}/)?.[0]
  const fill = source.match(/styles\['--mobile-glass-auth-field-fill'\] = [\s\S]+?\n    \}/)?.[0]
  assert.ok(art && fill)
  const metrics = ts.transpileModule(read('native-style-tokens.ts'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  } }).outputText
  const layout = Function('exports', metrics + '\nreturn nativeWorkspaceLoginMetrics')({})
  const apply = Function('styles', 'classes', 'controlGlass', 'dark', 'nativeWorkspaceLoginMetrics',
    art + '\n' + fill + '\nreturn styles')
  const get = (width, height, classes, glass = true, dark = false) => apply({
    '--mobile-window-width': width + 'px', '--mobile-window-height': height + 'px',
    '--mobile-glass-field-fill': 'original'
  }, classes, { value: glass }, dark, layout)
  const form = ['workspace-auth-support', 'mobile-auth-support']
  for (const [width, height, artWidth] of [[359, 789, 162], [360, 800, 162], [361, 800, 204], [790, 360, 180]]) {
    const result = get(width, height, form)
    assert.equal(result['--mobile-auth-art-width'], artWidth + 'px')
    assert.equal(result['--mobile-auth-art-height'], artWidth * 2 / 3 + 'px')
    assert.equal(result['--mobile-glass-field-fill'], 'rgba(255,255,255,0.24)')
  }
  assert.equal(get(359, 789, form, true, true)['--mobile-glass-field-fill'], 'original')
  assert.equal(get(359, 789, form, false)['--mobile-glass-field-fill'], 'original')
  assert.equal(get(359, 789, ['workspace-hub'])['--mobile-glass-field-fill'], 'original')
  assert.equal(get(359, 789, ['workspace-hub'])['--mobile-glass-auth-field-fill'], 'rgba(255,255,255,0.24)')
  assert.equal(get(359, 789, [], true, true)['--mobile-glass-auth-field-fill'], 'original')
  assert.equal(get(359, 789, [], false)['--mobile-glass-auth-field-fill'], 'original')
  assert.equal(get(359, 789, [...form, 'mobile-workbench-auth'])['--mobile-auth-art-width'], '162px')
  for (const classes of [['mobile-compact', 'mobile-workbench-auth'], ['mobile-workbench-auth--adaptive', 'mobile-workbench-auth'], ['workspace-hub', 'mobile-workbench-auth']]) {
    const login = get(375, 812, classes)
    assert.equal(login['--mobile-auth-art-width'], '172.5px')
    assert.equal(login['--mobile-auth-title-size'], '26px')
    assert.equal(login['--mobile-auth-password-gap'], '16px')
    assert.equal(login['--mobile-auth-workspace-material'], '1')
  }
})

test('Both Vapor targets paint both parts of the return link and keeps its busy guard', () => {
  const support = read('components/MobileAuthSupport.vue')
  const link = support.match(/<!-- #ifdef APP && VUE3-VAPOR -->([\s\S]*?)<!-- #endif -->/)?.[1] ?? ''
  assert.match(link, /<MobileAction variant="link" aria-label="返回登录" :disabled="busy" @click="emit\('back'\)"/)
  assert.match(link, /<MobileIcon name="back"[^>]+tone="accent"/)
  assert.match(link, /<text class="mobile-auth-support__return-label">返回登录<\/text>/)
  const style = support.match(/\.mobile-auth-support__return-label\s*\{([^}]+)\}/)?.[1] ?? ''
  assert.match(style, /color:\s*var\(--mobile-workspace-accent/)
  assert.match(style, /font-size:\s*var\(--mobile-type-label/)
  assert.match(style, /font-weight:\s*700/)
  const fallback = support.match(/<!-- #ifndef APP && VUE3-VAPOR -->\s*<MobileAction\b([^>]+)\/>\s*<!-- #endif -->/)?.[1] ?? ''
  assert.match(fallback, /\bvariant="link"/)
  assert.match(fallback, /\bleading-icon="back"/)
  assert.match(fallback, /\slabel="返回登录"/)
  assert.match(fallback, /:disabled="busy"/)
  assert.match(fallback, /@click="emit\('back'\)"/)
})

test('all renderers use the same H5 square and provider glyphs, including disabled tiles', () => {
  const source = read('components/MobileAuthProviders.vue')
  const script = source.slice(source.indexOf('function providerAssets'), source.indexOf('const choices ='))
  const style = source.split('<style scoped>')[1]
  const paths = JSON.parse(read('assets/icons/auth/auth-icon-paths.json'))
  for (const target of targets) {
    const css = providerSource(style, target, 'css')
    const tiles = [...css.matchAll(/(?:^|\n)\.provider-icon\s*\{([^}]+)\}/g)].map(match => match[1]).join(' ')
    assert.match(tiles, /width:\s*44px;\s*height:\s*44px;/, target)
    assert.deepEqual([...tiles.matchAll(/border-radius:\s*([^;]+)/g)].map(match => match[1]), ['12px'], target)
    const js = ts.transpileModule(providerSource(script, target, 'js'), { compilerOptions: {target:ts.ScriptTarget.ES2022} }).outputText
    const assets = Function('providerIcon', 'authIconPaths', 'huaweiAccountIcon', 'huaweiAccountPath',
      js + '\nreturn providerAssets')(name => name + '.png', paths, 'huawei.png', 'huawei-path')
    assert.equal(assets({ key: 'huawei' }).iconSrc, 'huawei.png')
    for (const icon of Object.keys(paths)) {
      const item = assets({ key: 'channel', icon, disabled: true })
      assert.equal(item.disabled, true)
      assert.equal(item.iconSrc, icon + '.png')
      assert.equal(item.iconPath, target.startsWith('app-') ? paths[icon] : undefined, target)
    }
  }
})

test('native workbench links use a direct touch minimum for slotted and labelled actions', () => {
  const metrics = read('styles/workbench.scss').match(/@mixin control-metrics\(\)\s*\{([\s\S]+?)\n\}/)[1]
  const login = read('styles/workbench-auth.scss')
  const methods = read('components/MobileLoginMethods.vue')
  for (const target of targets) {
    const base = providerSource(metrics, target, 'css')
    const overrides = [login, methods].map(source => providerSource(source, target, 'css'))
    if (target.startsWith('app-')) {
      assert.match(base, /--mobile-action-link-height:\s*#\{spacing\.\$touch-min\};/, target)
      for (const css of [base, ...overrides]) assert.doesNotMatch(css, /--mobile-action-link-height:\s*var\(/, target)
    } else {
      for (const css of [base, ...overrides]) assert.match(css, /--mobile-action-link-height:\s*var\(--mobile-touch-min\);/, target)
    }
  }
})

test('native workbench provider tiles keep the shared radius across glass and availability states', () => {
  const source = read('components/MobileAuthProviders.vue')
  assert.match(source, /class="provider-icon mobile-auth-providers__icon" :style="providerStyle\(item\)"/)
  assert.doesNotMatch(source, /<MobileAction[^>]*providerStyle/)
  const fn = source.slice(source.indexOf('function providerStyle'), source.indexOf('const failed ='))
  const { outputText } = ts.transpileModule(fn, { compilerOptions: { target: ts.ScriptTarget.ES2022 } })
  const props = { workbench: true }
  const glass = { value: true }
  const style = Function('props', 'glass', 'pressShadow', outputText + '\nreturn providerStyle')(props, glass, () => 'shadow')
  const metrics = read('styles/workbench.scss').match(/@mixin control-metrics\(\)\s*\{([\s\S]+?)\n\}/)[1]
  const borderRadius = metrics.match(/--mobile-control-radius:\s*([\d.]+px);/)[1]
  assert.equal(borderRadius, '12px')
  assert.match(source, /<MobileGlassRim\b[^>]+action field frost :radius="12"/)
  assert.deepEqual(style({}), { borderRadius, boxShadow: 'shadow', borderWidth: '0px' })
  assert.deepEqual(style({ disabled: true }), { borderRadius, boxShadow: 'none', borderWidth: '0px' })
  props.busyKey = 'wecom'
  assert.deepEqual(style({}), { borderRadius, boxShadow: 'none', borderWidth: '0px' })
  props.busyKey = ''
  glass.value = false
  assert.deepEqual(style({}), { borderRadius, boxShadow: 'none', borderWidth: '1px' })
  props.workbench = false
  assert.equal(style({}), undefined)
})

function providerIcons() {
  const glyph = read('native-glass-glyph.ts')
  const encode = glyph.slice(glyph.indexOf('function asciiBase64'), glyph.indexOf('export function nativeGlassGlyph'))
  const providers = read('components/MobileAuthProviders.vue')
  const start = providers.indexOf('function providerGlyph')
  const script = providers.slice(start, providers.indexOf('// #endif', start))
  const { outputText } = ts.transpileModule(encode + '\n' + script, { compilerOptions: { target: ts.ScriptTarget.ES2022 } })
  const props = {}
  const palette = { value: { '--mobile-workspace-accent': '#5145bf', '--mobile-workspace-muted': '#515a68' } }
  return Function('props', 'palette', 'failed', outputText + '\nreturn { props, palette, providerGlyph, useFallback }')(
    props, palette, { value: [] })
}

function painted(src, ink, path) {
  const [type, data] = src.split(',')
  assert.equal(type, 'data:image/svg+xml;base64')
  const svg = Buffer.from(data, 'base64').toString('ascii')
  assert.ok(svg.includes('viewBox="0 0 24 24"'))
  assert.ok(svg.includes('<path fill="' + ink + '" d="' + path + '"/>'))
}

test('Harmony provider ink follows the current H5 mask state and falls back to the original PNG', () => {
  const { props, palette, providerGlyph, useFallback } = providerIcons()
  const item = { iconSrc: '/provider.png', iconPath: 'M2 2h4v4z' }
  painted(providerGlyph(item), '#5145bf', item.iconPath)
  painted(providerGlyph({ ...item, disabled: true }), '#515a68', item.iconPath)
  props.disabled = true
  painted(providerGlyph(item), '#515a68', item.iconPath)
  props.disabled = false
  props.busyKey = 'other'
  palette.value['--mobile-workspace-muted'] = '#c1c1c8'
  painted(providerGlyph(item), '#c1c1c8', item.iconPath)
  for (const iconPath of [undefined, 'M2 2" transform="rotate(20)']) {
    assert.equal(providerGlyph({ ...item, iconPath }), item.iconSrc)
  }
  useFallback(item.iconSrc)
  assert.equal(providerGlyph(item), item.iconSrc)
  painted(providerGlyph({ ...item, iconSrc: '/other.png' }), '#c1c1c8', item.iconPath)
})

test('every shared sign-in glyph retains its path data', () => {
  const names = JSON.parse(read('assets/icons/auth/auth-icons.json'))
  const paths = JSON.parse(read('assets/icons/auth/auth-icon-paths.json'))
  const { providerGlyph } = providerIcons()
  for (const [name, id] of Object.entries(names)) {
    const iconSrc = 'static/auth-icons/' + id + '.png'
    assert.ok(existsSync(new URL(iconSrc, core)))
    painted(providerGlyph({ iconSrc, iconPath: paths[name] }), '#5145bf', paths[name])
  }
})
