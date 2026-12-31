import '../fixtures/use-render-control.mjs'
import { review } from '../render-review.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareRegion, emulatorTarget, frameCoverage, renderEvidenceTable, renderPassed, renderVerdicts, samplingDiagnostics } from '../render-diff.mjs'
import { motionPhases } from '../render-motion.mjs'
import { harmonyStill } from '../render-still.mjs'

test('physical centres are a separate diagnostic and cannot cancel an interpolated difference', () => {
  const reference = new Uint8ClampedArray(16)
  const resized = reference.slice(), original = new Uint8ClampedArray(4 * 10 * 3)
  // Four logical pixels map to columns 1, 3, 6 and 8 of the middle row.
  resized[2] = 1
  resized[7] = 1
  original[(10 + 3) * 4 + 3] = 1
  original[(10 + 8) * 4] = 1
  const result = samplingDiagnostics(reference, resized, original, 4, 1, 10, 3)
  assert.deepEqual(result, { onlyResized: 1, onlyCentre: 1, both: 1, columns: 10, rows: 3 })
  assert.equal(compareRegion(reference, resized, 4, { x: 0, y: 0, w: 4, h: 1 }).changed, 2)
  assert.throws(() => samplingDiagnostics(reference, resized, original, 4, 1, 9, 3), /sampling frame/)
})

test('Harmony retries only a failed static write and removes every temporary snapshot', () => {
  const messages = ['error: snapshot display 0, write to file as jpeg failed!',
    'success: snapshot display 0, write to file as png, width: 1280']
  const paths = [], removed = [], retries = []
  let checks = 0
  const capture = {
    foreground: () => checks++,
    shell(command) {
      if (command.startsWith('snapshot_display')) {
        paths.push(command.split(' ').at(-1))
        return messages.shift()
      }
      if (command.startsWith('rm -f ')) removed.push(command.slice(6))
    },
    retries,
    receive(path) {
      assert.equal(path, paths[1])
      return Buffer.from('89504e470d0a1a0a', 'hex')
    }
  }
  harmonyStill(capture)
  assert.equal(retries.length, 1)
  assert.equal(checks, 2)
  assert.equal(new Set(paths).size, 2)
  assert.deepEqual(removed, paths)
  messages.push('success: snapshot display 0, write to file as png')
  assert.throws(() => harmonyStill({ ...capture, receive: () => Buffer.from('not a PNG') }), /Expected a PNG/)
  assert.equal(retries.length, 1)
  messages.push(...Array(3).fill('error: snapshot display 0, write to file as jpeg failed!'))
  assert.throws(() => harmonyStill(capture), /failed/)
  assert.equal(retries.length, 3)
  assert.deepEqual(removed, paths)
})

test('the report distinguishes same-renderer reset error from the cross-renderer comparison', () => {
  const name = 'android-motion-settle'
  const stats = { page: { changed: 600, pixels: 900 }, glass: { changed: 80, pixels: 100 } }
  const changes = { reference: { fromInitial: 1 }, frame: { fromInitial: 2, physicalFromInitial: 37 } }
  const timing = { reference: { offsetMs: 405 }, frame: { offsetMs: 682 } }
  const table = renderEvidenceTable({ results: [{ name, stats }], motion: [{ name, timing, changes }] })
  assert.match(table, /零差异 0 \/ 18/)
  assert.match(table, /未采集到[^<]*harmony-motion-drag/)
  assert.match(table, /安卓 · 复位/)
  for (const input of ['600 / 900', '80 / 100', '405 / 682', '1 / 2', '37'])
    assert.ok(table.includes('<td>' + input + '</td>'))
  assert.match(renderEvidenceTable({ results: [], motion: [] }), /零差异 0 \/ 18/)
})

test('missing and duplicate frames stay in the full denominator and cannot count as a match', () => {
  const frame = { name: 'android-0-' + review.routes[0].label, stats: { page: { changed: 0 } } }
  const one = frameCoverage([frame], motionPhases)
  assert.equal(one.exact, 1)
  assert.equal(one.missing.length, 17)
  const repeated = frameCoverage([frame, frame], motionPhases)
  assert.equal(repeated.expected, 18)
  assert.equal(repeated.exact, 0)
  assert.deepEqual(repeated.duplicates, [frame.name])
})

