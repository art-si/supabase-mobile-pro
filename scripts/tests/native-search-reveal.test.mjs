import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const source = readFileSync(new URL('../../packages/mobile-core/src/native-search-reveal.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 } })

function setup(reduce = false) {
  let time = 0, rows = 0, next, dispose, update
  const vue = {
    ref: value => ({ value }),
    computed: read => ({ get value() { return read() } }),
    watch: (read, changed) => { update = () => changed(read()); update() },
    onScopeDispose: callback => { dispose = callback }
  }
  const modules = {
    vue,
    './glass-binding': { bindGlass: () => reduce ? 0 : 1 },
    './frame-scheduler': { createFrameScheduler: draw => ({
      schedule: () => { next = draw }, cancel: () => { next = undefined }
    }) }
  }
  const api = {}
  new Function('exports','require','Date',js.outputText)(api, key => modules[key], { now: () => time })
  const state = api.useNativeSearchReveal(() => true, () => rows, () => 'places')
  return {
    change(height) { rows = height; update() },
    tick(ms) { time += ms; const fn = next; next = undefined; fn?.() },
    get height() { return parseFloat(state.clip.value.height) },
    get leaving() { return state.leaving.value },
    get scheduled() { return !!next },
    dispose
  }
}

test('search reveal clips rows during entry, then yields to their natural height', () => {
  const r = setup()
  r.change(79)
  r.tick(32)
  assert.ok(r.height > 0 && r.height < 79)
  r.tick(188)
  assert.ok(Number.isNaN(r.height))
  assert.equal(r.scheduled, false)
  r.change(0)
  assert.equal(r.leaving, true)
  r.tick(220)
  assert.equal(r.leaving, false)
})

test('an interrupted reveal restarts from the rendered height and releases its frame', () => {
  const r = setup()
  r.change(210)
  r.tick(48)
  const halfway = r.height
  r.change(0)
  assert.equal(r.height, halfway)
  r.tick(32)
  assert.ok(r.height < halfway)
  r.change(79)
  assert.equal(r.leaving, false)
  r.dispose()
  assert.equal(r.scheduled, false)
})

test('reduced motion shows and removes all results immediately', () => {
  const r = setup(true)
  r.change(79)
  assert.equal(r.scheduled, false)
  r.change(0)
  assert.equal(r.leaving, false)
})
