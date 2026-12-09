import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const applications = new Map([
  ['driver', 'supabase-mobile-tms-driver'],
  ['shipper', 'supabase-mobile-tms-shipper'],
  ['smis', 'supabase-mobile-smis'],
  ['civic', 'art-supabase-civic-guide'],
  ['note', 'supabase-mobile-note']
])

const [command, ...args] = process.argv.slice(2)
const application = args[0] && !args[0].startsWith('-') ? args.shift() : undefined
const pnpm = process.env.npm_execpath
if (!pnpm || !process.env.npm_config_user_agent?.startsWith('pnpm/')) {
  throw new Error('请从主仓通过 pnpm 运行此命令。')
}
if ((command.startsWith('dev:') && !application) || (application && !applications.has(application))) {
  throw new Error(`请指定应用：${[...applications.keys()].join('、')}。`)
}

// Uni CLI parses repeated --outDir flags as an array. Use its environment
// override so each app can retain the default destination in its build script.
const outputIndex = args.findIndex((arg) => arg === '--outDir' || arg.startsWith('--outDir='))
let outputDirectory
if (outputIndex >= 0 && command.startsWith('build')) {
  if (command === 'build') throw new Error('自定义产物目录时，请单独执行 H5 或微信小程序构建。')
  const option = args[outputIndex]
  outputDirectory = option === '--outDir' ? args[outputIndex + 1] : option.slice('--outDir='.length)
  if (!outputDirectory || outputDirectory.startsWith('--')) throw new Error('请为 --outDir 指定目录。')
  args.splice(outputIndex, option === '--outDir' ? 2 : 1)
}

// Note is independently released; include it in install/check, not in implicit batch builds.
const selected = application ? [application] : [...applications.keys()].filter(app => app !== 'note' || !command.startsWith('build'))
const scripts = command === 'build' ? ['build:h5', 'build:mp-weixin'] : [command]

// Finish all H5 outputs before starting the mini program builds.
for (const script of scripts) {
  const argv = script === 'install' ? ['install', '--frozen-lockfile', ...args] : ['run', script, ...args]
  for (const app of selected) {
    const name = applications.get(app)
    const cwd = resolve(root, 'modules', name)
    if (!existsSync(resolve(cwd, 'package.json'))) {
      throw new Error(`${name} 尚未初始化，请运行 pnpm modules:init。`)
    }
    console.log(`[${name}] pnpm ${argv.join(' ')}`)
    const env = { ...process.env, MOBILE_PRO_ROOT: root }
    if (app === 'note') delete env.MOBILE_PRO_ROOT
    const destination = outputDirectory || (app === 'note' && script === 'build:h5' ? 'dist/build/h5' : undefined)
    if (destination) env.UNI_OUTPUT_DIR = resolve(cwd, destination)
    const { error, status } = spawnSync(process.execPath, [pnpm, ...argv], {
      cwd,
      env,
      stdio: 'inherit'
    })
    if (error) throw error
    if (status !== 0) process.exit(status ?? 1)
  }
}
