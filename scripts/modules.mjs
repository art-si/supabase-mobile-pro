import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { installedMobileProRoot } from './consumer.mjs'

const root = resolve(import.meta.dirname, '..')
const modulesRoot = resolve(root, 'modules')
// Only these legacy aliases may also refer to unregistered local checkouts.
const localAliases = [
  'driver', 'shipper', 'smis', 'note', 'fishing', 'workspace', 'platform', 'tms', 'vms',
  'mdm', 'fms', 'hr', 'wms', 'mes', 'scm', 'pmis'
]
const moduleNames = { driver: 'supabase-mobile-tms-driver', shipper: 'supabase-mobile-tms-shipper' }
const standalonePro = new Set(['note'])
const batchCommands = new Set(['install', 'typecheck', 'build', 'build:h5', 'build:mp-weixin'])
const installValueOptions = new Set(['--reporter', '--network-concurrency', '--child-concurrency', '--registry', '--store-dir', '--loglevel'])

function registeredPaths() {
  if (!existsSync(resolve(root, '.gitmodules'))) return new Set()
  const result = spawnSync('git', ['config', '--null', '--file', '.gitmodules', '--get-regexp', '^submodule\\..*\\.path$'], {
    cwd: root, encoding: 'utf8'
  })
  if (result.error) throw result.error
  if (result.status !== 0 && result.status !== 1)
    throw new Error('无法读取 .gitmodules：' + result.stderr.trim())
  const paths = result.stdout.split('\0').filter(Boolean).map(line => line.slice(line.indexOf('\n') + 1))
  const index = spawnSync('git', ['ls-files', '--stage', '-z', '--', 'modules'], { cwd: root, encoding: 'utf8' })
  if (index.error) throw index.error
  if (index.status !== 0) throw new Error('无法读取子模块的 Git 登记：' + index.stderr.trim())
  const gitlinks = new Set(index.stdout.split('\0').filter(line => /^160000 \S+ 0\t/.test(line))
    .map(line => line.slice(line.indexOf('\t') + 1)))
  return new Set(paths.filter(path => gitlinks.has(path)))
}

export function getApplications() {
  const registered = registeredPaths()
  const names = new Map(localAliases.map(alias => [alias, moduleNames[alias] ?? 'supabase-mobile-' + alias]))
  for (const path of registered) {
    const match = /^modules\/supabase-mobile-([a-z0-9][a-z0-9-]*)$/.exec(path)
    if (!match || Object.values(moduleNames).includes(basename(path))) continue
    const alias = match[1]
    if (names.has(alias) && names.get(alias) !== basename(path)) throw new Error('应用别名冲突：' + alias)
    names.set(alias, basename(path))
  }
  return new Map([...names].map(([alias, name]) => {
    const cwd = resolve(modulesRoot, name)
    const manifest = resolve(cwd, 'package.json')
    return [alias, { alias, name, cwd, manifest, registered: registered.has('modules/' + name), present: existsSync(manifest) }]
  }))
}

function printList(apps) {
  for (const app of apps.values()) {
    if (!app.present && !app.registered) continue
    const status = app.registered ? (app.present ? '已登记' : '已登记，未初始化') : '仅本机'
    console.log(app.alias.padEnd(12) + status + '  modules/' + app.name)
  }
}

function extractSwitch(args, flag) {
  const index = args.indexOf(flag)
  if (index === -1) return false
  args.splice(index, 1)
  return true
}

function readOutputDirectory(args, command) {
  if (command !== 'build' && !command.startsWith('build:')) return
  const index = args.findIndex(arg => arg === '--outDir' || arg.startsWith('--outDir='))
  if (index === -1) return
  if (command !== 'build:h5' && command !== 'build:mp-weixin')
    throw new Error('自定义产物目录时，请单独执行 H5 或微信小程序构建。')
  const option = args[index]
  const output = option === '--outDir' ? args[index + 1] : option.slice('--outDir='.length)
  if (!output || output.startsWith('-')) throw new Error('请为 --outDir 指定目录。')
  args.splice(index, option === '--outDir' ? 2 : 1)
  if (args.some(arg => arg === '--outDir' || arg.startsWith('--outDir=')))
    throw new Error('--outDir 只能指定一次。')
  return output
}

function physicalDestination(destination) {
  if (existsSync(destination)) return realpathSync(destination)
  const parent = dirname(destination)
  return parent === destination ? destination : resolve(physicalDestination(parent), basename(destination))
}

function containsPath(parent, child) {
  const relation = relative(parent, child)
  return relation !== '..' && !relation.startsWith('..' + sep) && !isAbsolute(relation)
}

function assertDistinctDestinations(plan) {
  const outputs = []
  for (const { app, script, env, destination } of plan) {
    if (!destination) continue
    const path = physicalDestination(env.UNI_OUTPUT_DIR)
    for (const other of outputs) {
      if (containsPath(other.path, path) || containsPath(path, other.path))
        throw new Error('构建产物目录重叠：' + other.label + ' 与 ' + app.alias + ' ' + script +
          '。请逐个执行，或为不同应用指定各自的产物目录。')
    }
    outputs.push({ path, label: app.alias + ' ' + script })
  }
}

