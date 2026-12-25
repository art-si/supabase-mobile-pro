import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { Writable } from 'node:stream'
import { finished } from 'node:stream/promises'
import { clients, workspaceClientEnv } from '../workspace-clients.mjs'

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

test('a local service is available only on its prepared child origin', async t => {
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
    import { writeFileSync } from 'node:fs'
    writeFileSync(process.argv.at(-1) + '/index.html', 'preview')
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
  assert.equal(preview.config().define['import.meta.env.VITE_MOBILE_LOCAL_SOURCE_APPS'], '""')
  let middleware, builds = 0
  preview.configureServer({
    config:{ logger:{ info(){ builds++ }, warn:assert.fail } },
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
  assert.equal(await request(app, '/service', 'OPTIONS'), 404)
  assert.equal(await request(hub, mount+'prepare', 'POST'), 403)
  assert.equal(await request(hub, mount+'prepare', 'POST', prepare), 404)
  // A new submodule becomes available while the user still has the workbench open.
  writeFileSync(join(child, 'package.json'), '{}')
  assert.equal(await request(hub, mount+'prepare', 'POST', prepare), 204)
  assert.equal(await request(hub, mount+'prepare', 'POST', prepare), 204)
  assert.equal(builds, 1)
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
  assert.equal(builds, 1)
  writeFileSync(join(root, 'packages/mobile-core/src/MobileSelect.vue'), 'updated')
  assert.equal(await request(app, '/', 'GET', { ...navigation, 'sec-fetch-site':'cross-site' }), 200)
  assert.equal(await request(app, '/', 'HEAD', navigation), 200)
  assert.equal(await request(app, '/asset.js', 'GET', navigation), 404)
  assert.equal(await request('fishing.workspace.localhost:5177', '/', 'GET', direct), 404)
  assert.equal(builds, 1)
  assert.deepEqual(await Promise.all([request(app, mount, 'GET', navigation),
    request(app, '/index.html', 'GET', direct)]), [200, 200])
  assert.equal(builds, 2)
  assert.equal(await request(app, '/', 'GET', navigation), 200)
  assert.equal(builds, 2)
})