test('both full routes and gestures are mandatory, including each renderer returning to the same pixels', () => {
  const report = { results: [], motion: [], errors: [] }
  for (const platform of ['android', 'harmony']) {
    const visits = [...review.routes, review.routes[0]].map((route, index) => index + '-' + route.label)
    for (const v of [...visits, ...motionPhases.map(p => 'motion-' + p)]) {
      const name = platform + '-' + v
      const stats = { page: { changed: 0 } }
      report.results.push({ name, stats, repeat: { h5: structuredClone(stats), native: structuredClone(stats) } })
      if (v.startsWith('motion-')) report.motion.push({ name, passed: true })
    }
  }
  assert.equal(renderPassed(report, motionPhases), false)
  report.physical = { passed: true, errors: [], coverage: { expected: 18, exact: 17 } }
  assert.equal(renderPassed(report, motionPhases), false)
  report.physical.coverage.exact = 18
  assert.equal(renderPassed(report, motionPhases), true)
  report.physical.errors.push('missing native density')
  assert.equal(renderPassed(report, motionPhases), false)
  report.physical.errors.length = 0
  report.results[0].stats.page.changed = 1
  assert.equal(renderPassed(report, motionPhases), false)
  report.results[0].stats.page.changed = 0
  for (const key of ['h5', 'native']) {
    report.results[4].repeat[key].page.changed = 1
    assert.equal(renderPassed(report, motionPhases), false)
    report.results[4].repeat[key].page.changed = 0
  }
  report.motion[0] = report.motion[1]
  assert.equal(renderPassed(report, motionPhases), false)
})

test('a single channel change on the rim fails even with a matching centre', () => {
  const a = new Uint8Array(40 * 30 * 4), b = a.slice()
  const rail = { x: 2, y: 20, w: 36, h: 10 }
  assert.equal(compareRegion(a, b, 40, rail).bounds, null)
  assert.equal(compareRegion(a, b, 40, rail).changed, 0)
  b[4 * (40 * 29 + 37) + 2] = 1
  assert.equal(compareRegion(a, b, 40, rail).changed, 1)
  b[4 * (40 * 20 + 3) + 3] = 255
  const result = compareRegion(a, b, 40, rail)
  assert.deepEqual(result.histogram, { 1: 1, 255: 1 })
  assert.deepEqual(result.bounds, { x: 3, y: 20, w: 35, h: 10 })
  assert.equal(result.changed, 2)
  assert.throws(() => compareRegion(a, b, 40, { ...rail, w: 39 }))
  assert.throws(() => compareRegion(a, b.slice(1), 40, rail))
})

test('only the independent DPR 1 pixel comparison moves out of the same-source gate', () => {
  const phases = motionPhases
  const names = frameCoverage([], phases).missing
  const stats = { page: { changed: 0 } }
  const report = {
    errors: [], physical: { coverage: { expected: 18, exact: 18 }, errors: [], passed: true },
    motion: names.filter(name => name.includes('-motion-')).map(name => ({ name, passed: true, evidenceErrors: [] })),
    results: names.map(name => ({ name, stats: structuredClone(stats), repeat: { h5: structuredClone(stats), native: stats } }))
  }
  const physical = { results: names.map(name => ({ name, scaled: { stats: structuredClone(stats) } })) }
  const check = () => renderVerdicts(report, physical, phases)
  assert.ok(check().legacy.passed && check().scaled.passed)
  report.results[5].stats.page.changed = 1
  report.motion[0].passed = false
  assert.equal(check().legacy.coverage.exact, 17)
  assert.equal(check().legacy.passed, false)
  assert.equal(check().scaled.passed, true)
  physical.results[5].scaled.stats.page.changed = 1
  assert.equal(check().scaled.passed, false)
  physical.results[5].scaled.stats.page.changed = 0
  report.motion[0].evidenceErrors.push('stale trace')
  assert.equal(check().scaled.passed, false)
  report.motion[0].evidenceErrors.pop()
  report.physical.coverage.exact = 17
  assert.equal(check().scaled.passed, false)
  report.physical.coverage.exact = 18
  report.results[4].repeat.h5.page.changed = 1
  assert.equal(check().scaled.passed, false)
  report.results[4].repeat.h5.page.changed = 0
  assert.equal(check().scaled.passed, true)
  report.results.pop()
  assert.equal(check().scaled.passed, false)
})

test('never fall back to a phone or an arbitrary network target', () => {
  emulatorTarget('android', 'emulator-5580', '1\n')
  emulatorTarget('harmony', '127.0.0.1:5555', 'emulator ')
  assert.throws(() => emulatorTarget('android', 'emulator-5580', '0'))
  assert.throws(() => emulatorTarget('android', 'usb', '1'))
  assert.throws(() => emulatorTarget('harmony', '127.0.0.1:5555', 'phone'))
  assert.throws(() => emulatorTarget('harmony', '192.168.0.1:5555', 'emulator'))
})
