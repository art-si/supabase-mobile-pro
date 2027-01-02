import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync
} from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { packageInput, packageQueries, workspacePlatform, collectWorkspaceExport } from './workspace-package.mjs'
import { clients, management, workspaceClientEnv } from './workspace-clients.mjs'
import { nativeClients } from './workspace-native-clients.mjs'

const root = resolve(import.meta.dirname, '..')
const artifacts = join(root, 'artifacts')
const pack = packageInput(process.argv.slice(2), join(root, 'modules/supabase-mobile-workspace/.env.production.local'))
const platform = workspacePlatform(pack)
const android = platform === 'app-android' && process.env.UNI_APP_X_ANDROID_SDK?.trim()
  ? { sdk: resolve(process.env.UNI_APP_X_ANDROID_SDK), stageAndroid: (await import('./android/vapor.mjs')).stageAndroid }
  : undefined
const included = pack?.clients ?? clients
const output = join(artifacts, pack ? 'workspace-' + pack.target : 'pages')
const api = (pack?.api ?? process.env.VITE_WORKSPACE_API_URL)?.trim()
const key = (pack?.key ?? process.env.VITE_WORKSPACE_API_PUBLIC_KEY)?.trim()
const redirects = ['VITE_WORKSPACE_H5_AUTH_REDIRECT_URL', 'VITE_WORKSPACE_H5_OAUTH_REDIRECT_URL']
const workspace = Boolean(pack || api || key || redirects.some(name => process.env[name]))
if (workspace) {
  if (!URL.canParse(api) || !/^https:\/\/[a-z0-9.-]+(?::\d{1,5})?\/?$/i.test(api) ||
      !/^sb_publishable_[\w-]+$/.test(key ?? '')) {
    throw new Error('Workspace requires an HTTPS API origin and an sb_publishable_ key. Do not use server credentials.')
  }
  for (const name of redirects) {
    if (!process.env[name]) continue
    const url = URL.parse(process.env[name])
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      throw new Error(name + ' must be an HTTPS page URL without credentials, query or fragment.')
    }
  }
}

const moduleRoot = name => join(root, 'modules/supabase-mobile-' + name)
const workspaceRoot = moduleRoot('workspace')
const needed = platform ? ['workspace', ...included.filter(code => nativeClients.includes(code))] : pack ? ['workspace', ...included] : workspace ? ['workspace', 'fms', ...clients] : []
for (const name of needed) {
  if (!existsSync(join(moduleRoot(name), 'src/manifest.json'))) {
    throw new Error('Initialize the Pages submodules before building: ' + needed.join(', '))
  }
}
if (!platform && existsSync(output) && (lstatSync(output).isSymbolicLink() || !existsSync(join(output, '.nojekyll')))) {
  throw new Error('Refusing to replace an unknown directory at ' + output)
}

mkdirSync(artifacts, { recursive: true })
if (!lstatSync(artifacts).isDirectory()) throw new Error('Expected a local artifacts directory.')
const temp = mkdtempSync(join(artifacts, 'build-pages-'))
const dist = join(temp, 'site')
const env = { ...process.env, MOBILE_PRO_ROOT: root, UNI_PLATFORM: platform || 'h5' }
for (const name of Object.keys(env)) {
  if (name.startsWith('VITE_') || name.startsWith('UNI_INPUT_')) delete env[name]
}

// Native packages embed the typeface. Pages can reuse a single cacheable file across apps.
const digest = data => createHash('sha256').update(data).digest('hex').slice(0, 16)
const uiFont = readFileSync(join(root, 'packages/mobile-core/assets/fonts/tms-sans-sc.woff2'))
const fontPath = join(dist, 'assets', 'tms-sans-sc-' + digest(uiFont) + '.woff2')
function sharePagesFont(target, published) {
  const entry = join(target, 'index.html')
  const html = readFileSync(entry, 'utf8')
  const href = relative(join(published, 'assets'), fontPath).split(sep).join('/')
  const embedded = 'data:font/woff2;base64,' + uiFont.toString('base64')
  for (const [, name] of html.matchAll(/href="\.\/assets\/(index-[\w-]+\.css)"/g)) {
    const path = join(target, 'assets', name)
    const css = readFileSync(path, 'utf8')
    if (!css.includes(embedded)) continue
    if (!existsSync(fontPath)) writeFileSync(fontPath, uiFont)
    const styles = css.replaceAll(embedded, href)
    // Keep Vite's URL. Lazy chunks also refer to it in their preload lists.
    writeFileSync(path, styles)
    console.log('First stylesheet:', target.split(sep).at(-1), css.length, '->', styles.length)
  }
}

