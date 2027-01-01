import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'

const scratch = resolve(tmpdir())
let root
const index = '1111111111111111111111111111111111111111'
const invoke = (exe, args, cwd = root, env = process.env) => spawnSync(exe, args, { cwd, env, encoding: 'utf8' })
const git = (...args) => {
  const result = invoke('git', args)
  assert.equal(result.status, 0, result.stderr)
}
function execute(...args) {
  const result = invoke(process.execPath, ['scripts/modules.mjs', ...args])
  assert.equal(result.status, 0, result.stderr)
  return result.stdout
}
function fixture(alias, { registered = true, checkout = true, scripts = {} } = {}) {
  const name = alias === 'driver' ? 'supabase-mobile-tms-driver' : 'supabase-mobile-' + alias
  const path = 'modules/' + name
  const dir = join(root, path)
  if (checkout) {
    mkdirSync(dir, { recursive: true })
    if (!registered) mkdirSync(join(dir, '.git'))
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, scripts }))
    writeFileSync(join(dir, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n')
  }
  if (registered) {
    git('config', '-f', '.gitmodules', 'submodule.' + path + '.path', path)
    git('update-index', '--add', '--cacheinfo', '160000,' + index + ',' + path)
  }
}

before(() => {
  root = mkdtempSync(join(scratch, 'mobile-modules-test-'))
  git('init', '-q')
  mkdirSync(join(root, 'scripts'))
  copyFileSync(resolve(import.meta.dirname, '../modules.mjs'), join(root, 'scripts', 'modules.mjs'))
  copyFileSync(resolve(import.meta.dirname, '../consumer.mjs'), join(root, 'scripts', 'consumer.mjs'))
  copyFileSync(resolve(import.meta.dirname, '../dev-h5-workspace-local.mjs'), join(root, 'scripts', 'dev-h5-workspace-local.mjs'))
  const shared = { 'dev:h5': 'starter h5', typecheck: 'checker', 'build:h5': 'builder', 'build:mp-weixin': 'mobile-pro uni build -p mp-weixin' }
  fixture('driver', { scripts: { ...shared, 'dev:h5': 'mobile-pro uni -p h5 --host 0.0.0.0' } })
  fixture('note', { scripts: { ...shared, 'dev:h5': 'uni -p h5 --host' } })
  fixture('fishing', { scripts: {
    ...shared, 'dev:h5': 'mobile-pro uni -p h5 --host 0.0.0.0',
    'build:x:app-android': 'mobile-pro x build app-android',
    'build:x:app-harmony': 'mobile-pro x build app-harmony'
  } })
  fixture('workspace', { scripts: {
    ...shared, 'dev:h5': 'mobile-pro uni -p h5 --host', 'dev:mp-weixin': 'explicit weixin preview'
  } })
  fixture('mdm', { registered: false, scripts: shared })
  fixture('wms', { registered: false, scripts: { ...shared, 'build:mp-weixin': 'other-runtime build vapor' } })
  // A declaration alone is not yet a Git-linked child.
  git('config', '-f', '.gitmodules', 'submodule.modules/supabase-mobile-mdm.path', 'modules/supabase-mobile-mdm')
})

after(() => {
  if (root && dirname(resolve(root)) === scratch && basename(root).startsWith('mobile-modules-test-'))
    rmSync(root, { recursive: true, force: true })
})

test('lists registered and trusted local-only apps without treating a stale declaration as a gitlink', () => {
  const list = execute('list')
  assert.match(list, /driver\s+已登记/)
  assert.match(list, /fishing\s+已登记/)
  assert.match(list, /workspace\s+已登记/)
  assert.match(list, /mdm\s+仅本机/)
  assert.doesNotMatch(list, /pmis\s/)
})

test('batch install freezes lockfiles and includes local-only apps only when requested', () => {
  const defaults = execute('install', '--dry-run')
  assert.equal(defaults.match(/pnpm install --frozen-lockfile/g).length, 4)
  assert.doesNotMatch(defaults, /仅本机/)
  const full = execute('install', '--include-local', '--dry-run')
  assert.equal(full.match(/pnpm install --frozen-lockfile/g).length, 6)
  assert.match(full, /supabase-mobile-mdm \| 仅本机/)
})

test('explicit dev commands pass port flags and preserve version-compatible WeChat commands', () => {
  assert.match(execute('dev:h5', 'mdm', '--dry-run', '--port', '5180'), /pnpm run dev:h5 --port 5180/)
  assert.match(execute('dev:mp-weixin', 'workspace', '--dry-run'), /pnpm run dev:mp-weixin/)
  assert.match(execute('dev:mp-weixin', 'driver', '--dry-run'), /pnpm exec mobile-pro uni -p mp-weixin/)
  const unsupported = invoke(process.execPath, ['scripts/modules.mjs', 'dev:mp-weixin', 'wms', '--dry-run'])
  assert.equal(unsupported.status, 1)
  assert.match(unsupported.stderr, /未配置 dev:mp-weixin/)
})

