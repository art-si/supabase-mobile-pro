import '../fixtures/use-render-control.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { captureTab, harmonyTouchOptions, replayTabPair, switches, tabCoverage, tabErrors, tabTable } from '../render-tabs.mjs'

function sample(platform, step) {
  const times = { down: step.taps.length === 2 ? [42, 200] : [200],
    up: step.taps.length === 2 ? [66, 220] : [220], capture: 338, end: 590, offset: 118 }
  const stats = { page: { changed: 0 } }
  const body = { changed: 1200 }
  const pair = () => structuredClone({ stats, scaled: { stats: structuredClone(stats) },
    repeat: { h5: { body }, native: { body: { ...body } } } })
  const settled = pair()
  if (step.roundTrip) settled.returned = { h5: stats, native: structuredClone(stats) }
  return { name: platform + '-tab-' + step.key, h5: times, native: structuredClone(times), errors: [],
    direction: step.taps.at(-1) > step.from ? 'next' : 'previous', before: pair(), moving: pair(), settled }
}

test('tab changes have an independent fixed denominator for forward, reverse, rapid and multi-tab jumps', () => {
  assert.deepEqual(switches.map(s => [s.from, ...s.taps]), [[0, 1], [1, 0], [0, 1, 3], [3, 0], [0, 1, 0], [0, 2], [2, 0]])
  const results = ['android', 'harmony'].flatMap(platform => switches.map(step => sample(platform, step)))
  const report = { results, errors: [] }
  assert.deepEqual(tabCoverage(report), { expected: 14, passed: 14, missing: [], complete: true })
  assert.match(tabTable({ ...report, coverage: tabCoverage(report) }), /android-tab-rapid-moving-native.png/)
  report.errors.push('page error')
  assert.equal(tabCoverage(report).complete, false)
  report.errors.pop()
  results[2].errors.push('trace not verified')
  assert.equal(tabCoverage(report).passed, 13)
  results[2].errors.pop()
  results.pop()
  assert.deepEqual(tabCoverage(report).missing, ['harmony-tab-leave'])
  results.push(results[0])
  assert.equal(tabCoverage(report).passed, 12)
})

test('A to B to A distinguishes an interrupted slide from cancellation before arrival', () => {
  const step = switches.find(s => s.key === 'reverse')
  const row = sample('harmony', step)
  assert.deepEqual(tabErrors(step, row), [])
  row.settled.returned.native.page.changed = 1
  assert.ok(tabErrors(step, row).length)
  row.settled.returned.native.page.changed = 0
  for (const phase of ['moving', 'settled']) {
    for (const side of ['native', 'h5']) row[phase].repeat[side].body.changed = 0
  }
  assert.ok(tabErrors(step, row).length)
  row.direction = undefined
  row.originActive = true
  assert.ok(tabErrors(step, row).length)
  row.interrupted = { turn: 'next', originActive: true }
  assert.deepEqual(tabErrors(step, row), [])
  row.moving.repeat.native.body.changed = 1
  assert.ok(tabErrors(step, row).length)
  row.moving.repeat.native.body.changed = 0
  row.traceError = 'unverified touch'
  assert.ok(tabErrors(step, row).length)
})

test('exact images cannot conceal a late or skipped animation, incorrect direction or missed interruption', () => {
  const step = switches[2]
  for (const mutate of [
    row => { row.native.capture = 520; row.native.offset = 300 },
    row => { row.native.up = [220] },
    row => { delete row.native.down },
    row => { row.h5.down = [42, 61] },
    row => { row.h5.up = [66, 380]; row.h5.capture = 498 },
    row => { row.h5.up = [38, 220] },
    row => { row.h5.capture += 18; row.h5.offset += 18 },
    row => { row.direction = 'previous' },
    row => { row.moving.repeat.native.body.changed = 0 },
    row => { row.settled.repeat.h5.body.changed = 0 },
    row => { row.before.stats.page.changed = 1 },
    row => { row.moving.scaled.stats.page.changed = 1 },
    row => { delete row.settled }
  ]) {
    const row = sample('android', step)
    mutate(row)
    assert.ok(tabErrors(step, row).length, mutate.toString())
  }
})

test('only one moving PNG is requested per switch and remote temporary files are cleared on failure', () => {
  for (const platform of ['android', 'harmony']) {
    const commands = []
    const target = {
      foreground() {}, columns: 1080, top: 105, end: 2300,
      shell(command) {
        commands.push(command)
        return 'tab-start 1798271607000000000\ntab-capture 1798271607185000000\ntab-end 1798271607426000000'
      },
      receive() { return Buffer.from('89504e470d0a1a0a', 'hex') }
    }
    const taps = [{ x: 388, y: 2100 }, { x: 866, y: 2100 }]
    const { times } = captureTab(target, platform, taps)
    assert.equal(times.capture - times.start, 185)
    assert.equal(commands[0].match(/input tap |uiInput click /g).length, 2)
    assert.equal(commands[0].match(/screencap|snapshot_display/g).length, 1)
    assert.equal(commands[0].includes('sleep 0.06'), platform === 'android')
    assert.equal(commands[0].match(/sleep 0.1 /g).length, 1)
    assert.match(commands[1], /^rm -f \/data\/local\/tmp\/switch-[a-f0-9-]+\.png$/)
    if (platform === 'harmony') {
      const injected = captureTab({ ...target, touchClick: true }, platform, taps)
      assert.equal(injected.input, 'uinput -T -c')
      assert.equal(commands.at(-2).match(/uinput -T -c /g).length, 2)
    }
    target.receive = () => { throw Error('missing frame') }
    assert.throws(() => captureTab(target, platform, taps), /missing frame/)
    assert.match(commands.at(-1), /^rm -f /)
    assert.throws(() => captureTab(target, platform, [{ x: 50, y: 12 }]))
  }
})