function verifyEntry(dist) {
  // The same H5 package must load under a repository path or a custom domain.
  const html = readFileSync(join(dist, 'index.html'), 'utf8')
  const entries = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi)]
  if (!entries.some(([, path]) => path.endsWith('.js')) || !existsSync(join(dist, '.nojekyll'))) {
    throw new Error('The H5 bundle is incomplete.')
  }
  for (const [, path] of entries) {
    if (path.startsWith('data:')) continue
    if (path.startsWith('/') || path.includes('..') || !existsSync(join(dist, path))) {
      throw new Error('Missing or non-relative H5 asset: ' + path)
    }
  }
}

function prepareQueryClient(app) {
  const definitions = JSON.parse(readFileSync(join(workspaceRoot, 'src/assets/directory/workspace-directory-queries.json'), 'utf8'))
  // These legacy, read-only frames do not own business endpoints or mutations.
  const labels = definitions.map(({ code, title, list, fields, searchable, statusLabels }) => ({
    code, title, list, searchable, statusLabels, table: '', permission: '',
    fields: fields.map(({ key, label }) => ({ key, label }))
  }))
  writeFileSync(join(app, 'src/page-labels.json'), JSON.stringify(labels))
  cpSync(join(workspaceRoot, 'scripts/pages-client/index.vue'), join(app, 'src/pages/home/index.vue'))
}

// Stage only app sources. Avoid local .env files, generated code and existing docs/ releases.
function build(name, source, target, values = {}) {
  const app = join(temp, name)
  const modules = join(app, 'node_modules')
  mkdirSync(modules, { recursive: true })
  for (const file of ['src', 'index.html', 'tsconfig.json', 'vite.config.ts']) {
    cpSync(join(source, file), join(app, file), {
      recursive: true,
      filter: path => path !== join(source, 'src/_mobile-core')
    })
  }
  if (name === 'preview') cpSync(join(root, 'examples/pages/Home.vue'), join(app, 'src/pages/home/index.vue'))
  if (name === 'query') prepareQueryClient(app)
  if (pack && name === 'workspace') {
    if (platform) {
      const recipe = JSON.parse(readFileSync(join(source, 'mobile-x.json'), 'utf8'))
      recipe.nativeWorkspaceClients = included.filter(code => nativeClients.includes(code))
      writeFileSync(join(app, 'mobile-x.json'), JSON.stringify(recipe))
      const configs = join(source, 'harmony-configs')
      if (platform === 'app-harmony' && existsSync(configs)) {
        cpSync(configs, join(app, 'harmony-configs'), { recursive: true })
      }
    }
    const path = join(app, 'src/assets/directory/workspace-directory-queries.json')
    writeFileSync(path, JSON.stringify(packageQueries(JSON.parse(readFileSync(path, 'utf8')), pack.queries)))
  }
  if (name === 'query' || name === 'preview') {
    const original = name === 'query' ? '财务管理' : '移动端起步模板'
    const title = name === 'query' ? '移动工作台' : 'Supabase Mobile Pro'
    for (const file of ['index.html', 'src/pages.json', 'src/manifest.json']) {
      const path = join(app, file)
      writeFileSync(path, readFileSync(path, 'utf8').replaceAll(original, title))
    }
  }
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'mobile-pages-' + name, private: true, type: 'module' }))
  const links = []
  function dependency(key, directory) {
    const path = join(modules, key)
    if (!existsSync(directory)) throw new Error('Install dependencies in ' + source + ' before building ' + name)
    mkdirSync(resolve(path, '..'), { recursive: true })
    symlinkSync(directory, path, 'junction')
    links.push(path)
  }
  try {
    dependency('supabase-mobile-pro', root)
    if (platform) dependency('@wot-ui/ui', join(root, 'node_modules/@wot-ui/ui'))
    if (clients.includes(name)) {
      const { dependencies } = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'))
      for (const key of Object.keys(dependencies)) {
        if (key !== 'supabase-mobile-pro') dependency(key, join(source, 'node_modules', key))
      }
    }
    const run = (...args) => execFileSync(process.execPath, [join(root, 'scripts/mobile-cli.mjs'), ...args],
      { cwd: app, env: { ...env, ...values, UNI_OUTPUT_DIR: target }, stdio: 'inherit' })
    console.log('Building ' + name)
    run('typecheck', '--noEmit', '--pretty', 'false')
    if (platform) {
      // mobile-cli dispatches x to runMobileX in this isolated application and environment.
      run('x', 'build', platform)
      collectWorkspaceExport(app, target, pack, android)
      return
    }
    run('uni', 'build', '-p', 'h5', '--outDir', target)
    // The query bundle is copied one directory below the site root for every legacy route.
    sharePagesFont(target, name === 'query' ? join(dist, 'mdm') : target)
    verifyEntry(target)
  } finally {
    for (const path of links) unlinkSync(path)
  }
}