function readManifest(app) {
  if (!app.present) {
    if (app.registered) throw new Error(app.name + ' 尚未初始化，请运行 pnpm modules:init。')
    throw new Error(app.name + ' 仅为本机工程，此检出中不存在。')
  }
  // Never dispatch from a junction or a manifest that points outside the known module.
  const directory = realpathSync(app.cwd)
  const manifest = realpathSync(app.manifest)
  if (dirname(directory) !== realpathSync(modulesRoot) || basename(directory) !== app.name ||
      dirname(manifest) !== directory || basename(manifest) !== 'package.json')
    throw new Error(app.name + ' 不是 modules 下预期的独立项目，拒绝运行。')
  const pkg = JSON.parse(readFileSync(manifest, 'utf8'))
  if (!app.registered && (!existsSync(resolve(directory, '.git')) || pkg.name !== app.name))
    throw new Error(app.name + ' 不是预期的本机 Git 工程。')
  return pkg
}

function validateInstallArguments(args) {
  // pnpm install interprets bare values as package names, not application
  // aliases. Known options can take a separate value; other options use =.
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--' || !arg.startsWith('-'))
      throw new Error('安装参数只能是选项，不能传包名；应用别名放在选项前，选项值可写成 --名称=值。')
    if (installValueOptions.has(arg) && args[i + 1] && !args[i + 1].startsWith('-')) i++
  }
}

function explicitH5HostArgs(args) {
  let host
  const rest = []
  // pnpm run accepts flags directly, but also allow an explicit initial separator.
  for (let i = args[0] === '--' ? 1 : 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--host') {
      host = [arg]
      if (args[i + 1] && !args[i + 1].startsWith('-')) host.push(args[++i])
    } else if (arg.startsWith('--host=') || arg === '--no-host') {
      host = [arg]
    } else {
      rest.push(arg)
    }
  }
  return host ? [...rest, ...host] : undefined
}

function getInvocation(app, pkg, script, args) {
  if (script === 'install') {
    if (!existsSync(resolve(app.cwd, 'pnpm-lock.yaml')))
      throw new Error(app.name + ' 缺少 pnpm-lock.yaml，请先在该工程生成并核对锁文件。')
    return ['pnpm', 'install', '--frozen-lockfile', ...args]
  }
  const recipe = pkg.scripts?.[script]
  if (script === 'dev:h5' && typeof recipe === 'string') {
    const hostArgs = explicitH5HostArgs(args)
    const standardUni = /^(mobile-pro uni|uni) -p h5(?: --host(?:[ =][A-Za-z0-9:.][A-Za-z0-9._:-]*)?)?$/.exec(recipe)
    if (standardUni && !pkg.scripts['predev:h5'] && !pkg.scripts['postdev:h5']) {
      // Nested pnpm.cmd and mobile-pro.cmd can each read a Ctrl+C confirmation
      // from the same console. Run the app's pinned CLI without either shim.
      if (standardUni[1] === 'mobile-pro uni' && !standalonePro.has(app.alias)) {
        const extra = args[0] === '--' ? args.slice(1) : args
        const cliArgs = hostArgs ? ['uni', '-p', 'h5', ...hostArgs] : [...recipe.split(' ').slice(1), ...extra]
        return ['node', 'node_modules/supabase-mobile-pro/scripts/mobile-cli.mjs', ...cliArgs]
      }
      if (hostArgs) return ['pnpm', 'exec', ...standardUni[1].split(' '), '-p', 'h5', ...hostArgs]
    }
    if (hostArgs) {
      if (/(^|\s)--(?:no-)?host(?:[=\s]|$)/.test(recipe))
        throw new Error(app.name + ' 的自定义 H5 脚本已经指定 --host，请在该子仓中修改启动参数。')
      return ['pnpm', 'run', script, ...hostArgs]
    }
  }
  if (typeof recipe === 'string') return ['pnpm', 'run', script, ...args]
  // Keep root previews usable on published revisions that predate this script.
  // Only reuse the exact classic Uni recipe; do not substitute for Vapor or other runtimes.
  if (script === 'dev:mp-weixin' && pkg.scripts?.['build:mp-weixin'] === 'mobile-pro uni build -p mp-weixin')
    return ['pnpm', 'exec', 'mobile-pro', 'uni', '-p', 'mp-weixin', ...args]
}

