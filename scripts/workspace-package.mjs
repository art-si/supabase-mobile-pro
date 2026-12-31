import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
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
  if (target === 'harmony') {
    // Preserve only the opt-in public callback and channels. The workspace
    // still checks its exact callback, provider allowlist and current policy.
    const configured = name => (process.env[name] ?? values[name] ?? '').trim()
    const redirect = configured('VITE_WORKSPACE_HARMONY_OAUTH_REDIRECT_URL')
    const channels = configured('VITE_WORKSPACE_HARMONY_OAUTH_CHANNELS').split(',').map(s => s.trim()).filter(Boolean)
    if ((redirect && !/^[a-z][a-z0-9.-]+:\/\/auth\/callback$/.test(redirect)) ||
        channels.some(name => !/^[a-z][a-z0-9_-]{1,39}$/.test(name))) {
      throw new Error('请检查鸿蒙工作台的登录回调地址和渠道配置。')
    }
    return { ...selection, api, key, oauth: {
      VITE_WORKSPACE_HARMONY_OAUTH_REDIRECT_URL: redirect,
      VITE_WORKSPACE_HARMONY_OAUTH_CHANNELS: channels.join(',')
    } }
  }
  return { ...selection, api, key }
}

export function packageQueries(definitions, selected) {
  // Online lookup frames need the authorization and field projections only.
  // The actual workbench menu/pages of unselected modules stay out of the shell.
  return definitions.map(({features,...projection}) =>
    selected.includes(projection.code) ? { ...projection, features } : projection)
}

export function workspacePlatform(pack) {
  if (pack?.target === 'android' || pack?.target === 'harmony') return 'app-' + pack.target
}

// Only accept runMobileX's own fresh receipt. A parallel export in the business
// checkout must never supply this plan's assets, identity or native modules.
export function collectWorkspaceExport(app, dist, pack, android) {
  const platform = workspacePlatform(pack)
  if (!platform) throw Error('请指定安卓或鸿蒙工作台。')
  const parent = realpathSync(join(app, 'dist/uni-app-x'))
  const read = file => JSON.parse(readFileSync(file, 'utf8'))
  const report = read(join(parent, platform + '-last-build.json'))
  const { compiler, views, nativePlugins, cssDiagnostics } = report
  const glass = platform === 'app-android' ? 'mobile-pro-glass' : 'mobile-pro-harmony'
  if (report.platform !== platform || compiler?.mode !== 'Vapor' || views?.target !== 'bytecode' ||
      !Number.isInteger(views.bundles) || views.bundles < 1 || report.deviceVerified !== false ||
      !Array.isArray(nativePlugins) || !nativePlugins.includes(glass) || !nativePlugins.includes('mobile-pro-links')) {
    throw Error('工作台原生编译回执、玻璃组件或外部链接插件不完整。')
  }
  const project = resolve(report.project)
  const directory = join(project, 'unpackage/dist/build', platform)
  if (dirname(project) !== parent || resolve(report.directory) !== directory || realpathSync(directory) !== directory ||
      read(join(directory, 'manifest.json'))['uni-app-x']?.vapor !== true ||
      !statSync(join(directory, 'app-service.js')).size || !statSync(join(directory, 'bytes')).isDirectory()) {
    throw Error('无法确认本次工作台的原生资源目录。')
  }
  const pages = readFileSync(join(directory, 'app-config.js'), 'utf8')
  const definitions = read(join(app, 'src/assets/directory/workspace-directory-queries.json'))
  if (!pages.includes('pages/home/index') || !pages.includes('pages/tools/Query') ||
      pack.queries.some(code => !definitions.some(item => item.code === code && item.features?.length)) ||
      definitions.some(item => item.features?.length && !pack.queries.includes(item.code))) {
    throw Error('工作台原生页面或查询模块与打包清单不一致。')
  }
  mkdirSync(dist)
  // The host reads this exact project's manifest, UTS modules and bytecode.
  // Stage it before moving the resources out of the temporary compiler tree.
  const host = platform === 'app-android' && android
    ? { ...android.stageAndroid(app, report, join(dist, 'host'), android.sdk), directory: 'host' }
    : undefined
  renameSync(directory, join(dist, platform))
  const configs = join(project, 'harmony-configs')
  if (platform === 'app-harmony' && existsSync(configs)) renameSync(configs, join(dist, 'harmony-configs'))
  // Do not serialize pack: it also contains the API configuration. A requested
  // standalone client is not an embedded app and has no local /apps/ route.
  const manifest = {
    version: 2, target: pack.target, platform, directory: platform, compiler, views, nativePlugins, cssDiagnostics,
    clients: [], queries: pack.queries, unbundledClients: pack.clients,
    host, resourceExport: true, assembled: false, deviceVerified: false
  }
  writeFileSync(join(dist, 'workspace-package.json'), JSON.stringify(manifest, null, 2) + '\n')
}