try {
  if (workspace) {
    const online = process.env.PAGES_BASE_URL || 'https://art-si.github.io/supabase-mobile-pro/'
    const home = new URL(pack ? 'https://workspace.artsi.invalid/' : online)
    if (pack && (!/^https:\/\/[a-zA-Z0-9.-]+\/(?:[a-zA-Z0-9_-]+\/)*$/.test(online) || !URL.canParse(online))) {
      throw new Error('请检查在线工作台的 HTTPS 地址。')
    }
    if (home.protocol !== 'https:' || home.username || home.password || home.search || home.hash || !home.pathname.endsWith('/')) {
      throw new Error('PAGES_BASE_URL must be the HTTPS workspace directory including the trailing slash.')
    }
    const bundle = platform ? {
      ...pack.oauth,
      VITE_WORKSPACE_PACKAGE_TARGET: pack.target,
      VITE_WORKSPACE_PAGES_ORIGIN: new URL(online).origin
    } : {
      VITE_WORKSPACE_PAGES_APPS: included.join(','),
      ...(pack ? { VITE_WORKSPACE_PACKAGE_TARGET: pack.target, VITE_WORKSPACE_ONLINE_HOME: online } : {}),
      VITE_MOBILE_WORKSPACE_URL: home.href,
      VITE_MOBILE_WORKSPACE_ORIGIN: home.origin,
      VITE_MOBILE_WORKSPACE_RETURN_URL: home.href
    }
    const values = { ...bundle, VITE_WORKSPACE_API_URL: api, VITE_WORKSPACE_API_PUBLIC_KEY: key }
    for (const name of redirects) {
      if (process.env[name]) values[name] = process.env[name]
    }
    build('workspace', workspaceRoot, dist, values)
    if (!pack) {
      build('preview', join(root, 'templates/starter'), join(dist, 'demo'))

      // The workbench sends projected rows to these frames, never an access token.
      const query = join(temp, 'query-client')
      build('query', moduleRoot('fms'), query)
      execFileSync(process.execPath, ['scripts/pages-client/stage.cjs', query, dist, ...management.filter(code => code !== 'mdm')],
        { cwd: workspaceRoot, env, stdio: 'inherit' })
    } else if (!platform) {
      writeFileSync(join(dist, 'workspace-package.json'), JSON.stringify({ version:1, target:pack.target, clients:included, queries:pack.queries }))
    }

    // A direct visit uses the app's own sign-in. Only the workbench can launch an authorized frame.
    for (const name of platform ? [] : included) {
      const config = workspaceClientEnv(name, api, key)
      if (!pack && name === 'platform' && process.env.VITE_PLATFORM_H5_OAUTH_REDIRECT_URL) {
        config.VITE_PLATFORM_H5_OAUTH_REDIRECT_URL = process.env.VITE_PLATFORM_H5_OAUTH_REDIRECT_URL
      }
      if (!pack && name !== 'platform') {
        const redirect = process.env['VITE_' + name.toUpperCase().replaceAll('-', '_') + '_H5_OAUTH_REDIRECT_URL']
        if (redirect) {
          const expected = new URL('apps/' + name + '/', home).href
          if (redirect !== expected) throw new Error(name + ' OAuth redirect must match its deployed app directory.')
          config.VITE_MOBILE_H5_OAUTH_REDIRECT_URL = redirect
        }
      }
      build(name, moduleRoot(name), join(dist, 'apps', name), { ...bundle, ...config })
    }
  } else {
    build('preview', join(root, 'templates/starter'), dist)
  }
  for (const file of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (file.isSymbolicLink() || /^(?:\.env|\.git)|\.map$/i.test(file.name)) {
      throw new Error('Unexpected file in the public bundle: ' + file.name)
    }
  }
  if (platform) {
    // Each native export is immutable. Never touch a previous host, site or signed release.
    const directory = join(artifacts, 'workspace-' + pack.target + '-vapor-' + temp.slice(-6))
    renameSync(dist, directory)
    console.log('工作台 Vapor 资源已导出，尚未装配、签名或验收。', directory)
    if (android) console.log('已生成 Android Studio 工程，尚未执行 Gradle。', join(directory, 'host'))
    if (included.length) console.warn('完整客户端未嵌入工作台，仍需独立构建并配置业务入口。', included.join(', '))
  } else {
    const previous = join(temp, 'previous')
    if (existsSync(output)) renameSync(output, previous)
    try {
      renameSync(dist, output)
    } catch (error) {
      if (existsSync(previous)) renameSync(previous, output)
      throw error
    }
    console.log('Ready to publish:', output)
  }
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
}
