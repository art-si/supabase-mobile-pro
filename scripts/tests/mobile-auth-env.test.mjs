import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import test from 'node:test'
import { inspectAuthEnv } from '../check-mobile-auth-env.mjs'
import { developmentServers } from '../workbench-development.mjs'

test('local links use overridden ports and reject duplicate or invalid server configurations', () => {
  const local = developmentServers({ MOBILE_DEV_PORT_DRIVER: '19080' })
  assert.equal(local.origin('driver'), 'http://localhost:19080')
  assert.throws(() => local.origin('unknown'))
  for (const value of ['', '-2', '0', '1.5', '65536', String(local.ports.tms)]) {
    assert.throws(() => developmentServers({ MOBILE_DEV_PORT_DRIVER: value }), /MOBILE_DEV_PORT_DRIVER/)
  }
})

test('reports missing config, rejects non-public credentials, and marks mismatched projects and Shell overrides without exporting values', t => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-auth-env-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const app of ['workspace', 'platform', 'tms', 'mdm', 'offline']) {
    const directory = join(root, 'supabase-mobile-' + app)
    mkdirSync(directory)
    writeFileSync(join(directory, 'package.json'), '{}')
  }
  const envs = {
    workspace: { VITE_WORKSPACE_API_URL: 'https://shared.example/', VITE_WORKSPACE_API_PUBLIC_KEY: 'sb_publishable_fixture' },
    platform: {},
    mdm: {},
    tms: { VITE_PLATFORM_API_URL: 'https://other.example', VITE_PLATFORM_API_PUBLIC_KEY: 'sb_publishable_fixture' },
  }
  const loadEnv = (mode, directory) => {
    assert.equal(mode, 'development')
    return envs[basename(directory).replace('supabase-mobile-', '')]
  }
  const result = inspectAuthEnv(root, loadEnv, { VITE_PLATFORM_API_URL: 'supplied-by-shell' })
  const [workspace, platform, tms, vms] = result
  assert.deepEqual(workspace.issues, [])
  assert.deepEqual(platform.issues, ['VITE_PLATFORM_API_URL', 'VITE_PLATFORM_API_PUBLIC_KEY'])
  assert.equal(tms.differentProject, true)
  assert.deepEqual(tms.overrides, ['VITE_PLATFORM_API_URL'])
  assert.equal(vms.absent, true)
  assert.deepEqual(result.find(row => row.app === 'mdm').issues, platform.issues)
  assert.ok(!inspectAuthEnv(root, loadEnv, {}, true).some(row => row.app === 'mdm'))
  assert.equal(result.some(row => row.app === 'offline'), false)
  assert.doesNotMatch(JSON.stringify(result), /https:\/\/|sb_publishable|supplied-by-shell/)
  envs.tms.VITE_PLATFORM_API_PUBLIC_KEY = 'sb_secret_fixture'
  assert.deepEqual(inspectAuthEnv(root, loadEnv)[2].issues, ['VITE_PLATFORM_API_PUBLIC_KEY'])
})
