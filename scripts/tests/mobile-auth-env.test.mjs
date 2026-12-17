import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import test from 'node:test'
import { inspectAuthEnv } from '../check-mobile-auth-env.mjs'

test('reports missing config, rejects non-public credentials, and marks mismatched projects and Shell overrides without exporting values', t => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-auth-env-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const app of ['workspace', 'platform', 'tms']) {
    const directory = join(root, 'supabase-mobile-' + app)
    mkdirSync(directory)
    writeFileSync(join(directory, 'package.json'), '{}')
  }
  const envs = {
    workspace: { VITE_WORKSPACE_API_URL: 'https://shared.example/', VITE_WORKSPACE_API_PUBLIC_KEY: 'sb_publishable_fixture' },
    platform: {},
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
  assert.doesNotMatch(JSON.stringify(result), /https:\/\/|sb_publishable|supplied-by-shell/)
  envs.tms.VITE_PLATFORM_API_PUBLIC_KEY = 'sb_secret_fixture'
  assert.deepEqual(inspectAuthEnv(root, loadEnv)[2].issues, ['VITE_PLATFORM_API_PUBLIC_KEY'])
})