import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { linkMobileDesign } from '../mobile-design.mjs'
import { checkMobileScaffold, scaffoldMobileApp } from '../mobile-scaffold.mjs'

const platform = resolve(import.meta.dirname, '../..')
test('new mobile apps get shared glass controls with independent storage', t => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-glass-starter-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const name of ['first-app', 'second-app']) {
    const dir = scaffoldMobileApp(platform, join(root, name), 'file:../local-pro.tgz')
    const { pages } = checkMobileScaffold(dir)
    assert.ok(pages.includes('pages/home/index'))
    const ignored = readFileSync(join(dir, '.gitignore'), 'utf8').split(/\r?\n/)
    for (const generated of ['src/_mobile-core/', 'src/static/fonts/', 'src/static/mobile-core/']) {
      assert.ok(ignored.includes(generated), 'missing generated directory ' + generated)
    }
    assert.throws(() => checkMobileScaffold(dir, { bundleName: 'wrong.bundle' }), /鸿蒙包名/)
    assert.throws(() => checkMobileScaffold(dir, { dependencies: [] }), /依赖白名单/)
    const entry = readFileSync(join(dir, 'src/main.ts'), 'utf8')
    assert.ok(entry.includes("glassStorage: '" + name + ".display.v1'"))
    const tsconfig = JSON.parse(readFileSync(join(dir, 'tsconfig.json'), 'utf8'))
    const preset = JSON.parse(readFileSync(join(platform, 'templates/starter/tsconfig.json'), 'utf8'))
    assert.deepEqual(tsconfig, {
      extends: 'supabase-mobile-pro/templates/starter/tsconfig.json',
      compilerOptions: { paths: preset.compilerOptions.paths },
      include: preset.include
    })
    assert.equal(JSON.parse(readFileSync(join(dir, 'mobile-x.json'), 'utf8')).nativeGlass, true)
  }
})

test('the public scaffold check validates registered subpackage pages', t => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-scaffold-pages-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dir = scaffoldMobileApp(platform, join(root, 'starter'), 'file:../local-pro.tgz')
  const manifest = join(dir, 'src/pages.json')
  const routes = JSON.parse(readFileSync(manifest, 'utf8'))
  const page = routes.pages[0].path
  const index = page.lastIndexOf('/')
  routes.subPackages = [{ root: page.slice(0, index), pages: [{ path: page.slice(index + 1) }] }]
  writeFileSync(manifest, JSON.stringify(routes))
  assert.throws(() => checkMobileScaffold(dir), /重复页面/)
  routes.subPackages[0].pages[0].path = 'Index'
  writeFileSync(manifest, JSON.stringify(routes))
  assert.throws(() => checkMobileScaffold(dir), /大小写不匹配/)
  routes.subPackages[0].root = 'pages/Home'
  routes.subPackages[0].pages[0].path = 'index'
  writeFileSync(manifest, JSON.stringify(routes))
  assert.throws(() => checkMobileScaffold(dir), /大小写不匹配/)
  routes.subPackages[0].root = page.slice(0, index)
  routes.subPackages[0].pages[0].path = 'missing'
  writeFileSync(manifest, JSON.stringify(routes))
  assert.throws(() => checkMobileScaffold(dir), /缺少注册页面/)
})
const files = [
  'scripts/mobile-cli.mjs',
  'scripts/consumer.mjs',
  'scripts/mobile-design.mjs',
  '.agents/skills/mobile-platform/SKILL.md',
  '.agents/skills/uni-app-x-compatibility/SKILL.md',
  '.agents/skills/mobile-keyboard/SKILL.md',
  '.agents/skills/mobile-liquid-glass/SKILL.md',
  '.agents/skills/mobile-platform/sources.json'
]

