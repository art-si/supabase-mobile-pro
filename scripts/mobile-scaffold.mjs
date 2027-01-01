import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { readMobilePages } from './mobile-pages.mjs'

function isFixedProSource(source) {
  return typeof source === 'string' && (
    /^https:\/\/[^\s?#]+\/[a-f0-9]{40}(?:\.tar\.gz)?$/i.test(source) ||
    /^file:.+\.(?:tgz|tar\.gz)$/i.test(source)
  )
}

export function checkMobileScaffold(applicationRoot, { bundleName, dependencies } = {}) {
  const read = name => JSON.parse(readFileSync(join(applicationRoot, name), 'utf8'))
  const pkg = read('package.json')
  assert.ok(isFixedProSource(pkg.dependencies?.['supabase-mobile-pro']), '请固定 Pro 源码包或本地归档。')
  if (dependencies) {
    assert.deepEqual(Object.keys(pkg.dependencies).sort(), [...dependencies].sort(), '请核对应用依赖白名单。')
  }
  const recipe = read('mobile-x.json')
  assert.ok(recipe.platforms?.includes('app-harmony') && recipe.manifest?.['uni-app-x']?.vapor === true,
    '请检查 mobile-x.json 的鸿蒙目标和 Vapor 渲染器。')
  if (bundleName) {
    assert.equal(recipe.manifest['app-harmony']?.distribute?.bundleName, bundleName, '请核对该应用登记的鸿蒙包名。')
  }
  const pages = readMobilePages(join(applicationRoot, 'src')).map(page => page.route)
  assert.ok(pages.length > 0, '请在 src/pages.json 中注册页面。')
  assert.equal(new Set(pages).size, pages.length, '存在重复页面路由。')
  const src = resolve(applicationRoot, 'src')
  for (const page of pages) {
    assert.ok(typeof page === 'string' && page.length > 0 && !isAbsolute(page), '页面路由须为源码目录内的相对路径。')
    const base = resolve(src, page)
    const name = relative(src, base)
    assert.ok(name && name !== '..' && !name.startsWith('..' + sep) && !isAbsolute(name), '页面路由超出 src。')
    const segments = page.split('/')
    let directory = src
    for (const segment of segments.slice(0, -1)) {
      assert.ok(segment && segment !== '.' && segment !== '..' && readdirSync(directory).includes(segment),
        '缺少注册页面目录或大小写不匹配 ' + page)
      directory = join(directory, segment)
    }
    const files = readdirSync(directory, { withFileTypes: true })
    assert.ok(files.some(file => file.isFile() && [segments.at(-1) + '.vue', segments.at(-1) + '.uvue'].includes(file.name)),
      '缺少注册页面或大小写不匹配 ' + page)
  }
  return { pkg, recipe, pages }
}

export function scaffoldMobileApp(platformRoot, target, source) {
  if (!target || !source) throw new Error('用法：mobile-pro init <新目录> --pro <固定包地址或 file: 路径>')
  const directory = resolve(target)
  const name = basename(directory)
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(name)) throw new Error('项目目录名仅可用小写字母、数字和连字符。')
  if (!isFixedProSource(source)) throw new Error('请使用固定到完整提交 SHA 的 HTTPS 源码包，或本地 file:*.tgz / file:*.tar.gz。')
  const input = join(platformRoot, 'templates/starter')
  const platform = JSON.parse(readFileSync(join(platformRoot, 'package.json'), 'utf8'))
  const targets = JSON.parse(readFileSync(join(input, 'mobile-x.json'), 'utf8')).platforms
  // Refuse an existing directory before copying any files.
  if (existsSync(directory)) throw new Error(`目录已存在，不会覆盖：${directory}`)
  mkdirSync(directory)
  for (const entry of readdirSync(input)) {
    if (entry === 'tsconfig.json') {
      const { compilerOptions: { paths }, include } = JSON.parse(readFileSync(join(input, entry), 'utf8'))
      // Paths and include resolve relative to the consuming app.
      writeFileSync(join(directory, entry), JSON.stringify({
        extends: 'supabase-mobile-pro/templates/starter/tsconfig.json',
        compilerOptions: { paths },
        include
      }, null, 2) + '\n')
      continue
    }
    cpSync(join(input, entry), join(directory, entry), { recursive: true, force: false, errorOnExist: true })
  }
  const entry = join(directory, 'src/main.ts')
  const mobileConfig = join(directory, 'mobile-x.json')
  const recipe = JSON.parse(readFileSync(mobileConfig, 'utf8'))
  recipe.androidDebug = { bundle: 'dev.mobileworkspace.app_' + name.replaceAll('-', '_') + '.debug' }
  writeFileSync(mobileConfig, JSON.stringify(recipe, null, 2) + '\n')
  writeFileSync(entry, readFileSync(entry, 'utf8').replace('mobile-starter.display.v1', name + '.display.v1'))
  writeFileSync(join(directory, '.gitignore'), 'node_modules/\ndist/\n.agents/skills/\nsrc/_mobile-core/\nsrc/static/fonts/\nsrc/static/mobile-core/\n.env.local\n.env.*.local\n')
  writeFileSync(join(directory, 'package.json'), JSON.stringify({
    name,
    private: true,
    type: 'module',
    packageManager: platform.packageManager,
    engines: platform.engines,
    scripts: {
      'postinstall': 'mobile-pro design --link',
      'check:scaffold': 'mobile-pro check-scaffold',
      'dev:h5': 'mobile-pro uni -p h5 --host',
      'dev:mp-weixin': 'mobile-pro uni -p mp-weixin',
      'typecheck': 'mobile-pro typecheck --noEmit --pretty false',
      'build:h5': 'mobile-pro uni build -p h5 --outDir docs',
      'build:mp-weixin': 'mobile-pro uni build -p mp-weixin',
      'build:native:android': 'mobile-pro x build app-android',
      'build:native:harmony': 'mobile-pro x build app-harmony',
      'build:android': 'mobile-pro x build app-android',
      'build:harmony': 'mobile-pro x build app-harmony',
      ...Object.fromEntries(targets.map((target) => ['build:x:' + target, 'mobile-pro x build ' + target]))
    },
    dependencies: { 'supabase-mobile-pro': source }
  }, null, 2) + '\n')
  return directory
}