test('Harmony sends two timed taps in one touchscreen process only with down, up and interval support', () => {
  const options = '-d <dx1> <dy1> --down\n-u <dx1> <dy1> --up\n-i <time> --interval'
  const help = '-S --stylus\n' + options + '\n-T --touch\n-c <dx1> <dy1> [click interval]\n'
  assert.deepEqual(harmonyTouchOptions(help + '-K --keyboard\n' + options), { touchSequence: false, touchClick: true })
  assert.equal(harmonyTouchOptions('-M --mouse\n' + options).touchSequence, false)
  const commands = []
  const target = {
    ...harmonyTouchOptions(help + options),
    foreground() {}, columns: 1256, top: 136, end: 2662,
    shell(command) {
      commands.push(command)
      return 'tab-start 1798271607000000000\ntab-sequenceEnd 1798271607300000000'
    },
    receive: () => Buffer.from('89504e470d0a1a0a', 'hex')
  }
  const points = [{ x: 488, y: 2534 }, { x: 1044, y: 2534 }]
  const { input, times, requestedPairPause } = captureTab(target, 'harmony', points)
  assert.equal(requestedPairPause, 50)
  assert.equal(captureTab(target, 'harmony', points.slice(0, 1)).requestedPairPause, null)
  assert.equal(input, 'uinput -T')
  assert.equal(commands[0].match(/uinput/g).length, 1)
  assert.match(commands[0], /uinput -T -d 488 2534 -u 488 2534 -i 50 -d 1044 2534 -u 1044 2534 && echo tab-sequenceEnd/)
  assert.doesNotMatch(commands[0], /tab-up[01]/)
  assert.equal(times.sequenceEnd, 1798271607300)
  assert.equal(times.up, undefined)
  assert.equal(captureTab(target, 'harmony', points.slice(0, 1)).input, 'uitest uiInput click')
  assert.equal(captureTab(target, 'android', points).input, 'input tap')
  const before = commands.length
  assert.throws(() => captureTab(target, 'harmony', [points[0], { ...points[1], y: 2662 }]))
  assert.equal(commands.length, before)
})

test('rapid replay dispatches real contacts, records page timestamps and cancels an incomplete touch', async () => {
  const events = []
  const cdp = { async send(method, payload) {
    assert.equal(method, 'Input.dispatchTouchEvent')
    events.push(payload)
  } }
  const points = [{ x: 139, y: 685 }, { x: 298, y: 685 }]
  const native = { down: [100, 101], up: [100, 101] }
  const web = { requested: [], up: [] }
  const trace = { down: [151, 173], up: [158, 181] }
  await replayTabPair(cdp, points, native, web, async () => {
    const n = events.length / 2
    return { down: trace.down.slice(0, n), up: trace.up.slice(0, n) }
  })
  assert.deepEqual(events.map(e => e.type), ['touchStart', 'touchEnd', 'touchStart', 'touchEnd'])
  assert.deepEqual(events.map(e => e.touchPoints), [[points[0]], [], [points[1]], []])
  assert.deepEqual(web.up, trace.up)
  assert.deepEqual(web.down, trace.down)
  await assert.rejects(replayTabPair(cdp, points, native, { requested: [] }, async () => ({ down: [10, 20], up: [11] })),
    /Missing H5 tab touchend/)
  await assert.rejects(replayTabPair(cdp, points, native, { requested: [] }, async () => ({ down: [10], up: [11, 21] })),
    /Missing H5 tab touchstart/)
  await assert.rejects(replayTabPair(cdp, points, native, { requested: [] }, async () => ({ down: [10, 20], up: [23, 30] })),
    /Unordered H5 tab contacts/)
  cdp.send = async (_, { type }) => {
    events.push({ type })
    if (type === 'touchEnd') throw Error('contact interrupted')
  }
  await assert.rejects(replayTabPair(cdp, points, native, { requested: [] }), /contact interrupted/)
  assert.equal(events.at(-1).type, 'touchCancel')
})

test('rapid replay issues both releases before waiting for the first CDP response', async () => {
  const events = []
  let acknowledge
  const held = new Promise(resolve => { acknowledge = resolve })
  const cdp = { async send(method, { type }) {
    events.push(type)
    if (events.length === 1) await held
    if (events.length === 4) acknowledge()
  } }
  const points = [{ x: 139, y: 685 }, { x: 59, y: 685 }]
  const native = { down: [100, 107], up: [102, 111] }
  const web = { requested: [] }
  let reads = 0
  await replayTabPair(cdp, points, native, web, async () => {
    assert.equal(events.length, 4)
    reads++
    return { down: [401, 412], up: [409, 421] }
  })
  assert.equal(reads, 1)
  assert.deepEqual(events, ['touchStart', 'touchEnd', 'touchStart', 'touchEnd'])
  assert.equal(web.requested.length, 2)
  assert.equal(web.releaseRequested.length, 2)
  assert.deepEqual(web.up, [409, 421])
  assert.deepEqual(web.down, [401, 412])
})

test('a rejected DOWN is followed by its UP and cancellation before replay fails', async () => {
  const events = []
  const cdp = { async send(method, { type }) {
    events.push(type)
    if (type === 'touchStart') throw Error('rejected')
  } }
  await assert.rejects(replayTabPair(cdp, [{ x: 100, y: 50 }, { x: 60, y: 50 }],
    { down: [1, 24], up: [8, 30] }, { requested: [] }), /rejected/)
  assert.deepEqual(events, ['touchStart', 'touchEnd', 'touchCancel'])
})