test('design uses the CLI package, not a different workspace runtime', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-pro-design-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'scripts'))
  writeFileSync(join(root, 'scripts/mobile-runtime.mjs'), '// An older Pro checkout.')
  const app = join(root, 'modules', 'consumer')
  const installed = join(app, 'node_modules', 'supabase-mobile-pro')
  for (const path of files) {
    const target = join(installed, path)
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(join(platform, path), target)
  }
  const args = [join(installed, 'scripts/mobile-cli.mjs'), 'design']
  for (const override of ['', root]) {
    const output = execFileSync(process.execPath, args, {
      cwd: app,
      env: { ...process.env, MOBILE_PRO_ROOT: override },
      encoding: 'utf8'
    })
    assert.equal(output.split(/\r?\n/)[0], join(installed, '.agents/skills/mobile-platform/SKILL.md'))
    assert.match(output, /apple-design: https:\/\/github\.com\//)
    assert.match(output, /impeccable: https:\/\/github\.com\//)
    assert.match(output, /ponytail: https:\/\/github\.com\//)
  }
  execFileSync(process.execPath, [...args, '--link'], { cwd: app, encoding: 'utf8' })
  assert.equal(realpathSync(join(app, '.agents/skills')), realpathSync(join(installed, '.agents/skills')))
  const linked = join(app, '.agents/skills')
  assert.match(readFileSync(join(linked, 'mobile-platform/SKILL.md'), 'utf8'), /\.\.\/mobile-liquid-glass\/SKILL.md/)
  assert.match(readFileSync(join(linked, 'mobile-platform/SKILL.md'), 'utf8'), /mobile-keyboard\/SKILL.md/)
  assert.match(readFileSync(join(linked, 'mobile-platform/SKILL.md'), 'utf8'), /uni-app-x-compatibility\/SKILL.md/)
  assert.match(readFileSync(join(linked, 'uni-app-x-compatibility/SKILL.md'), 'utf8'), /name: uni-app-x-compatibility/)
  assert.match(readFileSync(join(linked, 'mobile-keyboard/SKILL.md'), 'utf8'), /name: mobile-keyboard/)
  assert.match(readFileSync(join(linked, 'mobile-liquid-glass/SKILL.md'), 'utf8'), /name: mobile-liquid-glass/)
})

test('skill link follows one canonical library, is repeatable and retargets a pin upgrade', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-pro-skills-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const app = join(root, 'app')
  mkdirSync(app)
  for (const version of ['old', 'new']) {
    const library = join(root, version, '.agents/skills/uniapp/references')
    mkdirSync(library, { recursive: true })
    writeFileSync(join(library, 'quality.md'), version)
  }
  const link = linkMobileDesign(join(root, 'old'), app)
  assert.ok(lstatSync(link).isSymbolicLink())
  assert.equal(readFileSync(join(link, 'uniapp/references/quality.md'), 'utf8'), 'old')
  assert.equal(linkMobileDesign(join(root, 'old'), app), link)
  linkMobileDesign(join(root, 'new'), app)
  assert.equal(readFileSync(join(link, 'uniapp/references/quality.md'), 'utf8'), 'new')
  assert.equal(readFileSync(join(root, 'old/.agents/skills/uniapp/references/quality.md'), 'utf8'), 'old')
  assert.equal(linkMobileDesign(join(root, 'new'), join(root, 'new')), join(root, 'new/.agents/skills'))
})

test('linking refuses unmigrated local skills and a redirected agents directory', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-pro-skills-guard-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const app = join(root, 'app')
  mkdirSync(join(root, 'pro/.agents/skills'), { recursive: true })
  mkdirSync(join(app, '.agents/skills'), { recursive: true })
  const local = join(app, '.agents/skills/SKILL.md')
  writeFileSync(local, 'preserve local instructions')
  assert.throws(() => linkMobileDesign(join(root, 'pro'), app), /不会覆盖/)
  assert.equal(readFileSync(local, 'utf8'), 'preserve local instructions')
  const redirected = join(root, 'redirected')
  mkdirSync(redirected)
  symlinkSync(join(app, '.agents'), join(redirected, '.agents'), process.platform === 'win32' ? 'junction' : 'dir')
  assert.throws(() => linkMobileDesign(join(root, 'pro'), redirected), /普通目录/)
})
