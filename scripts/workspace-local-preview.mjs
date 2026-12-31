import { spawn } from 'node:child_process'
import { createReadStream, existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { mkdtemp, readdir, realpath, rm, stat } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { workspaceClientEnv } from './workspace-clients.mjs'

const mount = '/__workspace-local/'
const localService = 'scripts/workspace-local.mjs'
const compileTimeout = 10 * 60_000
const loopback = new Set(['::1', '127.0.0.1', '::ffff:127.0.0.1'])
const hostPattern = /^(localhost|127\.0\.0\.1|(?:([a-z][a-z0-9-]*)\.)?workspace\.localhost):([0-9]{1,5})$/
const mime = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg', '.webp':'image/webp', '.ico':'image/x-icon', '.woff':'font/woff',
  '.woff2':'font/woff2', '.ttf':'font/ttf', '.json':'application/json', '.wasm':'application/wasm',
}
const ignored = new Set(['_mobile-core', 'node_modules', '.git', 'dist', 'docs', 'artifacts'])
const inside = (root, file) => {
  const name = relative(root, file)
  return name && !name.startsWith('..') && !isAbsolute(name)
}

async function revision(root, pro) {
  // prepareMobileCore creates directories and copies these licenses during a
  // first build. Track their originals, never generated copies or folder mtimes.
  const sources = [join(root, 'src')]
  const generated = new Set()
  const files = ['.env', '.env.local', '.env.development', '.env.development.local', 'package.json', 'pnpm-lock.yaml',
    'tsconfig.json', 'vite.config.ts', 'index.html', localService].map(file => join(root, file))
  // A local service can import build helpers, artwork and function sources outside src.
  if (existsSync(join(root, localService))) {
    const physicalRoot = await realpath(root)
    for (const name of ['assets', 'scripts', 'supabase/functions']) {
      const folder = join(root, name)
      if (existsSync(folder) && inside(physicalRoot, await realpath(folder)) && (await stat(folder)).isDirectory())
        sources.push(folder)
    }
  }
  if (basename(root) !== 'supabase-mobile-note') {
    generated.add(join(root, 'src/static/mobile-core'))
    files.push(join(root, 'mobile-x.json'))
    sources.push(join(pro, 'packages/mobile-core/src'))
    for (const file of ['package.json', 'pnpm-lock.yaml', 'scripts/consumer.mjs', 'scripts/mobile-cli.mjs',
      'scripts/mobile-runtime.mjs', 'scripts/mobile-dev-port.mjs', 'scripts/mobile-weixin-view.mjs',
      'scripts/mobile-core-source.mjs', 'scripts/mobile-core-sync.mjs', 'scripts/workspace-clients.mjs', 'scripts/mobile-pages.mjs', 'scripts/mobile-page-back.mjs',
      'packages/mobile-core/glass-kit/vite.mjs']) files.push(join(pro, file))
    for (const name of ['NotoSansSC-OFL.txt', 'BootstrapIcons-MIT.txt']) {
      generated.add(join(root, 'src/static/fonts', name))
      files.push(join(pro, 'packages/mobile-core/assets/fonts', name))
    }
  }
  async function collect(path) {
    const entries = await readdir(path, { withFileTypes:true })
    await Promise.all(entries.map(entry => {
      if (ignored.has(entry.name) || entry.isSymbolicLink()) return
      const file = join(path, entry.name)
      if (generated.has(file)) return
      if (entry.isDirectory()) return collect(file)
      if (entry.isFile()) files.push(file)
    }))
  }
  await Promise.all(sources.map(collect))
  // Include each path so deleting or changing an older file cannot be hidden
  // by a newer timestamp elsewhere in the tree. Directory reads can overlap.
  return JSON.stringify(await Promise.all([...new Set(files)].sort().map(async file => {
    try {
      const info = await stat(file, { bigint:true })
      return [file, String(info.mtimeNs), String(info.ctimeNs), Number(info.size)]
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      return [file]
    }
  })))
}

async function hasEntry(directory) {
  const entry = await stat(join(directory, 'index.html')).catch(() => null)
  return entry?.isFile() && entry.size > 0
}

