import '../fixtures/use-render-control.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { auditMotion, motionErrors, motionPath, motionPhases, motionReplay, motionTiming, observedInputTimes,
  sendWebRelease, verifyWebGesture } from '../render-motion.mjs'

const times = { down: 0, press: 980, pressEnd: 1280, move: 3000, drag: 4950, dragEnd: 5370,
  up: 6000, release: 6050, releaseEnd: 6800, settle: 9000, settleEnd: 11000 }
const stats = { page: { changed: 0 }, glass: { changed: 0 } }
const timing = { frame: { valid: true }, reference: { valid: true } }
const delta = { fromPrevious: 200, fromInitial: 150 }
const changes = { frame: delta, reference: delta }
const optics = { lifted: true, painted: true }

test('a fast release sends UP once on its original deadline before the last MOVE acknowledges', async () => {
  const log = []
  let acknowledge
  await sendWebRelease(1683, { endMove: 377, up: 396 }, async deadline => log.push(deadline),
    () => new Promise(resolve => { log.push('move'); acknowledge = resolve }),
    async () => { log.push('up'); acknowledge() }, () => 2060)
  assert.deepEqual(log, [2060, 'move', 2079, 'up'])
  const failed = []
  await assert.rejects(sendWebRelease(200, { endMove: 18, up: 18 }, async () => {},
    async () => { failed.push('move'); throw Error('lost MOVE') },
    async () => { failed.push('up') }), /lost MOVE/)
  assert.deepEqual(failed, ['move', 'up'])
})

test('a late drag screenshot cannot collapse the last MOVE and UP onto the same tick', async () => {
  const deadlines = []
  await sendWebRelease(1000, { endMove: 688, up: 741 }, async t => deadlines.push(t),
    async () => {}, async () => {}, () => 1881)
  assert.deepEqual(deadlines, [1688, 1934])
})

test('browser callbacks are mandatory even when all four CDP commands succeeded', () => {
  const trace = { starts: 1, ends: 1, count: 2, down: 259, move: 1683, endMove: 2060, up: 2079,
    cancelled: false, requested: { down: 245, move: 1650, endMove: 2055, up: 2070 } }
  verifyWebGesture('android', trace)
  verifyWebGesture('harmony', { ...trace, count: 47 })
  for (const invalid of [{ starts: 2 }, { ends: 0 }, { ends: 2 }, { count: 1 }, { count: 3 },
    { up: undefined }, { move: 2060 }, { endMove: 2100 }, { cancelled: true }])
    assert.throws(() => verifyWebGesture('android', { ...trace, ...invalid }), /H5 touch/)
})

test('replay uses callback clocks and preserves the shell evidence independently', () => {
  const commands = { ...times, down: 143, up: 6030 }
  const input = { down: 98, firstRaw: 2890, lastRaw: 5830, up: 5925, count: 12, cancelled: false }
  for (const platform of ['android', 'harmony']) {
    const recorded = observedInputTimes(platform, platform === 'android' ?
      { ...commands, moveStart: 2710, endMove: 5890 } : commands, input)
    assert.deepEqual(motionReplay(platform, recorded),
      { press: 882, move: 2792, drag: 2060, endMove: 2940, up: 3035, release: 125 })
    assert.equal(motionTiming('release', recorded).offsetMs, 125)
    assert.equal(commands.down, 143)
    assert.equal(commands.up, 6030)
    for (const invalid of [{ up: 6140 }, { lastRaw: 6200 }, { cancelled: true }, { count: 1 }])
      assert.throws(() => observedInputTimes(platform, commands, { ...input, ...invalid }))
  }
})

test('touch path passes the drag threshold but releases within the active tab', () => {
  for (const width of [44, 81.5, 105]) {
    const { start, middle, end } = motionPath({ x: 17, y: 544, width, height: 48 })
    assert.deepEqual(start, { x: 17 + width / 2, y: 568 })
    assert.ok(middle.x > start.x + 8 && middle.x < end.x && end.x < 17 + width)
    assert.equal(middle.y, end.y)
  }
  assert.throws(() => motionPath({ width: 43, height: 52 }))
})

