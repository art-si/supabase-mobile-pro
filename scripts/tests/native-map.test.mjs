import { coreSource } from '../mobile-core-source.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = coreSource('native-map.ts')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText

test('restoring an Android map always uses an explicit coordinate pair and a mounted, consented AMap', () => {
  const body = coreSource('components/MobileNativeMap.vue').match(/^function restoreCenter\([^]*?^}/m)[0]
  const calls = [], fail = () => {}
  let moves = 0
  const state = {
    pitch:{ begin:() => moves++, finish:() => {} },
    mounted:true, rendered:{ value:true }, canMount:{ value:true }, provider:'amap',
    props:{ longitude:120.14405, latitude:30.246337 },
    recenterMobileMap: () => false,
    getMapContext: () => ({ moveToLocation: options => calls.push({ ...options }) })
  }
  const restore = runInNewContext(ts.transpileModule(body, {
    compilerOptions: { target:ts.ScriptTarget.ES2022 }
  }).outputText + '\nrestoreCenter', state)
  assert.equal(restore(fail), true)
  for (const change of [
    { mounted:false }, { rendered:{ value:false } }, { canMount:{ value:false } },
    { provider:'tencent' }, { props:{ latitude:31 } }, { props:{ longitude:118 } },
    { props:{ longitude:Infinity, latitude:25 } }, { props:{ longitude:118, latitude:98 } },
    { getMapContext:() => undefined }, { getMapContext:() => { throw Error('detached') } }
  ]) {
    const initial = { ...state }
    Object.assign(state, change)
    assert.equal(restore(fail), false)
    Object.assign(state, initial)
  }
  assert.deepEqual(calls, [{ ...state.props, fail }])
  assert.equal(moves, 1)
  state.props.mapId = 'active-map'
  state.recenterMobileMap = (...args) => { calls.push(args); return true }
  assert.equal(restore(fail), true)
  assert.deepEqual(calls.slice(1), [['active-map', 120.14405, 30.246337]])
  assert.equal(moves, 1, 'the immediate update does not also schedule an animated fallback')
})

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

test('tilted bounds use the visible four corners and ignore incomplete or wrapped projections', async () => {
  const exports = {}
  runInNewContext(compiled, { exports })
  const fit = exports.visibleMapRegion
  const points = []
  const result = await fit(390, 733, async ({ x, y }) => {
    points.push([x, y])
    return { longitude: 115 + (x ? 1 : -1) * (y ? .5 : 1), latitude: y ? 30 : 32 }
  })
  assert.deepEqual(points, [[0,0],[390,0],[0,733],[390,733]])
  assert.deepEqual({ ...result.southwest }, { longitude:114, latitude:30 })
  assert.deepEqual({ ...result.northeast }, { longitude:116, latitude:32 })
  for (const bad of [undefined, { longitude:NaN, latitude:30 }, { longitude:-179, latitude:30 }]) {
    assert.equal(await fit(390,733,async ({ x, y }) =>
      x && !y ? bad : { longitude:x ? 120 : 119, latitude:y ? 29 : 30 }), undefined)
  }
  assert.equal(await fit(0, 733, () => { throw Error('empty viewport') }), undefined)
})

function harness() {
  const exports = {}, callbacks = [], cancelled = new Set()
  runInNewContext(compiled, { exports, setTimeout(callback, delay) {
    callbacks.push({ callback, delay }); return callbacks.length
  }, clearTimeout(id) { cancelled.add(id) } })
  let failures = 0
  const deadline = exports.createNativeMapLoadDeadline(() => failures++)
  return { deadline, callbacks, cancelled, failures: () => failures,
    regionEvents: exports.createNativeMapRegionEvents, createPitch: exports.createNativeMapPitch }
}

test('changing Android pitch during a search or recenter preserves the move and honors the latest tap', () => {
  const { createPitch, callbacks } = harness()
  const applied = []
  const pitch = createPitch(value => applied.push(value))
  pitch.request(false)
  pitch.begin()
  pitch.request(true)
  pitch.begin()
  callbacks[0].callback()
  assert.deepEqual(applied, [false])
  pitch.finish()
  pitch.finish()
  pitch.begin()
  pitch.request(true)
  pitch.request(false)
  pitch.finish()
  assert.deepEqual(applied, [false, true, false])
})

test('a no-op camera update releases pending pitch but a detached map drops it', () => {
  const { createPitch, callbacks } = harness()
  const applied = []
  const pitch = createPitch(value => applied.push(value))
  pitch.begin()
  pitch.request(true)
  callbacks[0].callback()
  pitch.finish()
  pitch.begin()
  pitch.request(false)
  pitch.reset()
  callbacks[1].callback()
  pitch.finish()
  assert.deepEqual(applied, [true])
})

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
