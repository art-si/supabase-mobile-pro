import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { Writable } from 'node:stream'
import { finished } from 'node:stream/promises'
import { clients, workspaceClientEnv } from '../workspace-clients.mjs'
import { createMobileViteConfig } from '../mobile-runtime.mjs'

test('local and Pages clients receive only their own public API settings', () => {
  const api = 'https://workbench.example'
  const key = 'sb_publishable_fixture'
  assert.deepEqual(clients, ['platform','tms','vms','mdm','smis','tms-driver','tms-shipper'])
  for (const app of clients) {
    assert.deepEqual(workspaceClientEnv(app, api, key), ['smis','tms-driver','tms-shipper'].includes(app)
      ? { VITE_SUPABASE_URL:api, VITE_SUPABASE_KEY:key }
      : { VITE_PLATFORM_API_URL:api, VITE_PLATFORM_API_PUBLIC_KEY:key })
    assert.throws(() => workspaceClientEnv(app, api, 'sb_secret_not_public'))
  }
  for (const app of ['fishing','note','fms','unlisted']) assert.deepEqual(workspaceClientEnv(app, api, key), {})
})

async function localPreview(t) {
  const scratch = resolve(tmpdir())
  const root = mkdtempSync(join(scratch, 'mobile-preview-test-'))
  const env = process.env
  process.env = { ...env, TMP:root, TEMP:root, TMPDIR:root,
    MOBILE_WORKSPACE_LOCAL_SOURCE_PREVIEW:'1', MOBILE_WORKSPACE_MULTI_SERVERS:'0' }
  t.after(() => {
    process.env = env
    if (dirname(root) === scratch && basename(root).startsWith('mobile-preview-test-'))
      rmSync(root, { recursive:true, force:true })
  })
  const scripts = join(root, 'scripts')
  const modules = join(root, 'modules')
  const child = join(modules, 'supabase-mobile-fishing')
  const plugin = join(scripts, 'workspace-local-preview.mjs')
  for (const dir of [scripts, join(root, 'packages/mobile-core/src'), join(child, 'scripts'), join(child, 'src')])
    mkdirSync(dir, { recursive:true })
  copyFileSync(resolve(import.meta.dirname, '../workspace-local-preview.mjs'), plugin)
  copyFileSync(resolve(import.meta.dirname, '../workspace-clients.mjs'), join(scripts, 'workspace-clients.mjs'))
  writeFileSync(join(scripts, 'mobile-cli.mjs'), `
    import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
    const out = process.argv.at(-1)
    writeFileSync('last-output', out)
    writeFileSync('preview-options', JSON.stringify(process.argv.slice(2)))
    if (process.env.VITE_MOBILE_LOCAL_WORKSPACE_APP !== 'note') {
      mkdirSync('src/_mobile-core', {recursive:true})
      mkdirSync('src/static/fonts', {recursive:true})
      writeFileSync('src/static/fonts/NotoSansSC-OFL.txt', 'generated')
    }
    writeFileSync(out + '/index.html', 'preview')
    if (existsSync('edit')) writeFileSync('src/edit.vue', 'new input')
    if (existsSync('fail')) process.exitCode = 1
    if (existsSync('stall')) setTimeout(() => process.exit(1), 15000)
    if (existsSync('hold')) {
      const deadline = setTimeout(() => process.exit(1), 15000)
      const poll = setInterval(() => {
        if (existsSync('hold')) return
        clearTimeout(deadline)
        clearInterval(poll)
      }, 25)
    }
  `)
  writeFileSync(join(child, 'scripts/workspace-local.mjs'), `
    export function createLocalService() {
      return (req, res) => {
        if (req.url !== '/service') return false
        res.writeHead(204).end()
        return true
      }
    }
  `)
  const { workspaceLocalPreview } = await import(pathToFileURL(plugin))
  const preview = workspaceLocalPreview(join(modules, 'supabase-mobile-workspace'))
  assert.equal(preview.apply, 'serve')
  assert.equal(preview.config().define['import.meta.env.VITE_MOBILE_LOCAL_SOURCE_APPS'], '""')
  let middleware
  const logs = { builds:0, warnings:[] }
  preview.configureServer({
    config:{ logger:{ info(){ logs.builds++; logs.started?.() }, warn(message){ logs.warnings.push(message) } } },
    middlewares:{ use(fn){ middleware = fn } }
  })
  const hub = 'workspace.localhost:5176', app = 'fishing.' + hub
  async function request(host, url, method, headers = {}, remoteAddress = '127.0.0.1') {
    let status
    const req = { headers:{ host, ...headers }, url, method, socket:{ remoteAddress } }
    const res = new Writable({ write(chunk, encoding, done) { done() } })
    res.setHeader = () => {}
    res.writeHead = code => { status = code; return res }
    await middleware(req, res, () => { status = 'pass' })
    if (status !== 'pass') await finished(res)
    return status
  }
  const mount = '/__workspace-local/fishing/'
  const prepare = { origin:'http://' + hub, 'x-workspace-local-preview':'1' }
  const open = () => request(hub, mount+'prepare', 'POST', prepare)
  const output = () => readFileSync(join(child, 'last-output'), 'utf8')
  return { root, child, hub, app, request, mount, prepare, open, output, logs }
}

