import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createBrowserPKCE } from '../../packages/mobile-core/src/mobile-oauth.ts'

const android = name => readFileSync(new URL('../android/' + name, import.meta.url), 'utf8')

test('browser and Android sign-in create a fresh URL-safe S256 proof per attempt', async () => {
  const [verifier, challenge] = await createBrowserPKCE(globalThis)
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/)
  assert.equal(challenge, createHash('sha256').update(verifier).digest('base64url'))
  assert.notEqual((await createBrowserPKCE(globalThis))[0], verifier)
})

test('only the workspace installs the exact browser callback and clips no launcher corners', () => {
  const template = android('AndroidManifest.xml')
  const build = android('../android.mjs')
  assert.match(template, /<!-- Workspace sign-in -->/)
  assert.match(build, /<!-- Workspace sign-in -->', app\.workspace \?/)
  assert.match(build, /android:scheme="com\.artsi\.mobileworkspace" android:host="auth" android:path="\/callback"/)
  const links = android('WorkspaceLinks.java')
  assert.match(links, /"com\.artsi\.mobileworkspace:\/\/auth\/callback"/)
  assert.match(links, /pendingLogin == null/)
  assert.doesNotMatch(links, /code_verifier|refresh_token|access_token/)
  const splash = android('workspace_splash.xml')
  assert.match(splash, /android:drawable="@drawable\/workspace_launcher"/)
  const size = Number(splash.match(/android:width="(\d+)dp"/)?.[1])
  assert.ok(size > 0 && size * Math.SQRT2 <= 192)
  assert.match(splash, new RegExp('android:height="' + size + 'dp"'))
})
