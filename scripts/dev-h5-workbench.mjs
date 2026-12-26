// Start the workbench and its local H5 apps together, without touching built docs.
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { resolve } from 'node:path'
import { developmentServers } from './workbench-development.mjs'

const { ports, origin } = developmentServers()
const root = resolve(import.meta.dirname, '..')
const pnpm = process.env.npm_execpath
if (!pnpm || !process.env.npm_config_user_agent?.startsWith('pnpm/')) throw new Error('请运行 pnpm dev:h5:workbench。')

function checkPort(port) {
  return new Promise((ok, reject) => {
    const server = createServer()
    server.once('error', () => reject(new Error('本地端口 ' + port + ' 已占用；请先停止已有的联调或预览服务。')))
    server.listen(port, () => server.close(error => error ? reject(error) : ok()))
  })
}

const children = []
let stopped = false
function stop(exitCode) {
  if (stopped) return
  stopped = true
  for (const child of children) {
    if (!child.pid || child.exitCode !== null || child.signalCode) continue
    if (process.platform === 'win32') spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    else {
      try { process.kill(-child.pid, 'SIGTERM') } catch (error) { if (error.code !== 'ESRCH') console.error(error.message) }
    }
  }
  process.exitCode = exitCode
}

try {
  await Promise.all(Object.values(ports).map(checkPort))
  const auth = spawnSync(process.execPath, [resolve(root, 'scripts/check-mobile-auth-env.mjs'), '--workbench'], { cwd: root, stdio: 'inherit' })
  if (auth.status !== 0) throw new Error('请先修正上面列出的本地认证配置。')
  for (const [name, port] of Object.entries(ports)) {
    const env = { ...process.env, MOBILE_WORKSPACE_MULTI_SERVERS: '1' }
    if (name === 'workspace') {
      for (const app of Object.keys(ports)) {
        if (app !== name) env['VITE_MOBILE_APP_' + app.toUpperCase() + '_URL'] = origin(app) + '/'
      }
    } else env.VITE_MOBILE_WORKSPACE_ORIGIN = origin('workspace')
    if (name === 'tms') env.VITE_MOBILE_SHIPPER_ORIGIN ||= origin('shipper')
    if (name === 'shipper') env.VITE_TMS_MOBILE_URL ||= origin('tms')
    const child = spawn(process.execPath, [pnpm, 'run', 'modules:dispatch', 'dev:h5', name, '--port', String(port), '--strictPort', '--host', 'localhost'], {
      cwd: root, env, stdio: 'inherit', detached: process.platform !== 'win32', windowsHide: true,
    })
    child.once('exit', code => stop(code ?? 1))
    child.once('error', () => stop(1))
    children.push(child)
  }
  process.once('SIGINT', () => stop(0))
  process.once('SIGTERM', () => stop(0))
} catch (error) {
  console.error(error.message)
  stop(1)
}