test('only the single-server H5 child skips JS, CSS and size-report compression', async t => {
  const { root, child, hub, request, prepare, open } = await localPreview(t)
  writeFileSync(join(child, 'package.json'), '{}')
  writeFileSync(join(child, 'src/pages.json'), '{"pages":[{"path":"pages/home/index"}]}')
  assert.equal(await open(), 204)
  const args = dir => JSON.parse(readFileSync(join(dir, 'preview-options'), 'utf8')).slice(0, -2)
  assert.deepEqual(args(child), ['uni', 'build', '-p', 'h5', '--mode', 'development', '--no-minify'])

  // Note has a separate CLI. Exercise its argv without loading a real compiler.
  const note = join(dirname(child), 'supabase-mobile-note')
  const tool = join(note, 'node_modules/@dcloudio/vite-plugin-uni')
  mkdirSync(join(note, 'src'), { recursive:true })
  mkdirSync(join(tool, 'bin'), { recursive:true })
  writeFileSync(join(note, 'package.json'), '{}')
  writeFileSync(join(tool, 'package.json'), '{"type":"module"}')
  copyFileSync(join(root, 'scripts/mobile-cli.mjs'), join(tool, 'bin/uni.js'))
  assert.equal(await request(hub, '/__workspace-local/note/prepare', 'POST', prepare), 204)
  assert.deepEqual(args(note), ['build', '-p', 'h5', '--mode', 'development', '--minify', 'esbuild'])

  const env = { ...process.env, UNI_PLATFORM:'h5', VITE_MOBILE_LOCAL_WORKSPACE_BUILD:'1',
    VITE_MOBILE_LOCAL_WORKSPACE_APP:'fishing', MOBILE_X_PROJECT:'' }
  function options(overrides) {
    process.env = { ...env, ...overrides }
    const { cssMinify, reportCompressedSize } = createMobileViteConfig(child, () => []).build
    return [cssMinify, reportCompressedSize]
  }
  assert.deepEqual(options({}), [false, false])
  for (const other of [
    { VITE_MOBILE_LOCAL_WORKSPACE_BUILD:'' }, { MOBILE_WORKSPACE_LOCAL_SOURCE_PREVIEW:'' },
    { MOBILE_WORKSPACE_MULTI_SERVERS:'1' }, { VITE_MOBILE_LOCAL_WORKSPACE_APP:'note' },
    { UNI_PLATFORM:'mp-weixin' }
  ]) assert.deepEqual(options(other), [undefined, undefined])
})

test('local output tracks external service assets, helpers and Pro build tools', async t => {
  const { root, child, open, logs } = await localPreview(t)
  writeFileSync(join(child, 'package.json'), '{}')
  assert.equal(await open(), 204)
  for (const file of [join(child, 'assets/brand/mark.svg'), join(child, 'scripts/service-adapter.ts'),
    join(child, 'supabase/functions/_shared/service.ts'), join(child, 'scripts/index-data.ts'),
    join(root, 'scripts/mobile-runtime.mjs'), join(root, 'scripts/mobile-core-sync.mjs'),
    join(root, 'scripts/workspace-clients.mjs'), join(child, 'mobile-x.json'),
    join(root, 'packages/mobile-core/glass-kit/vite.mjs'),
    join(root, 'pnpm-lock.yaml')]) {
    const previous = logs.builds
    mkdirSync(dirname(file), { recursive:true })
    writeFileSync(file, 'new input')
    assert.equal(await open(), 204)
    assert.equal(await open(), 204)
    assert.equal(logs.builds, previous + 1, file)
  }
})

