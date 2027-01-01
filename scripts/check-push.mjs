// Check the actual commit and gitlinks, even when a second task is editing the same checkout.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const env = { ...process.env }
delete env.MOBILE_PRO_ROOT
delete env.HBUILDERX_ROOT
const pnpm = env.npm_execpath
if (!pnpm || !env.npm_config_user_agent?.startsWith('pnpm/')) throw Error('请使用 pnpm check:push')

function run(cwd, tool, ...args) {
  console.log('>', tool, ...args)
  const command = tool === 'pnpm' ? pnpm : process.execPath
  const js = tool === 'pnpm' && /\.[cm]?js$/i.test(command)
  execFileSync(js ? process.execPath : command, js ? [command, ...args] : args, { cwd, env, stdio: 'inherit' })
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
}

function checkout(source, destination, revision) {
  git(root, 'clone', '--quiet', '--shared', '--no-checkout', '--', source, destination)
  git(destination, '-c', 'core.autocrlf=false', 'checkout', '--quiet', '--detach', revision)
}

function checkFishing(app) {
  run(app, 'pnpm', 'install', '--frozen-lockfile', '--prefer-offline')
  run(app, 'pnpm', 'typecheck')
  // typecheck prepares _mobile-core. Bound worker count on high-core-count desktops.
  run(app, 'node', '--import', 'tsx', '--test', '--test-concurrency=2', 'tests/*.test.ts')
}

const revision = git(root, 'rev-parse', 'HEAD')
const temp = mkdtempSync(join(tmpdir(), 'pro-push-'))
const pro = join(temp, 'pro')
const fishing = 'modules/supabase-mobile-fishing'
try {
  console.log('正在验证提交', revision)
  checkout(root, pro, revision)
  for (const entry of git(pro, 'ls-tree', '-r', 'HEAD', '--', 'modules').split('\n')) {
    if (!entry.startsWith('160000 ')) continue
    const match = /^160000 commit ([0-9a-f]+)\t(modules\/supabase-mobile-[a-z0-9-]+)$/.exec(entry)
    if (!match) throw Error('无法识别子仓路径 ' + entry)
    checkout(join(root, match[2]), join(pro, match[2]), match[1])
  }

  run(pro, 'pnpm', 'install', '--frozen-lockfile', '--prefer-offline')
  const link = join(pro, 'node_modules/supabase-mobile-pro')
  symlinkSync(pro, link, process.platform === 'win32' ? 'junction' : 'dir')
  try {
    run(pro, 'pnpm', 'check:quality')
  } finally {
    unlinkSync(link)
  }

  // Outside modules/ the consumer must resolve its installed package, never the parent Pro.
  const source = join(root, fishing)
  const fishingRevision = git(pro, 'rev-parse', 'HEAD:' + fishing)
  const pin = join(temp, 'current-pin')
  const candidate = join(temp, 'candidate')
  checkout(source, pin, fishingRevision)
  checkout(source, candidate, fishingRevision)
  console.log('验证钓友集固定依赖')
  checkFishing(pin)
  console.log('验证本次提交打出的 Pro 包')
  const [packed] = JSON.parse(execFileSync('npm', ['pack', '--ignore-scripts', '--json'], {
    cwd: pro, env, encoding: 'utf8', shell: process.platform === 'win32'
  }))
  const manifest = join(candidate, 'package.json')
  const app = JSON.parse(readFileSync(manifest, 'utf8'))
  app.dependencies['supabase-mobile-pro'] = 'file:../pro/' + packed.filename
  writeFileSync(manifest, JSON.stringify(app, null, 2) + '\n')
  run(candidate, 'pnpm', 'install', '--lockfile-only', '--no-frozen-lockfile', '--ignore-scripts', '--prefer-offline')
  checkFishing(candidate)
  if (git(root, 'rev-parse', 'HEAD') !== revision) throw Error('检查期间 HEAD 已变化，请重新验证最新提交')
  console.log('推送前检查通过', revision)
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
}
