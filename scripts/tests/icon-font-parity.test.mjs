import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { compileString } from 'sass'
import { iconGlyphs } from '../../packages/mobile-core/src/assets/icons/icons.ts'
import { createMobileViteConfig } from '../mobile-runtime.mjs'
import { prepareXProject } from '../mobile-x-project.mjs'
import { textFonts } from '../mobile-text.mjs'

const require = createRequire(import.meta.url)
const postcss = createRequire(require.resolve('vite/package.json'))('postcss')
const fonts = createRequire(require.resolve('subset-font'))
const { Blob, Face, Font } = await import(pathToFileURL(fonts.resolve('harfbuzzjs')).href)
const root = resolve(import.meta.dirname, '../..')
const core = join(root, 'packages/mobile-core')
const wot = join(root, 'node_modules/@wot-ui/ui/components/wd-icon')
const read = file => readFileSync(file, 'utf8')

function checkGlyphs(bytes, entries) {
  const font = new Font(new Face(new Blob(bytes)))
  const missing = []
  for (const [name, char] of Object.entries(entries)) {
    assert.equal([...char].length, 1, name)
    const glyph = font.nominalGlyph(char.codePointAt(0))
    if (!glyph || !font.glyphToPath(glyph)) missing.push(name + ' U+' + char.codePointAt(0).toString(16))
  }
  assert.deepEqual(missing, [])
}

function prepareFixture(t, folder = 'fixture') {
  const directory = mkdtempSync(join(tmpdir(), 'mobile-icons-'))
  const app = join(directory, folder)
  t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 3 }))
  mkdirSync(join(app, 'src/pages'), { recursive: true })
  writeFileSync(join(app, 'package.json'), '{"private":true,"type":"module"}')
  writeFileSync(join(app, 'mobile-x.json'), '{"platforms":["app-android","app-harmony"],"nativeTypography":"tms-sc","nativeGlass":false}')
  writeFileSync(join(app, 'src/manifest.json'), '{"name":"Icon fixture","versionName":"1.0.0","versionCode":"1"}')
  writeFileSync(join(app, 'src/pages.json'), '{"pages":[{"path":"pages/index"}]}')
  writeFileSync(join(app, 'src/pages/index.vue'), '<template><view><wd-icon name="expand" /></view></template>')
  writeFileSync(join(app, 'index.html'), '<script type="module" src="/src/main.ts"></script>')
  writeFileSync(join(app, 'vite.config.ts'), 'export default {}')
  symlinkSync(realpathSync(join(root, 'node_modules')), join(app, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
  return app
}

function cssPlugins(app, platform, localApp) {
  const before = { ...process.env }
  try {
    delete process.env.MOBILE_X_PROJECT
    process.env.UNI_PLATFORM = platform
    if (localApp === undefined) delete process.env.VITE_MOBILE_LOCAL_WORKSPACE_APP
    else process.env.VITE_MOBILE_LOCAL_WORKSPACE_APP = localApp
    return createMobileViteConfig(app, () => []).css.postcss?.plugins ?? []
  } finally {
    for (const key of ['MOBILE_X_PROJECT', 'UNI_PLATFORM', 'VITE_MOBILE_LOCAL_WORKSPACE_APP']) {
      if (before[key] === undefined) delete process.env[key]
      else process.env[key] = before[key]
    }
  }
}

test('H5, Android and HarmonyOS resolve every Pro and Wot icon to the same embedded glyph', async t => {
  const app = prepareFixture(t)
  const embedsWot = plugin => plugin.postcssPlugin === 'mobile-pro-web-wot-icons'
  assert.equal(cssPlugins(app, 'mp-weixin', 'fixture').some(embedsWot), false)
  assert.equal(cssPlugins(app, 'h5', 'note').some(embedsWot), false)
  const standalone = prepareFixture(t, 'supabase-mobile-note')
  assert.equal(cssPlugins(standalone, 'h5').some(embedsWot), false)
  const plugins = cssPlugins(app, 'h5')
  assert.ok(plugins.some(embedsWot))
  const { css } = compileString('@use "iconfont.scss"; @use "icons.scss"; @include icons.embed();', {
    loadPaths: [wot, join(core, 'src/styles/base')],
  })
  const web = await postcss(plugins).process(css, { from: join(wot, 'wd-icon.vue') })
  assert.doesNotMatch(web.css, /at\.alicdn\.com|iconfont\.ttf/)
  const faces = new Map()
  web.root.walkAtRules('font-face', rule => {
    const name = rule.nodes.find(n => n.prop === 'font-family').value.replace(/['"]/g, '')
    assert.ok(!faces.has(name), 'Duplicate face ' + name)
    const sources = rule.nodes.filter(n => n.prop === 'src')
    assert.equal(sources.length, 1)
    const match = /data:font\/ttf;base64,([\w+/=]+)/.exec(sources[0].value)
    assert.ok(match, 'Missing embedded face ' + name)
    faces.set(name, Buffer.from(match[1], 'base64'))
  })
  const pro = faces.get('Mobile Pro Icons')
  const wd = faces.get('wd-icons')
  assert.ok(pro.equals(readFileSync(join(core, 'assets/fonts/mobile-pro-icons.ttf'))))
  assert.ok(wd.equals(readFileSync(join(wot, 'iconfont.ttf'))))

  const bootstrap = read(require.resolve('bootstrap-icons/font/bootstrap-icons.css'))
  const codes = new Map([...bootstrap.matchAll(/\.bi-([\w-]+)::before\s*\{\s*content:\s*"\\([\da-f]+)"/gi)]
    .map(([, name, hex]) => [name, String.fromCodePoint(parseInt(hex, 16))]))
  const manifest = JSON.parse(read(join(core, 'assets/fonts/icon-manifest.json')))
  assert.deepEqual(iconGlyphs, Object.fromEntries(Object.entries(manifest).map(([key, name]) => [key, codes.get(name)])))
  const wotGlyphs = {}
  web.root.walkRules(/^\.wd-icon-/, rule => {
    const name = /^\.wd-icon-([\w-]+)::?before$/.exec(rule.selector)?.[1]
    if (!name) return
    const char = rule.nodes.find(n => n.prop === 'content').value.slice(1, -1)
    wotGlyphs[name] = char.startsWith('\\') ? String.fromCodePoint(parseInt(char.slice(1), 16)) : char
  })
  assert.ok(Object.keys(wotGlyphs).length >= 300)
  checkGlyphs(pro, iconGlyphs)
  checkGlyphs(wd, wotGlyphs)

  for (const platform of ['app-android', 'app-harmony']) {
    const project = prepareXProject(app, platform)
    assert.ok(pro.equals(readFileSync(join(project, 'static/fonts/mobile-pro-icons.ttf'))), platform)
    assert.ok(wd.equals(readFileSync(join(project, 'static/fonts/wd-icons.ttf'))), platform)
    for (const face of textFonts('tms-sc')) {
      const bytes = readFileSync(join(project, 'static/fonts', face))
      assert.ok(bytes.equals(readFileSync(join(core, 'assets/fonts', face))), platform + ' ' + face)
      checkGlyphs(bytes, { label: '工', value: '8', mixed: 'A', currency: '￥', percent: '%' })
    }
    const mapping = read(join(project, '_wot/components/wd-icon/glyphs.ts'))
    assert.deepEqual(JSON.parse(mapping.slice(mapping.indexOf(' = ') + 3)), wotGlyphs, platform)
    assert.equal(read(join(project, '_mobile-core/icons.ts')), read(join(core, 'src/assets/icons/icons.ts')), platform)
  }
})