test('implicit build excludes Note and orders all H5 jobs before WeChat', () => {
  const logged = execute('build', '--dry-run')
  assert.doesNotMatch(logged, /supabase-mobile-note/)
  assert.match(logged, /supabase-mobile-fishing.*pnpm run build:h5/)
  assert.equal(logged.match(/pnpm run build:h5/g).length, 3)
  assert.equal(logged.match(/pnpm run build:mp-weixin/g).length, 3)
  assert.ok(logged.lastIndexOf('build:h5') < logged.indexOf('build:mp-weixin'))
  assert.doesNotMatch(execute('build:h5', 'note', '--dry-run'), /dist[\\/]build[\\/]h5/)
  assert.match(execute('build:h5', 'workspace', '--outDir=QA H5', '--dry-run'), /workspace[\\/]QA H5/)
})

test('selected applications are validated before dispatch and no absent alias silently runs a batch', () => {
  const missing = invoke(process.execPath, ['scripts/modules.mjs', 'typecheck', 'pmis', '--dry-run'])
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /此检出中不存在/)
  const unknown = invoke(process.execPath, ['scripts/modules.mjs', 'dev:h5', 'unknown', '--dry-run'])
  assert.equal(unknown.status, 1)
  assert.match(unknown.stderr, /未识别应用/)
})

test('runs each child in its own directory; only Note uses its standalone runtime', () => {
  const fake = join(root, 'fake-pnpm.mjs')
  writeFileSync(fake, 'console.log(JSON.stringify({cwd:process.cwd(), argv:process.argv.slice(2), pro:process.env.MOBILE_PRO_ROOT, out:process.env.UNI_OUTPUT_DIR}))')
  const env = { ...process.env, npm_execpath: fake, npm_config_user_agent: 'pnpm/test' }
  delete env.UNI_OUTPUT_DIR
  for (const alias of ['workspace', 'note', 'fishing']) {
    const result = invoke(process.execPath, ['scripts/modules.mjs', 'build:h5', alias, '--outDir', 'QA'], root, env)
    assert.equal(result.status, 0, result.stderr)
    const observed = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1))
    assert.equal(observed.cwd, join(root, 'modules', 'supabase-mobile-' + alias))
    assert.deepEqual(observed.argv, ['run', 'build:h5'])
    assert.equal(observed.out, join(observed.cwd, 'QA'))
    assert.equal(observed.pro, alias === 'note' ? undefined : root)
  }
  const defaultNote = invoke(process.execPath, ['scripts/modules.mjs', 'build:h5', 'note'], root, env)
  assert.equal(defaultNote.status, 0, defaultNote.stderr)
  const observed = JSON.parse(defaultNote.stdout.trim().split(/\r?\n/).at(-1))
  assert.equal(observed.out, undefined)
})

test('installed Pro checks use each consumer package even under modules and never pass the flag to pnpm', () => {
  const runner = join(root, 'read-runtime.mjs')
  writeFileSync(runner, `
    import { resolveMobileProRoot } from './scripts/consumer.mjs'
    console.log(JSON.stringify({ pro: resolveMobileProRoot(process.cwd()), argv: process.argv.slice(2) }))
  `)
  writeFileSync(join(root, 'scripts/mobile-runtime.mjs'), '')
  const env = { ...process.env, npm_execpath: runner, npm_config_user_agent: 'pnpm/test', MOBILE_PRO_ROOT: root }
  delete env.UNI_OUTPUT_DIR
  const apps = ['fishing', 'workspace']
  const installs = apps.map(name => join(root, 'modules/supabase-mobile-' + name, 'node_modules/supabase-mobile-pro'))
  for (const pro of installs) {
    mkdirSync(join(pro, 'scripts'), { recursive: true })
    writeFileSync(join(pro, 'scripts/mobile-runtime.mjs'), '')
  }
  for (const command of ['typecheck', 'build:h5']) {
    const args = ['scripts/modules.mjs', command, ...apps, '--installed-pro']
    const result = invoke(process.execPath, args, root, env)
    assert.equal(result.status, 0, result.stderr)
    const rows = result.stdout.split(/\r?\n/).filter(line => line.startsWith('{')).map(line => JSON.parse(line))
    assert.deepEqual(rows, installs.map(pro => ({ pro: realpathSync(pro), argv: ['run', command] })))
  }
  const absent = invoke(process.execPath, ['scripts/modules.mjs', 'typecheck', 'fishing', 'driver', '--installed-pro'], root, env)
  assert.equal(absent.status, 1)
  assert.match(absent.stderr, /modules:install driver/)
  assert.equal(absent.stdout, '')
  const modules = join(root, 'modules/supabase-mobile-tms-driver/node_modules')
  mkdirSync(modules, { recursive: true })
  symlinkSync(root, join(modules, 'supabase-mobile-pro'), 'junction')
  const linked = invoke(process.execPath, ['scripts/modules.mjs', 'typecheck', 'driver', '--installed-pro'], root, env)
  assert.equal(linked.status, 1)
  assert.match(linked.stderr, /modules:install driver/)
  const plan = execute('typecheck', '--installed-pro', '--dry-run')
  assert.doesNotMatch(plan, /supabase-mobile-note|--installed-pro/)
  assert.match(plan, /子仓已安装的 Pro/)
})

