import { review } from './render-review.mjs'
import assert from 'node:assert/strict'

const marker = 'PRO_DOCK_QA_V2'
const buildName = /^build-[a-zA-Z0-9_-]{6}$/

function processId(shell, pkg) {
  // Some HVD images only offer ps. Match the full process name, never
  // the shell running grep, another app or a subprocess of the QA host.
  const output = shell('pidof ' + pkg + ' 2>/dev/null || ps -w -o PID,ARGS | grep -F ' + pkg).trim()
  const ids = /^\d+$/.test(output) ? [output] : output.split(/\r?\n/)
    .map(line => line.trim().split(/\s+/)).filter(([, name]) => name === pkg).map(([id]) => id)
  assert.ok(ids.length === 1 && /^[1-9]\d{0,8}$/.test(ids[0]), 'Missing or ambiguous QA process')
  return Number(ids[0])
}

function ordered(values) {
  return values.every((v, i) => Number.isSafeInteger(v) && v >= 1e12 && v < 1e13 &&
    (i === 0 || v >= values[i - 1]))
}

// Both hosts print a PID/TID before the message. The compiler appends
// source locations, and log delivery can be much later than consumption.
// Keep only the numeric, versioned payload in the measured command window.
function records(log, pid, build, start, end) {
  const rows = []
  for (const line of log.split(/\r?\n/)) {
    const pos = line.indexOf(marker + ' ')
    if (pos < 0) continue
    const owner = line.slice(0, pos).match(/\b(\d+)\s+\d+\s+[VDIWEFA]\s+/)
    if (Number(owner?.[1]) !== pid) continue
    const [id, ...fields] = line.slice(pos + marker.length + 1).trim().split(/\s+/, 13)
    const downAt = Number(fields[1])
    if (!Number.isSafeInteger(downAt) || downAt < start || downAt > end) continue
    assert.ok(id === build, 'QA input build does not match the reference')
    assert.ok(fields.length === 12 && fields.every(v => /^\d+$/.test(v) && Number.isSafeInteger(Number(v))),
      'Malformed QA input record')
    const [sequence, down, firstRaw, lastRaw, firstApplied, lastApplied, up, count, cancelled,
      press, drag, release] = fields.map(Number)
    assert.ok(cancelled === 0, 'QA dock gesture cancelled')
    assert.ok(sequence > 0, 'Incomplete QA dock gesture')
    rows.push({ build, pid, sequence, down, firstRaw, lastRaw, firstApplied, lastApplied, up, count, cancelled: false,
      submitted: { press, drag, release } })
  }
  return rows
}

// Read only the current QA process. Never clear system logs or use the
// header timestamp in place of the dock's own input callbacks.
function readRecords({ shell, platform, build }, start, end, count) {
  assert.ok(platform === 'android' || platform === 'harmony', 'Unsupported QA input platform')
  assert.ok(typeof build === 'string' && buildName.test(build), 'Invalid QA build identifier')
  assert.ok(ordered([start, end]) && end - start <= 45000, 'Invalid QA trace window')
  const pid = processId(shell, review.packages[platform])
  const command = platform === 'android'
    ? 'logcat -d --pid=' + pid + ' -v threadtime -e ' + marker
    : 'hilog -x -P ' + pid + ' -e ' + marker
  let matches = records(shell(command), pid, build, start, end)
  if (matches.length < count) matches = records(shell('sleep 0.6 && ' + command), pid, build, start, end)
  assert.ok(matches.length === count, 'Missing or ambiguous QA input trace')
  return matches
}

export function readTabTaps(options, start, end, count) {
  assert.ok(count === 1 || count === 2, 'Unexpected tab tap count')
  const taps = readRecords(options, start, end, count)
  assert.ok(ordered([start, ...taps.flatMap(tap => [tap.down, tap.up]), end]) &&
    taps.every((tap, i) => !tap.firstApplied && !tap.lastApplied && tap.sequence === taps[0].sequence + i),
  'Invalid tab tap sequence')
  return taps
}

export function readInputTrace({ shell, platform, times, build }) {
  // Android stamps down *after* input returns. The earlier inputStart
  // bounds the actual DOWN even if the app consumed it before that stamp.
  const start = platform === 'android' ? times.inputStart : times.down
  const { press, pressEnd, drag, dragEnd, release, releaseEnd } = times
  assert.ok(ordered([start, times.down, press, pressEnd, drag, dragEnd, times.up, release, releaseEnd]) &&
    releaseEnd - start <= 45000, 'Invalid native QA input window')
  const [trace] = readRecords({ shell, platform, build }, start, releaseEnd, 1)
  assert.ok(trace.count >= 2, 'Incomplete QA dock gesture')
  const { down, firstRaw, firstApplied, lastRaw, lastApplied, up } = trace
  assert.ok(ordered([start, down, press, pressEnd, firstRaw, firstApplied, drag,
    dragEnd, lastRaw, lastApplied, up, release, releaseEnd]), 'QA input outside the captured gesture phases')
  return trace
}

// Submission precedes composition. This is independent of the full image
// checks and cannot count the first picture after a late request as a pass.
export function refractionSubmitted(phase, input, times) {
  if (phase === 'settle') return true
  const start = { press: input?.down, drag: input?.firstApplied, release: input?.up }[phase]
  return ordered([start, input?.submitted?.[phase], times[phase]])
}
