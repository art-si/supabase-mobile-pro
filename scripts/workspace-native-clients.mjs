import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'

// Only clients with a native session adapter can be embedded. Neither an app
// code from the server nor an exported plan can supply an import or a path.
export const nativeClients = ['platform']
const part = file => JSON.parse(readFileSync(file, 'utf8'))
const prod = resolve(import.meta.dirname, '../modules')

function copy(source, destination, skip) {
  cpSync(source, destination, { recursive: true, errorOnExist: true, force: false, filter(path) {
    if (skip?.has(path)) return false
    if (lstatSync(path).isSymbolicLink()) throw Error('Unexpected client source link: ' + path)
    return true
  } })
}

// Route literals belong to a specific client. Keep labels, absolute server
// paths, system callbacks and the host's own /pages/home/index untouched.
export function clientSource(text, code, routes) {
  return text.replace(/(['"\x60])\/(pages\/[\w/-]+)(?=[?#'"\x60])/g, (original, quote, path) =>
    routes.has(path) ? quote + '/clients/' + code + '/' + path : original)
    .replace(/(\bfrom\s+|\bimport\s*\(?\s*|@use\s+)(['"])@\//g, '$1$2@/clients/' + code + '/')
    .replaceAll('import.meta.env.VITE_PLATFORM_API_URL', 'import.meta.env.VITE_WORKSPACE_API_URL')
    .replaceAll('import.meta.env.VITE_PLATFORM_API_PUBLIC_KEY', 'import.meta.env.VITE_WORKSPACE_API_PUBLIC_KEY')
}

function stageClient(src, pages, code) {
  const root = join(prod, 'supabase-mobile-' + code)
  if (!existsSync(join(root, 'src/utils/navigation/native-workspace-entry.ts')) || realpathSync(root) !== root)
    throw Error('Initialize the selected native workspace client: ' + code)
  const input = join(root, 'src')
  const target = join(src, 'clients', code)
  const spec = part(join(input, 'pages.json'))
  const local = [...spec.pages.filter(item => item.path === 'pages/home/index'),
    ...spec.subPackages.flatMap(group => group.pages.map(item => ({ ...item, path: group.root + '/' + item.path })))]
  const routes = new Set(local.map(item => item.path))
  if (!routes.has('pages/home/index') || routes.size !== local.length) throw Error('Invalid client pages: ' + code)
  mkdirSync(target, { recursive: true })
  for (const file of ['api', 'assets', 'components', 'composables', 'stores', 'utils', 'styles'])
    copy(join(input, file), join(target, file))
  for (const page of local) {
    if (!/^pages\/[\w-]+\/[\w-]+$/.test(page.path)) throw Error('Invalid client route: ' + page.path)
    copy(join(input, page.path + '.vue'), join(target, page.path + '.vue'))
    pages.pages.push({ ...page, path: 'clients/' + code + '/' + page.path })
  }
  for (const folder of readdirSync(join(input, 'pages'))) {
    if (!local.some(page => page.path.startsWith('pages/' + folder + '/'))) continue
    for (const sub of ['modules', 'assets']) {
      const path = join(input, 'pages', folder, sub)
      if (existsSync(path)) copy(path, join(target, 'pages', folder, sub))
    }
  }
  for (const file of readdirSync(target, { recursive: true })) {
    if (!/\.(?:ts|vue|scss)$/.test(file)) continue
    const path = join(target, file)
    const original = readFileSync(path, 'utf8')
    const staged = clientSource(original, code, routes)
    if (original !== staged) writeFileSync(path, staged)
  }
  const mark = 'static/brand/' + code + '-mark.png'
  if (!existsSync(join(src, mark))) copy(join(input, mark), join(src, mark))
}

// Compose in a disposable source tree, then pass through the same Vapor
// transform and imports checks as a stand-alone application.
export function withNativeWorkspaceSources(root, platform, recipe, prepare) {
  const src = join(root, 'src')
  const selected = recipe.nativeWorkspaceClients
  if (!['app-android', 'app-ios', 'app-harmony'].includes(platform) || !selected?.length) return prepare(src, recipe)
  if (!Array.isArray(selected) || new Set(selected).size !== selected.length || selected.some(code => !nativeClients.includes(code)))
    throw Error('Unsupported native workspace client')
  const parent = join(root, 'dist', 'uni-app-x')
  mkdirSync(parent, { recursive: true })
  const staging = mkdtempSync(join(parent, 'workspace-'))
  try {
    const source = join(staging, 'src')
    copy(src, source, new Set([join(src, '_mobile-core')]))
    const pages = part(join(src, 'pages.json'))
    for (const code of selected) stageClient(source, pages, code)
    writeFileSync(join(source, 'pages.json'), JSON.stringify(pages, null, 2))
    const registry = join(source, 'utils/deployment/native-clients')
    writeFileSync(registry + '.ts', selected.map((code, i) =>
      "import client" + i + " from '../../clients/" + code + "/utils/navigation/native-workspace-entry'\n").join('') +
      "import type { NativeWorkspaceClient } from '@mobile-core/native-workspace'\n" +
      'export const nativeClients: Record<string, NativeWorkspaceClient> = {\n' +
      selected.map((code, i) => '  ' + JSON.stringify(code) + ': client' + i).join(',\n') + '\n}\n')
    writeFileSync(registry + '.scss', selected.map((code, i) =>
      "@use '../../clients/" + code + "/styles/native-workspace.scss' as client" + i + ';\n').join('') +
      '@mixin screens {\n' + selected.map((_, i) => '  @include client' + i + '.screen();\n').join('') + '}\n')
    const project = prepare(source, { ...recipe, nativeFileClipboard: selected.includes('platform') || recipe.nativeFileClipboard })
    for (const code of selected) {
      const app = join(prod, 'supabase-mobile-' + code)
      const { dependencies } = part(join(app, 'package.json'))
      for (const name of Object.keys(dependencies)) {
        if (name === 'supabase-mobile-pro') continue
        if (!/^(?:@[\w-]+\/)?[\w-]+$/.test(name)) throw Error('Invalid client dependency')
        const installed = realpathSync(join(app, 'node_modules', name))
        const link = join(project, 'clients', code, 'node_modules', name)
        mkdirSync(dirname(link), { recursive: true })
        symlinkSync(installed, link, process.platform === 'win32' ? 'junction' : 'dir')
      }
    }
    return project
  } finally {
    if (dirname(staging) === parent && basename(staging).startsWith('workspace-')) rmSync(staging, { recursive: true, force: true })
  }
}
