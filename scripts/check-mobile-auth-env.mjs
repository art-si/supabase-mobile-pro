import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { workbenchPorts } from './workbench-development.mjs'
import { management } from './workspace-clients.mjs'

export function inspectAuthEnv(modulesRoot, loadEnv, inherited = process.env, workbenchOnly = false) {
  // The multi-server launcher only requires applications it actually starts.
  const apps = ['workspace', ...management].filter(app => !workbenchOnly || Object.hasOwn(workbenchPorts, app))
  const entries = apps.map(app => {
    const prefix = app === 'workspace' ? 'VITE_WORKSPACE' : 'VITE_PLATFORM'
    const directory = join(modulesRoot, 'supabase-mobile-' + app)
    if (!existsSync(join(directory, 'package.json'))) return { app, absent: true }
    const urlName = prefix + '_API_URL'
    const keyName = prefix + '_API_PUBLIC_KEY'
    const fields = [urlName, keyName]
    const env = loadEnv('development', directory, fields)
    const origin = String(env[urlName] ?? '').trim().replace(/\/$/, '')
    const key = String(env[keyName] ?? '').trim()
    const issues = []
    if (!/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/i.test(origin)) issues.push(urlName)
    if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) issues.push(keyName)
    return { app, origin, issues, overrides: fields.filter(name => Object.hasOwn(inherited, name)) }
  })
  const workspace = entries.find(entry => entry.app === 'workspace')
  return entries.map(({ origin, ...entry }) => ({
    ...entry,
    differentProject: entry.app !== 'workspace' && Boolean(origin && !entry.issues?.length &&
      workspace.origin && !workspace.issues?.length && origin !== workspace.origin),
  }))
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  // Vite's debug logger may print the resolved environment. This command never
  // prints URLs, keys, or raw errors even if run with DEBUG=vite:*.
  delete process.env.DEBUG
  try {
    const { loadEnv } = await import('vite')
    const rows = inspectAuthEnv(resolve(import.meta.dirname, '../modules'), loadEnv, process.env, process.argv.includes('--workbench'))
    for (const row of rows) {
      let status = '配置有效'
      if (row.absent) status = '子仓未初始化'
      else if (row.issues.length) status = '缺失或无效：' + row.issues.join(', ')
      else if (row.differentProject) status = '认证地址与 Workspace 不一致'
      if (row.overrides?.length) status += '；Shell 变量优先：' + row.overrides.join(', ')
      console.log(row.app + ' — ' + status)
    }
    if (rows.some(row => row.absent || row.issues.length || row.differentProject)) process.exitCode = 1
  } catch {
    console.error('读取 H5 认证配置失败，请检查本地 .env 文件和依赖安装。')
    process.exitCode = 1
  }
}
