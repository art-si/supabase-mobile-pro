import { existsSync, readFileSync, statSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { clients } from './workspace-clients.mjs'

const systems = ['android', 'ios', 'harmony']
const queries = ['fms', 'hr', 'mes', 'wms', 'scm', 'pmis']

// This file is data, never a source path, URL, build flag or credential.
export function selectPackage(plan, target) {
  if (!systems.includes(target) || plan?.version !== 1 || !plan.targets ||
      Object.keys(plan).some(key => !['version','targets'].includes(key)) ||
      Object.keys(plan.targets).some(key => !systems.includes(key))) {
    throw new Error('请从应用管理重新导出工作台打包清单。')
  }
  for (const os of systems) {
    const list = plan.targets[os]
    if (!Array.isArray(list) || list.length !== new Set(list).size ||
        list.some(code => !clients.includes(code) && !queries.includes(code))) {
      throw new Error('打包清单包含未知或重复的应用，请检查工作台版本。')
    }
  }
  const selected = plan.targets[target]
  return {
    target, clients: clients.filter(code => selected.includes(code)),
    queries: queries.filter(code => selected.includes(code))
  }
}

export function packageInput(args, file) {
  if (args[0] !== '--package') return
  const [,target,path] = args
  if (args.length !== 3 || !path || !existsSync(path) || !statSync(path).isFile() || statSync(path).size > 16384) {
    throw new Error('请指定目标和打包清单，例如 pnpm build:workspace android workspace-plan.json')
  }
  const selection = selectPackage(JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,'')), target)
  const values = existsSync(file) ? parseEnv(readFileSync(file,'utf8')) : {}
  const api = process.env.VITE_WORKSPACE_API_URL || values.VITE_WORKSPACE_API_URL
  const key = process.env.VITE_WORKSPACE_API_PUBLIC_KEY || values.VITE_WORKSPACE_API_PUBLIC_KEY
  if (!api || !key) throw new Error('请先配置工作台的生产服务地址和公开密钥。')
  return { ...selection, api, key }
}

export function packageQueries(definitions, selected) {
  // Online lookup frames need the authorization and field projections only.
  // The actual workbench menu/pages of unselected modules stay out of the shell.
  return definitions.map(({features,...projection}) =>
    selected.includes(projection.code) ? { ...projection, features } : projection)
}
