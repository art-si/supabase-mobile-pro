import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { coreSource, coreSourcePath } from '../mobile-core-source.mjs'
import { mobileCoreDevSync, prepareMobileCore } from '../mobile-runtime.mjs'

test('a shared style edit refreshes both running H5 projects without watching the generated output', async t => {
  const root = mkdtempSync(join(tmpdir(), 'pro-dev-sync-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const relative = 'styles/workbench-material.scss'
  const servers = ['left', 'right'].map(name => {
    const app = join(root, name)
    mkdirSync(join(app, 'src'), { recursive: true })
    const target = join(prepareMobileCore(app), relative)
    const watcher = new EventEmitter()
    const httpServer = new EventEmitter()
    watcher.add = path => {
      watcher.source = coreSourcePath(relative)
      assert.ok(watcher.source.startsWith(join(path, 'styles')))
    }
    mobileCoreDevSync(app).configureServer({ watcher, httpServer })
    writeFileSync(target, 'old')
    watcher.emit('all', 'change', target)
    return { target, watcher, httpServer }
  })
  await delay(180)
  for (const { target, watcher } of servers) {
    assert.equal(readFileSync(target, 'utf8'), 'old')
    watcher.emit('all', 'change', watcher.source)
  }
  await delay(180)
  for (const { target, watcher, httpServer } of servers) {
    assert.equal(readFileSync(target, 'utf8'), coreSource(relative))
    httpServer.emit('close')
    assert.equal(watcher.listenerCount('all'), 0)
  }
})