function run([command, ...args]) {
  const apps = getApplications()
  if (command === 'list') return printList(apps)
  if (!command || command === '--help' || command === '-h') {
    console.log('用法：pnpm modules:dispatch <命令> [应用 ...] [--dry-run] [--include-local] [--installed-pro] [子仓参数]')
    console.log('类型检查和构建可用 --installed-pro 验证子仓已安装的 Pro 包。')
    console.log('安装、检查、构建可选多个应用；启动和独立平台命令只接收一个。')
    console.log('应用清单：pnpm modules:list；默认批量仅处理已登记应用。')
    return
  }
  const dryRun = extractSwitch(args, '--dry-run')
  const includeLocal = extractSwitch(args, '--include-local')
  const installed = extractSwitch(args, '--installed-pro')
  if (installed && (args.includes('--installed-pro') || !(command === 'typecheck' || command.startsWith('build'))))
    throw new Error('--installed-pro 仅用于类型检查和构建，请指定一次。')
  const requested = new Set()
  while (args[0] && !args[0].startsWith('-')) {
    const alias = args.shift()
    if (!apps.has(alias)) throw new Error('未识别应用 ' + alias + '；用 pnpm modules:list 查看应用别名。')
    if (requested.has(alias)) throw new Error('重复指定应用 ' + alias + '。')
    requested.add(alias)
  }
  if (!batchCommands.has(command) && requested.size !== 1)
    throw new Error('此命令只接受一个应用；用 pnpm modules:list 查看应用别名。')
  if (command === 'install') validateInstallArguments(args)
  const outputDirectory = readOutputDirectory(args, command)
  const pnpm = process.env.npm_execpath
  const selected = requested.size ? [...requested].map(alias => apps.get(alias)) : [...apps.values()].filter(app =>
    (app.registered || (includeLocal && app.present)) &&
    // Note retains its independent release process, but can be built explicitly.
    !(standalonePro.has(app.alias) && (installed || command.startsWith('build'))))
  const manifests = selected.map(app => [app, readManifest(app)])
  const scripts = command === 'build' ? ['build:h5', 'build:mp-weixin'] : [command]
  const plan = []
  // Finish all H5 outputs before starting mini-program builds; validate the entire plan before running.
  for (const script of scripts) {
    for (const [app, pkg] of manifests) {
      const invocation = getInvocation(app, pkg, script, args)
      if (!invocation) {
        if (requested.size && command !== 'build') throw new Error(app.name + ' 未配置 ' + script + '。')
        console.log('[' + app.name + '] 跳过未配置的 ' + script)
        continue
      }
      const [runner, ...argv] = invocation
      if (!dryRun && runner === 'pnpm' && (!pnpm || !process.env.npm_config_user_agent?.startsWith('pnpm/')))
        throw new Error('请从主仓通过 pnpm 运行此命令。')
      if (!dryRun && runner === 'node' && !existsSync(resolve(app.cwd, argv[0])))
        throw new Error(app.name + ' 缺少本地 Pro 启动程序，请先运行 pnpm modules:install ' + app.alias + '。')
      const env = { ...process.env, MOBILE_PRO_ROOT: root }
      if (standalonePro.has(app.alias)) delete env.MOBILE_PRO_ROOT
      else if (installed) {
        // Unsetting the variable still selects the parent checkout under modules/.
        const directory = installedMobileProRoot(app.cwd)
        if (!dryRun && (directory === realpathSync(root) || !existsSync(resolve(directory, 'scripts/mobile-runtime.mjs'))))
          throw new Error(app.name + ' 缺少独立的 Pro 包，请先运行 pnpm modules:install ' + app.alias + '。')
        env.MOBILE_PRO_ROOT = directory
      }
      const uniBuild = script === 'build:h5' || script === 'build:mp-weixin'
      const destination = uniBuild ? (outputDirectory ?? env.UNI_OUTPUT_DIR) : undefined
      if (destination) env.UNI_OUTPUT_DIR = resolve(app.cwd, destination)
      plan.push({ app, script, runner, argv, env, destination })
    }
  }
  if (!plan.length) throw new Error('没有可运行的模块命令。')
  assertDistinctDestinations(plan)
  for (const { app, runner, argv, env, destination } of plan) {
    const marker = app.registered ? '已登记' : '仅本机'
    const formatted = argv.map(arg => /\s/.test(arg) ? JSON.stringify(arg) : arg).join(' ')
    const source = installed && env.MOBILE_PRO_ROOT ? ' | 子仓已安装的 Pro' : ''
    console.log('[' + app.name + ' | ' + marker + source + '] ' + runner + ' ' + formatted +
      (destination ? ' -> ' + env.UNI_OUTPUT_DIR : ''))
    if (dryRun) continue
    // npm_execpath can point to either a JS launcher or a standalone pnpm binary.
    const nativePnpm = runner === 'pnpm' && !/\.[cm]?js$/i.test(pnpm)
    const args = runner === 'pnpm' && !nativePnpm ? [pnpm, ...argv] : argv
    const { error, status } = spawnSync(nativePnpm ? pnpm : process.execPath, args, { cwd: app.cwd, env, stdio: 'inherit' })
    if (error) throw error
    if (status !== 0) process.exit(status ?? 1)
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    run(process.argv.slice(2))
  } catch (error) {
    console.error('[modules] ' + error.message)
    process.exitCode = 1
  }
}
