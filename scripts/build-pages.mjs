import { execFileSync } from 'node:child_process'
import {
  cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const artifacts = join(root, 'artifacts')
const output = join(artifacts, 'pages')
const api = process.env.VITE_WORKSPACE_API_URL?.trim()
const key = process.env.VITE_WORKSPACE_API_PUBLIC_KEY?.trim()
const redirects = ['VITE_WORKSPACE_H5_AUTH_REDIRECT_URL', 'VITE_WORKSPACE_H5_OAUTH_REDIRECT_URL']
const workspace = Boolean(api || key || redirects.some(name => process.env[name]))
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

const source = join(root, workspace ? 'modules/supabase-mobile-workspace' : 'templates/starter')
if (!existsSync(join(source, 'src/manifest.json'))) {
  throw new Error('Run git submodule update --init modules/supabase-mobile-workspace first.')
}
if (existsSync(output) && (lstatSync(output).isSymbolicLink() || !existsSync(join(output, '.nojekyll')))) {
  throw new Error('Refusing to replace an unknown directory at artifacts/pages.')
}

mkdirSync(artifacts, { recursive: true })
if (!lstatSync(artifacts).isDirectory()) throw new Error('Expected a local artifacts directory.')
const temp = mkdtempSync(join(artifacts, 'build-pages-'))
const app = join(temp, 'app')
const dist = join(app, 'dist/build/h5')
const pro = join(app, 'node_modules/supabase-mobile-pro')

try {
  // Build with this checkout and its frozen dependencies. Never import a developer's .env or docs/.
  mkdirSync(join(app, 'node_modules'), { recursive: true })
  for (const file of ['src', 'index.html', 'tsconfig.json', 'vite.config.ts']) {
    cpSync(join(source, file), join(app, file), {
      recursive: true,
      filter: path => path !== join(source, 'src/_mobile-core')
    })
  }
  if (!workspace) {
    cpSync(join(root, 'examples/pages/home.vue'), join(app, 'src/pages/home/index.vue'))
    for (const file of ['index.html', 'src/pages.json', 'src/manifest.json']) {
      const path = join(app, file)
      writeFileSync(path, readFileSync(path, 'utf8').replaceAll('移动端起步模板', 'Supabase Mobile Pro'))
    }
  }
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'mobile-pro-pages', private: true, type: 'module' }))
  symlinkSync(root, pro, 'junction')
  const env = { ...process.env, MOBILE_PRO_ROOT: root, UNI_OUTPUT_DIR: dist, UNI_PLATFORM: 'h5' }
  for (const name of Object.keys(env)) {
    if (name.startsWith('VITE_')) delete env[name]
  }
  if (workspace) {
    env.VITE_WORKSPACE_API_URL = api
    env.VITE_WORKSPACE_API_PUBLIC_KEY = key
    for (const name of redirects) {
      if (process.env[name]) env[name] = process.env[name]
    }
  }
  const run = (...args) => execFileSync(process.execPath, [join(root, 'scripts/mobile-cli.mjs'), ...args],
    { cwd: app, env, stdio: 'inherit' })
  console.log(workspace ? 'Building the mobile workspace' : 'Building the standalone preview')
  run('typecheck', '--noEmit', '--pretty', 'false')
  run('uni', 'build', '-p', 'h5')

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
  for (const file of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (file.isSymbolicLink() || /^(?:\.env|\.git)|\.map$/i.test(file.name)) {
      throw new Error('Unexpected file in the public bundle: ' + file.name)
    }
  }
  const previous = join(temp, 'previous')
  if (existsSync(output)) renameSync(output, previous)
  try {
    renameSync(dist, output)
  } catch (error) {
    if (existsSync(previous)) renameSync(previous, output)
    throw error
  }
  console.log('Ready to publish: artifacts/pages/')
} finally {
  if (existsSync(pro)) unlinkSync(pro)
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
}