test('a standalone pnpm executable receives the subcommand directly', () => {
  const app = join(root, 'modules', 'supabase-mobile-fishing')
  // Use Node as a real executable accepting "run typecheck" on every platform.
  writeFileSync(join(app, 'run'), 'console.log("native command: " + process.argv[2])')
  const env = { ...process.env, npm_execpath: process.execPath, npm_config_user_agent: 'pnpm/test' }
  const result = invoke(process.execPath, ['scripts/modules.mjs', 'typecheck', 'fishing'], root, env)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /native command: typecheck/)
})

test('native builds dispatch only the selected Vapor target and propagate failures without a web fallback', () => {
  const scripts = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).scripts
  const fake = join(root, 'native-pnpm.mjs')
  writeFileSync(fake, 'console.log(JSON.stringify(process.argv.slice(2))); process.exitCode = 37')
  const env = { ...process.env, npm_execpath: fake, npm_config_user_agent: 'pnpm/test' }
  for (const target of ['android', 'harmony']) {
    const [command, ...args] = scripts['build:native:' + target].split(' ')
    assert.equal(command, 'node')
    const result = invoke(process.execPath, [...args, 'fishing'], root, env)
    assert.equal(result.status, 37, result.stderr)
    assert.deepEqual(JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1)), ['run', 'build:x:app-' + target])
    assert.doesNotMatch(result.stdout, /build:h5|native:sync|cap sync/)
    const unsupported = invoke(process.execPath, [...args, 'note'], root, env)
    assert.equal(unsupported.status, 1)
    assert.match(unsupported.stderr, /未配置 build:x:app-/)
    assert.doesNotMatch(unsupported.stdout, /pnpm run/)
  }
})

test('batch rejects a shared output before spawning any child', () => {
  const absolute = join(root, 'shared-qa')
  const relative = join('..', 'shared-qa')
  const env = { ...process.env }
  delete env.UNI_OUTPUT_DIR
  for (const outDir of [absolute, relative]) {
    const result = invoke(process.execPath, ['scripts/modules.mjs', 'build:h5', '--outDir', outDir, '--dry-run'], root, env)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /构建产物目录重叠/)
    assert.doesNotMatch(result.stdout, /pnpm run/)
  }
  const inherited = invoke(process.execPath, ['scripts/modules.mjs', 'build:h5', '--dry-run'], root, { ...env, UNI_OUTPUT_DIR: absolute })
  assert.equal(inherited.status, 1)
  assert.match(inherited.stderr, /构建产物目录重叠/)
  assert.doesNotMatch(inherited.stdout, /pnpm run/)

  const independent = invoke(process.execPath, ['scripts/modules.mjs', 'build:h5', '--outDir', 'dist/qa', '--dry-run'], root, env)
  assert.equal(independent.status, 0, independent.stderr)
  assert.match(independent.stdout, /tms-driver[\\/]dist[\\/]qa/)
  assert.match(independent.stdout, /workspace[\\/]dist[\\/]qa/)
})