test('a local service is available only on its prepared child origin', async t => {
  const { root, child, hub, app, request, mount, prepare, logs } = await localPreview(t)
  assert.equal(await request(app, '/service', 'OPTIONS'), 404)
  assert.equal(await request(hub, mount+'prepare', 'POST'), 403)
  assert.equal(await request(hub, mount+'prepare', 'POST', prepare), 404)
  // A new submodule becomes available while the user still has the workbench open.
  writeFileSync(join(child, 'package.json'), '{}')
  assert.equal(await request(hub, mount+'prepare', 'POST', prepare), 204)
  assert.equal(await request(hub, mount+'prepare', 'POST', prepare), 204)
  assert.equal(logs.builds, 1)
  assert.equal(await request(app, '/service', 'OPTIONS'), 204)
  assert.equal(await request(app, '/', 'HEAD'), 200)
  assert.equal(await request(app, mount+'service', 'OPTIONS'), 404)
  assert.equal(await request(hub, '/service', 'OPTIONS'), 'pass')
  assert.equal(await request('note.' + hub, '/service', 'OPTIONS'), 404)
  assert.equal(await request('fishing.workspace.localhost:5177', '/service', 'OPTIONS'), 404)
  assert.equal(await request(app, '/service', 'OPTIONS', {}, '192.0.2.1'), 403)

  const navigation = { 'sec-fetch-mode':'navigate', 'sec-fetch-site':'same-origin' }
  const direct = { ...navigation, 'sec-fetch-site':'none' }
  assert.equal(await request(app, '/', 'GET', direct), 200)
  assert.equal(logs.builds, 1)
  writeFileSync(join(root, 'packages/mobile-core/src/MobileSelect.vue'), 'updated')
  assert.equal(await request(app, '/', 'GET', { ...navigation, 'sec-fetch-site':'cross-site' }), 200)
  assert.equal(await request(app, '/', 'HEAD', navigation), 200)
  assert.equal(await request(app, '/asset.js', 'GET', navigation), 404)
  assert.equal(await request('fishing.workspace.localhost:5177', '/', 'GET', direct), 404)
  assert.equal(logs.builds, 1)
  assert.deepEqual(await Promise.all([request(app, mount, 'GET', navigation),
    request(app, '/index.html', 'GET', direct)]), [200, 200])
  assert.equal(logs.builds, 2)
  assert.equal(await request(app, '/', 'GET', navigation), 200)
  assert.equal(logs.builds, 2)
  assert.deepEqual(logs.warnings, [])
})

test('preview reuses clean outputs, notices older inputs and never publishes partial builds', async t => {
  const { child, open, output, logs } = await localPreview(t)
  writeFileSync(join(child, 'package.json'), '{}')
  const older = join(child, 'src/older.vue')
  const newer = join(child, 'src/newer.vue')
  writeFileSync(older, 'before')
  writeFileSync(newer, 'latest')
  const future = new Date(Date.now() + 60_000)
  utimesSync(newer, future, future)
  assert.deepEqual(await Promise.all([open(), open()]), [204, 204])
  const first = output()
  assert.equal(await open(), 204)
  assert.equal(logs.builds, 1)
  assert.equal(output(), first)
  writeFileSync(older, 'updated')
  assert.equal(await open(), 204)
  assert.equal(logs.builds, 2)
  const good = output()
  assert.notEqual(good, first)
  rmSync(older)
  writeFileSync(join(child, 'fail'), '')
  assert.equal(await open(), 503)
  assert.equal(existsSync(output()), false)
  assert.equal(existsSync(join(good, 'index.html')), true)
  rmSync(join(child, 'fail'))
  writeFileSync(join(child, 'edit'), '')
  assert.equal(await open(), 503)
  assert.equal(existsSync(output()), false)
  rmSync(join(child, 'edit'))
  assert.equal(await open(), 204)
  rmSync(join(output(), 'index.html'))
  assert.equal(await open(), 204)
  assert.equal(logs.builds, 6)
  assert.equal(logs.warnings.length, 2)
})

test('a different app can start while repeated requests share a single busy compiler', async t => {
  const { child, hub, request, prepare, open, logs, output } = await localPreview(t)
  const driver = join(dirname(child), 'supabase-mobile-tms-driver')
  mkdirSync(join(driver, 'src'), { recursive:true })
  for (const dir of [child, driver]) writeFileSync(join(dir, 'package.json'), '{}')
  const hold = join(child, 'hold')
  writeFileSync(hold, '')
  const first = Promise.withResolvers()
  logs.started = () => {
    if (logs.builds === 1) first.resolve()
    if (logs.builds === 2) rmSync(hold)
  }
  const fishing = open()
  await first.promise
  const other = request(hub, '/__workspace-local/tms-driver/prepare', 'POST', prepare)
  assert.deepEqual(await Promise.all([fishing, open(), other]), [204, 204, 204])
  assert.equal(logs.builds, 2)
  const driverOutput = readFileSync(join(driver, 'last-output'), 'utf8')
  assert.notEqual(driverOutput, output())
  assert.equal(dirname(driverOutput), dirname(output()))
  assert.equal(await request('tms-driver.' + hub, '/', 'HEAD'), 200)
})

test('a hung compiler times out once and the next prepare can retry', async t => {
  const { child, open, logs } = await localPreview(t)
  writeFileSync(join(child, 'package.json'), '{}')
  writeFileSync(join(child, 'stall'), '')
  t.mock.timers.enable({ apis:['setTimeout'] })
  const started = Promise.withResolvers()
  logs.started = started.resolve
  const requests = Promise.all([open(), open()])
  await started.promise
  t.mock.timers.tick(10 * 60_000)
  assert.deepEqual(await requests, [503, 503])
  t.mock.timers.reset()
  assert.equal(logs.builds, 1)
  assert.match(logs.warnings[0], /超过 10 分钟/)
  rmSync(join(child, 'stall'))
  assert.equal(await open(), 204)
  assert.equal(logs.builds, 2)
})