export function workspaceLocalPreview(applicationRoot) {
  let publicConfig = {}
  if (process.env.MOBILE_WORKSPACE_LOCAL_SOURCE_PREVIEW !== '1' ||
      basename(applicationRoot) !== 'supabase-mobile-workspace' ||
      process.env.MOBILE_WORKSPACE_MULTI_SERVERS === '1') return false
  const pro = resolve(import.meta.dirname, '..')
  const modules = dirname(applicationRoot)
  const discover = () => readdirSync(modules, { withFileTypes:true })
    .filter(entry => entry.isDirectory() && entry.name !== basename(applicationRoot) &&
      /^supabase-mobile-[a-z][a-z0-9-]*$/.test(entry.name) && existsSync(join(modules, entry.name, 'package.json')))
    .map(entry => entry.name.slice('supabase-mobile-'.length))
  const available = new Set(discover())
  const outputs = new Map()
  const builds = new Map()
  const compilers = new Set()
  let closed = false
  let cache
  // The compiler writes generated sources into its own consumer's src folder.
  // Different apps are independent, even when one compiler is still running.
  const writers = new Map()
  function discard(directory) {
    if (directory && inside(cache, directory)) return rm(directory, { recursive:true, force:true }).catch(() => {})
  }
  function build(app, origin, logger) {
    const key = app + '@' + origin
    if (builds.has(key)) return builds.get(key)
    const directory = join(modules, 'supabase-mobile-' + app)
    const task = (async () => {
      if (closed) throw new Error('工作台已关闭')
      const stamp = await revision(directory, pro)
      const current = outputs.get(key)
      if (current?.stamp === stamp && await hasEntry(current.next)) return
      const prior = writers.get(directory) || Promise.resolve()
      const building = prior.then(async () => {
        if (closed) throw new Error('工作台已关闭')
        // A local-only server hook can supply a child's development endpoints
        // without opening a second port or exporting private settings to H5.
        const entry = join(directory, localService)
        let service
        if (existsSync(entry)) {
          const url = pathToFileURL(entry)
          url.searchParams.set('mtime', String((await stat(entry)).mtimeMs))
          const { createLocalService } = await import(url.href)
          service = createLocalService(directory)
        }
        const next = await compile(app, origin, directory, logger, stamp)
        outputs.set(key, { stamp, next, previous:current?.next, service })
        await discard(current?.previous)
      })
      const settled = building.catch(() => {})
      writers.set(directory, settled)
      try {
        await building
      } finally {
        if (writers.get(directory) === settled) writers.delete(directory)
      }
    })()
    const tracked = task.finally(() => builds.delete(key))
    builds.set(key, tracked)
    return tracked
  }
  async function compile(app, origin, directory, logger, stamp) {
    if (closed) throw new Error('工作台已关闭')
    cache ||= mkdtempSync(join(tmpdir(), 'workspace-local-h5-'))
    const next = await mkdtemp(join(cache, app + '-'))
    // The Uni dev process sets workspace-specific compiler paths and flags.
    const childEnv = Object.fromEntries(Object.entries(process.env)
      .filter(([key]) => !/^(?:UNI_|VITE_|NPM_|PNPM_|INIT_CWD$|PWD$|NODE_ENV$|NODE_OPTIONS$|NODE_PATH$|MOBILE_X_PROJECT$)/i.test(key)))
    try {
      // Note ships its own Uni compiler. Other consumers resolve theirs through Pro.
      const cli = app === 'note'
        ? [createRequire(join(directory, 'package.json')).resolve('@dcloudio/vite-plugin-uni/bin/uni.js')]
        : [join(pro, 'scripts/mobile-cli.mjs'), 'uni']
      if (closed) throw new Error('工作台已关闭')
      logger.info('[workspace] 正在编译 ' + app + ' 的本地 H5')
      await new Promise((ok, fail) => {
        // Uni defaults to production minification even with --mode development.
        const minify = app === 'note' ? ['--minify', 'esbuild'] : ['--no-minify']
        const child = spawn(process.execPath, [...cli, 'build', '-p', 'h5', '--mode', 'development',
          ...minify, '--outDir', next], {
          cwd: directory, windowsHide:true, stdio:['ignore', 'inherit', 'inherit'],
          env: { ...childEnv, UNI_CLI_CONTEXT:directory, UNI_INPUT_DIR:join(directory, 'src'), UNI_PLATFORM:'h5', MOBILE_PRO_ROOT:pro,
            ...workspaceClientEnv(app, publicConfig.VITE_WORKSPACE_API_URL, publicConfig.VITE_WORKSPACE_API_PUBLIC_KEY),
            VITE_MOBILE_LOCAL_WORKSPACE_BUILD:'1', VITE_MOBILE_LOCAL_WORKSPACE_APP:app, VITE_MOBILE_WORKSPACE_ORIGIN:origin }
        })
        compilers.add(child)
        // Keep the shared promise and app's writer until the process exits, even
        // when a browser has given up and another prepare request arrives.
        let timedOut = false
        const timer = setTimeout(() => {
          timedOut = true
          child.kill('SIGKILL')
        }, compileTimeout)
        child.once('error', fail)
        child.once('close', (code, signal) => {
          clearTimeout(timer)
          compilers.delete(child)
          if (timedOut) fail(new Error('本地 H5 编译超过 10 分钟，请重试'))
          else if (code === 0) ok()
          else fail(new Error(signal ? '编译进程被 ' + signal + ' 终止' : 'Uni-app 编译退出码 ' + code))
        })
      })
      if (!await hasEntry(next)) throw new Error('未生成本地 H5 入口')
      if (await revision(directory, pro) !== stamp) throw new Error('编译期间源码已更新，请重试')
      return next
    } catch (error) {
      await discard(next)
      throw error
    }
  }
  return {
    name: 'workspace-local-source-preview',
    apply: 'serve',
    config() {
      // An empty list is still a local workbench. It must not open public tools.
      return { define: {'import.meta.env.VITE_MOBILE_LOCAL_SOURCE_APPS':JSON.stringify([...available].join(','))} }
    },
    configureServer(server) {
      publicConfig = server.config.env || {}
      server.httpServer?.once('close', () => {
        closed = true
        for (const child of compilers) child.kill()
      })
      // Same site, distinct origins. Chromium mobile emulation may crop a
      // cross-site child under plain localhost to 1/DPR on each axis.
      server.httpServer?.once('listening', () => {
        const address = server.httpServer.address()
        if (address?.port) server.config.logger.info('[workspace] 本地联调 http://workspace.localhost:' + address.port + '/')
      })
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || '/', 'http://localhost')
        const host = hostPattern.exec(req.headers.host || '')
        const childApp = host?.[2]
        const port = host?.[3]
        const mounted = url.pathname.startsWith(mount)
        if (!mounted && !childApp) {
          if (host && (host[1] === 'localhost' || host[1] === '127.0.0.1') &&
              loopback.has(req.socket.remoteAddress) && req.method === 'GET' && !url.search &&
              (url.pathname === '/' || url.pathname === '/index.html') && req.headers.accept?.includes('text/html')) {
            // Do not forward login fragments or credentials to another origin.
            res.writeHead(302, { Location: 'http://workspace.localhost:' + port + '/#',
              'Referrer-Policy':'no-referrer', 'Cache-Control':'no-store' }).end()
            return
          }
          return next()
        }
        if (!host || !loopback.has(req.socket.remoteAddress)) { res.writeHead(403).end(); return }
        res.setHeader('Cache-Control','no-store')
        res.setHeader('X-Content-Type-Options','nosniff')
        // Some standalone apps request /static assets or reload their origin root.
        const [app, ...parts] = mounted ? url.pathname.slice(mount.length).split('/') : [childApp, url.pathname.slice(1)]
        const localHub = host[1] === 'workspace.localhost'
        if (localHub && req.method === 'POST' && parts.join('/') === 'prepare') {
          // Cross-site forms or pages must not start an arbitrary local compilation.
          const origin = 'http://' + req.headers.host
          if (req.headers.origin !== origin || req.headers['x-workspace-local-preview'] !== '1') {
            res.writeHead(403).end(); return
          }
          // A child may have been checked out since this Vite process started.
          // Recheck the actual directories only for an authorized prepare request.
          if (!discover().includes(app)) { res.writeHead(404).end(); return }
          available.add(app)
          try {
            await build(app, origin, server.config.logger)
            res.writeHead(204).end()
          } catch (error) {
            server.config.logger.warn('[workspace] ' + app + ' 本地 H5 编译未完成: ' + error.message)
            res.writeHead(503).end()
          }
          return
        }
        if (childApp !== app || !available.has(app)) { res.writeHead(404).end(); return }
        const origin = 'http://workspace.localhost:' + port
        const key = app + '@' + origin
        let current = outputs.get(key)
        if (!mounted && current?.service && await current.service(req, res)) return
        if (!['GET','HEAD'].includes(req.method || '')) {
          res.writeHead(404).end(); return
        }
        const file = parts.join('/') || 'index.html'
        if (!/^[a-zA-Z0-9_.~%+@/-]+$/.test(file) || file.includes('%') || file.split('/').some(p => !p || p === '.' || p === '..')) {
          res.writeHead(404).end(); return
        }
        // Reloading an already prepared child bypasses the hub's prepare POST.
        // Only local document navigations may revalidate it. Never let a remote
        // page, asset request or an unprepared app start a compilation here.
        if (current && file === 'index.html' && req.method === 'GET' &&
            req.headers['sec-fetch-mode'] === 'navigate' &&
            ['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) {
          try {
            await build(app, origin, server.config.logger)
            current = outputs.get(key)
          } catch (error) {
            server.config.logger.warn('[workspace] ' + app + ' 本地 H5 刷新失败: ' + error.message)
            res.writeHead(503).end()
            return
          }
        }
        for (const root of [current?.next, file !== 'index.html' ? current?.previous : undefined]) {
          if (!root) continue
          const actual = await realpath(join(root, file)).catch(() => '')
          if (!actual || !inside(root, actual)) continue
          const info = await stat(actual).catch(() => null)
          if (!info?.isFile()) continue
          res.writeHead(200, {'Content-Type':mime[extname(file)] || 'application/octet-stream','Content-Length':info.size})
          if (req.method === 'HEAD') res.end()
          else createReadStream(actual).on('error', () => res.destroy()).pipe(res)
          return
        }
        res.writeHead(404).end()
      })
    },
  }
}