test('gesture replay preserves measured input and capture intervals, including separate Android MOVE calls', () => {
  const android = { ...times, moveStart: 2610, endMove: 5660 }
  assert.deepEqual(motionReplay('android', android),
    { press: 980, move: 3000, drag: 1950, endMove: 2660, up: 3000, release: 50 })
  assert.deepEqual(motionReplay('harmony', { ...times, move: 4000, drag: 7311, dragEnd: 7600,
    up: 10021, release: 10208, releaseEnd: 10440 }),
  { press: 980, move: 4000, drag: 3311, endMove: 6000, up: 6021, release: 187 })
  assert.equal(motionTiming('press', { ...android, pressEnd: 2700 }).valid, false)
  assert.equal(motionTiming('drag', { ...android, dragEnd: 5700 }).valid, false)
  for (const bad of [{ move: undefined }, { endMove: NaN }, { moveStart: 3100 },
    { release: 5900 }, { releaseEnd: 50000 }]) {
    assert.throws(() => motionReplay('android', { ...android, ...bad }), /timestamps/)
  }
})

test('motion proof needs all four phase windows in order', () => {
  assert.deepEqual(motionPhases, ['press', 'drag', 'release', 'settle'])
  for (const phase of motionPhases) {
    assert.ok(motionTiming(phase, times).valid)
    assert.ok(!motionTiming(phase, { ...times, [phase + 'End']: undefined }).valid)
    assert.ok(!motionTiming(phase, { ...times, [phase + 'End']: times[phase] - 1 }).valid)
  }
  assert.equal(motionTiming('release', times).offsetMs, 50)
  assert.ok(!motionTiming('press', { ...times, pressEnd: times.move }).valid)
  assert.ok(!motionTiming('drag', { ...times, dragEnd: times.up }).valid)
  assert.ok(!motionTiming('release', { ...times, release: times.up - 1 }).valid)
  assert.ok(!motionTiming('release', { ...times, release: times.up + 400 }).valid)
})

test('matching UP capture offsets cannot conceal late browser MOVE delivery', () => {
  const frame = { valid: true, offsetMs: 82, tailMs: 37 }
  const reference = { valid: true, offsetMs: 83, tailMs: 20 }
  assert.deepEqual(motionErrors('release', { frame, reference }, changes, stats, optics),
    ['last MOVE to UP skew exceeds one 60 Hz frame'])
})

test('zero pixel differences cannot certify missed, repeated or permanently lifted lenses', () => {
  assert.deepEqual(motionErrors('press', timing, changes, stats, optics), [])
  assert.ok(motionErrors('press', timing, changes, stats, { lifted: true, painted: false }).length)
  assert.ok(motionErrors('drag', timing, { ...changes, frame: { ...delta, fromPrevious: 0 } }, stats, optics).length)
  assert.ok(motionErrors('release', timing, { ...changes, reference: { ...delta, fromInitial: 0 } }, stats, optics).length)
  assert.ok(motionErrors('drag', { ...timing, frame: { valid: false } }, changes, stats, optics).length)
  assert.ok(motionErrors('settle', timing, changes, stats).length)
  const returned = { ...delta, fromInitial: 0, physicalFromInitial: 0 }
  assert.deepEqual(motionErrors('settle', timing, { frame: returned, reference: returned }, stats), [])
  for (const physicalFromInitial of [1, undefined]) {
    assert.ok(motionErrors('settle', timing, {
      frame: { ...returned, physicalFromInitial }, reference: returned
    }, stats).some(error => error.includes('device resolution')))
  }
  for (const key of ['page', 'glass']) {
    const difference = { ...stats, [key]: { changed: 1 } }
    assert.ok(motionErrors('press', timing, changes, difference, optics).length)
  }
})

test('an interrupted run leaves four explicit missing results and cannot pass', async () => {
  const report = {}
  const page = { locator() { throw Error('fixture unavailable') } }
  await assert.rejects(auditMotion({ page, platform: 'android', report }), /fixture unavailable/)
  assert.equal(report.motion.length, 4)
  for (const row of report.motion) {
    assert.equal(row.passed, false)
    assert.equal(row.name, 'android-motion-' + row.phase)
    assert.deepEqual(row.errors, ['missing frame'])
  }
})
