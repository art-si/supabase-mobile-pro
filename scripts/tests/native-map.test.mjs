import { coreSource } from '../mobile-core-source.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = coreSource('native-map.ts')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
test('overview zoom follows the measured longitude span at each screen width', () => {
  const exports = {}
  runInNewContext(compiled, { exports })
  const fit = exports.nativeOverviewZoom
  for (const width of [320, 361 + 1 / 3, 394, 740]) {
    const span = width * 360 / (256 * 2 ** 4)
    for (const factor of [Math.SQRT1_2, 1, Math.SQRT2]) {
      const half = factor * span / 2
      const zoom = fit(width, 4, 104 - half, 104 + half)
      assert.ok(Math.abs(zoom - 4 - Math.log2(factor)) < 1e-6)
    }
  }
  assert.equal(fit(361, 4, 90, 90), 4)
  assert.equal(fit(361, 4, 178, -178), 4)
  assert.equal(fit(0, 4, 80, 128), 4)
  assert.equal(fit(361, 4, NaN, 123), 4)
  assert.equal(fit(361, 4, -180, 180), 4)
  assert.equal(fit(361, 4, 88, 119.8), 4)
})

function harness() {
  const exports = {}, callbacks = [], cancelled = new Set()
  runInNewContext(compiled, { exports, setTimeout(callback, delay) {
    callbacks.push({ callback, delay }); return callbacks.length
  }, clearTimeout(id) { cancelled.add(id) } })
  let failures = 0
  const deadline = exports.createNativeMapLoadDeadline(() => failures++)
  return { deadline, callbacks, cancelled, failures: () => failures, regionEvents: exports.createNativeMapRegionEvents }
}

test('an uninitialized native map reports one bounded failure', () => {
  const h = harness()
  h.deadline.start()
  assert.equal(h.callbacks[0].delay, 15000)
  assert.equal(h.failures(), 0)
  h.callbacks[0].callback()
  h.callbacks[0].callback()
  assert.equal(h.failures(), 1)
})

test('ready, native error or unmount cancellation suppresses even a queued callback', () => {
  const h = harness()
  h.deadline.start()
  h.deadline.cancel()
  h.deadline.cancel()
  assert.ok(h.cancelled.has(1))
  h.callbacks[0].callback()
  assert.equal(h.failures(), 0)
})

test('retry replaces the previous deadline and ignores stale initialization failures', () => {
  const h = harness()
  h.deadline.start()
  h.deadline.start()
  assert.ok(h.cancelled.has(1))
  h.callbacks[0].callback()
  assert.equal(h.failures(), 0)
  h.callbacks[1].callback()
  assert.equal(h.failures(), 1)
})

test('Harmony AMap classifies a paired camera change using the SDK end cause', () => {
  const received = []
  const events = harness().regionEvents('amap', event => received.push(event))
  events.handle({ detail: { type: 'begin', causedBy: null } })
  assert.equal(received.length, 0)
  const end = { detail: { type: 'end', causedBy: 'scale' } }
  events.handle(end)
  assert.equal(received.length, 2)
  assert.equal(received[0].detail.type, 'begin')
  assert.equal(received[0].detail.causedBy, 'scale')
  assert.equal(received[1], end)
})

test('AMap pending begins do not turn programmatic or invalidated ends into gestures', () => {
  const received = []
  const events = harness().regionEvents('amap', event => received.push(event))
  events.handle({ detail: { type: 'begin', causedBy: null } })
  const update = { detail: { type: 'end', causedBy: 'update' } }
  events.handle(update)
  events.handle({ detail: { type: 'begin', causedBy: null } })
  events.reset()
  const stale = { detail: { type: 'end', causedBy: 'drag' } }
  events.handle(stale)
  assert.deepEqual(received, [update, stale])
})

test('Tencent forwards both phases without reclassifying events', () => {
  const received = []
  const events = harness().regionEvents('tencent', event => received.push(event))
  const begin = { detail: { type: 'begin', causedBy: 'drag' } }
  const end = { detail: { type: 'end', causedBy: 'drag' } }
  events.handle(begin)
  events.handle(end)
  assert.deepEqual(received, [begin, end])
})
