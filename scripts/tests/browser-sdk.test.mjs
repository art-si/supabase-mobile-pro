import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

function fixture(options = {}) {
  const scripts = []
  const timers = new Map()
  let sdk
  let sequence = 0
  const exports = {}
  const document = {
    createElement: () => ({ remove() { this.removed = true } }),
    head: { appendChild: script => scripts.push(script) }
  }
  const source = readFileSync(new URL('../../packages/mobile-core/src/browser-sdk.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  Function('exports', 'document', 'setTimeout', 'clearTimeout', outputText)(
    exports, document, callback => { timers.set(++sequence, callback); return sequence }, id => timers.delete(id))
  const load = exports.createBrowserSdkLoader({
    readSdk: () => sdk, url: () => 'https://example.invalid/sdk.js',
    loadError: () => new Error('load failed'), timeoutError: () => new Error('timed out'), ...options
  })
  return { load, scripts, timers, setSdk: value => { sdk = value } }
}
const flush = async () => { for (let n = 0; n < 8; n++) await Promise.resolve() }

test('SDK loads once across concurrent calls and readiness completes before resolution', async () => {
  let prepared = 0
  let makeReady
  const f = fixture({ prepare: () => { prepared++ }, ready: () => new Promise(resolve => { makeReady = resolve }) })
  const first = f.load()
  assert.equal(f.load(), first)
  await flush()
  assert.equal(prepared, 1)
  assert.equal(f.scripts.length, 1)
  assert.equal(f.scripts[0].async, true)
  const sdk = { version: 2 }
  f.setSdk(sdk)
  f.scripts[0].onload()
  await flush()
  assert.equal(f.timers.size, 1)
  makeReady()
  assert.equal(await first, sdk)
  assert.equal(f.timers.size, 0)
  assert.equal(await f.load(), sdk)
  assert.equal(f.scripts.length, 1)
})

test('SDK failure removes its script, retries and ignores a timed-out attempt arriving late', async () => {
  const f = fixture()
  const first = f.load()
  await flush()
  const lateLoad = f.scripts[0].onload
  f.timers.values().next().value()
  await assert.rejects(first, /timed out/)
  assert.equal(f.scripts[0].removed, true)
  const retry = f.load()
  await flush()
  assert.equal(f.scripts.length, 2)
  const sdk = { ready: true }
  f.setSdk(sdk)
  lateLoad()
  assert.equal(f.timers.size, 1)
  f.scripts[1].onload()
  assert.equal(await retry, sdk)
  assert.equal(f.timers.size, 0)
  const failed = fixture()
  const promise = failed.load()
  await flush()
  failed.scripts[0].onerror()
  await assert.rejects(promise, /load failed/)
  assert.equal(failed.scripts[0].removed, true)
  assert.equal(failed.timers.size, 0)
})

test('SDK reuse skips injection; preparation failure and readiness timeout remain retryable', async () => {
  const f = fixture({ prepare: () => { throw new Error('host configuration') } })
  await assert.rejects(f.load(), /host configuration/)
  assert.equal(f.scripts.length, 0)
  assert.equal(f.timers.size, 0)
  const sdk = { ready: true }
  f.setSdk(sdk)
  assert.equal(await f.load(), sdk)
  const waiting = fixture({ ready: () => new Promise(() => {}) })
  waiting.setSdk(sdk)
  const promise = waiting.load()
  await flush()
  waiting.timers.values().next().value()
  await assert.rejects(promise, /timed out/)
  assert.equal(waiting.timers.size, 0)
  assert.equal(waiting.scripts.length, 0)
})