test('batch resolves links before comparing output locations', () => {
  const physical = join(root, 'modules', 'supabase-mobile-tms-driver', 'qa-link')
  mkdirSync(physical)
  const indirect = join(root, 'modules', 'supabase-mobile-workspace', 'qa-link')
  symlinkSync(physical, indirect, process.platform === 'win32' ? 'junction' : 'dir')
  const result = invoke(process.execPath, ['scripts/modules.mjs', 'build:h5', '--outDir', 'qa-link/report', '--dry-run'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /构建产物目录重叠/)
})
test('explicit batch aliases are consumed in order and are never forwarded as install package names', () => {
  const plan = execute('install', 'workspace', 'driver', 'mdm', '--dry-run', '--reporter', 'append-only')
  const lines = plan.trim().split(/\r?\n/)
  assert.equal(lines.length, 3)
  assert.match(lines[0], /supabase-mobile-workspace/)
  assert.match(lines[1], /supabase-mobile-tms-driver/)
  assert.match(lines[2], /supabase-mobile-mdm/)
  for (const line of lines) assert.match(line, /pnpm install --frozen-lockfile --reporter append-only$/)

  const checks = execute('typecheck', 'mdm', 'workspace', '--dry-run').trim().split(/\r?\n/)
  assert.equal(checks.length, 2)
  assert.match(checks[0], /supabase-mobile-mdm.*pnpm run typecheck$/)
  assert.match(checks[1], /supabase-mobile-workspace.*pnpm run typecheck$/)
})

test('invalid or repeated aliases and ambiguous install package arguments fail before dispatch', () => {
  for (const [arguments_, diagnostic] of [
    [['install', 'workspace', 'accidental-package', '--dry-run'], /未识别应用/],
    [['install', 'workspace', '--offline', 'accidental-package', '--dry-run'], /不能传包名/],
    [['install', 'workspace', '--', 'accidental-package', '--dry-run'], /不能传包名/],
    [['typecheck', 'workspace', 'workspace', '--dry-run'], /重复指定应用/],
    [['dev:h5', 'workspace', 'driver', '--dry-run'], /只接受一个应用/]
  ]) {
    const result = invoke(process.execPath, ['scripts/modules.mjs', ...arguments_])
    assert.equal(result.status, 1)
    assert.match(result.stderr, diagnostic)
    assert.doesNotMatch(result.stdout, /pnpm (run|install)/)
  }
})

test('an explicit H5 host replaces the built-in LAN flag for standard Pro and Note recipes', () => {
  const loopback = execute('dev:h5', 'workspace', '--host', '127.0.0.1', '--port', '53427', '--strictPort', '--dry-run')
  assert.match(loopback, /mobile-cli\.mjs uni -p h5 --port 53427 --strictPort --host 127\.0\.0\.1/)
  assert.equal(loopback.match(/--host/g).length, 1)
  assert.match(execute('dev:h5', 'workspace', '--dry-run'), /mobile-cli\.mjs uni -p h5 --host\s*$/)
  assert.match(execute('dev:h5', 'driver', '--host=::1', '--dry-run'), /mobile-cli\.mjs uni -p h5 --host=::1/)
  assert.match(execute('dev:h5', 'note', '--host=localhost', '--dry-run'), /pnpm exec uni -p h5 --host=localhost/)
})

test('repeated user H5 host flags keep the last selection without a duplicate', () => {
  const plan = execute('dev:h5', 'workspace', '--', '--host=0.0.0.0', '--host', '127.0.0.1', '--dry-run')
  assert.match(plan, /mobile-cli\.mjs uni -p h5 --host 127\.0\.0\.1\s*$/)
  assert.equal(plan.match(/--host/g).length, 1)
  assert.doesNotMatch(plan, /--host=0\.0\.0\.0/)
})

test('workspace restarts from npm without nested batch shims and keeps local preview opt-in', () => {
  const scripts = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).scripts
  const cwd = join(root, 'modules/supabase-mobile-workspace')
  const cli = join(cwd, 'node_modules/supabase-mobile-pro/scripts/mobile-cli.mjs')
  mkdirSync(dirname(cli), { recursive: true })
  writeFileSync(cli, 'console.log(JSON.stringify({ cwd:process.cwd(), argv:process.argv.slice(2), pro:process.env.MOBILE_PRO_ROOT, local:process.env.MOBILE_WORKSPACE_LOCAL_SOURCE_PREVIEW }))')
  const env = { ...process.env, npm_execpath: 'unused-npm-cli.js', npm_config_user_agent: 'npm/test' }
  delete env.MOBILE_WORKSPACE_LOCAL_SOURCE_PREVIEW
  for (const suffix of ['', ':local', '']) {
    const [command, ...args] = scripts['dev:h5:workspace' + suffix].split(' ')
    assert.equal(command, 'node')
    const result = invoke(process.execPath, [...args, '--port', '5188'], root, env)
    assert.equal(result.status, 0, result.stderr)
    const actual = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1))
    assert.equal(actual.cwd, cwd)
    assert.equal(actual.pro, root)
    assert.equal(actual.local, suffix ? '1' : undefined)
    assert.deepEqual(actual.argv, ['uni', '-p', 'h5', '--host', '--port', '5188'])
  }
})

test('a new registered consumer joins list and batch checks without a second registry', () => {
  fixture('future-team', { scripts: { typecheck: 'checker' } })
  fixture('untrusted', { registered: false, scripts: { typecheck: 'checker' } })
  assert.match(execute('list'), /future-team\s+已登记/)
  const plan = execute('typecheck', '--include-local', '--dry-run')
  assert.match(plan, /supabase-mobile-future-team.*pnpm run typecheck/)
  assert.doesNotMatch(plan, /untrusted/)
})
