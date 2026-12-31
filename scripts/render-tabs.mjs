import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { readTabTaps } from './render-input-trace.mjs'
import { openPhysical, physicalGrid, readPair, tabs, waitForTab } from './render-reference.mjs'

// Only send rapid taps between in-place tabs. For the report route, check
// each arrival and foreground before injecting a separate return tap.
export const switches = [
  { key: 'forward', label: '正向', from: 0, taps: [1] },
  { key: 'back', label: '反向', from: 1, taps: [0] },
  { key: 'rapid', label: '连续快切', from: 0, taps: [1, 3] },
  { key: 'skip', label: '跨栏返回', from: 3, taps: [0] },
  { key: 'reverse', label: '快速原路返回', from: 0, taps: [1, 0], roundTrip: true },
  { key: 'report', label: '进入举报页', from: 0, taps: [2] },
  { key: 'leave', label: '从举报页返回', from: 2, taps: [0] }
]

function immediateCancellation(step, row) {
  return step.roundTrip && row.interrupted?.turn === 'next' && row.interrupted?.originActive === true &&
    !row.direction && row.originActive === true
}

function contactPair({ down, up }) {
  if (down?.length !== 2 || up?.length !== 2) return false
  const times = [down[0], up[0], down[1], up[1]]
  return times.every((time, i) => Number.isSafeInteger(time) && (!i || time >= times[i - 1])) && up[1] > up[0]
}

export function tabErrors(step, row) {
  const errors = row.traceError ? [row.traceError] : []
  const cancelled = immediateCancellation(step, row)
  for (const side of ['native', 'h5']) {
    const t = row[side]
    const valid = t?.up?.length === step.taps.length && [...t.up, t.capture, t.end].every(Number.isSafeInteger)
    if (!valid || t.end < t.capture || !(t.offset > 0 && t.offset < 300) ||
      t.offset !== t.capture - t.up.at(-1)) errors.push(side + ' missing or late slide')
    if (step.taps.length === 2 && (!valid || !contactPair(t) || t.up[1] - t.up[0] >= 300))
      errors.push(side + ' taps did not interrupt the slide')
    if (step.roundTrip && row.settled?.returned?.[side]?.page?.changed !== 0) errors.push(side + ' failed to return to A')
    for (const phase of ['moving', 'settled']) {
      const change = row[phase]?.repeat?.[side]?.body?.changed
      if (cancelled ? change !== 0 : !(change > 0)) errors.push(side + ' incorrect content motion at ' + phase)
    }
  }
  if (step.taps.length === 2 && row.native?.up?.length === 2 && row.h5?.up?.length === 2) {
    const interval = t => t.up[1] - t.up[0]
    if (Math.abs(interval(row.native) - interval(row.h5)) > 1000 / 60)
      errors.push('tap interval skew exceeds one 60 Hz frame')
  }
  if (!cancelled && row.direction !== (step.taps.at(-1) > step.from ? 'next' : 'previous')) errors.push('missing H5 slide direction')
  if (Math.abs(row.native?.offset - row.h5?.offset) > 1000 / 60) errors.push('capture skew exceeds one 60 Hz frame')
  for (const phase of ['before', 'moving', 'settled']) {
    const sample = row[phase]
    if (sample?.stats?.page?.changed !== 0 || sample?.scaled?.stats?.page?.changed !== 0)
      errors.push(phase + ' missing or mismatched pixels')
  }
  return errors
}

export function tabCoverage({ results, errors }) {
  const expected = switches.length * 2
  let passed = 0
  const missing = []
  for (const platform of ['android', 'harmony']) for (const step of switches) {
    const name = platform + '-tab-' + step.key
    const rows = results.filter(row => row.name === name)
    if (rows.length !== 1) missing.push(name)
    else if (rows[0].errors?.length === 0 && !tabErrors(step, rows[0]).length) passed++
  }
  return { expected, passed, missing, complete: !errors.length && passed === expected && results.length === expected }
}

// Keyboard, stylus and mouse have their own -d/-u/-i options. Accept only
// commands advertised in the simulator's touchscreen section.
export function harmonyTouchOptions(help) {
  const touch = help.split(/(?:^|\n)[ \t]*-T\b/)[1]?.split(/\n[ \t]*-[A-Zk?]\s/)[0] ?? ''
  return {
    touchSequence: /^\s*-d\s+.*--down\b/m.test(touch) && /^\s*-u\s+.*--up\b/m.test(touch) &&
      /^\s*-i\s+.*--interval\b/m.test(touch),
    touchClick: /^\s*-c\s+.*(?:click|<x>\s+<y>)/im.test(touch)
  }
}

// Run taps and one scheduled snapshot locally on the emulator. Never pick a
// frame from a burst. The real UP callbacks, not shell latency, drive replay.
export function captureTab(target, platform, points) {
  const android = platform === 'android'
  const sequence = platform === 'harmony' && points.length === 2 && target.touchSequence
  const requestedPairPause = sequence ? 50 : null
  const input = android ? 'input tap' : sequence ? 'uinput -T' :
    points.length > 1 && target.touchClick ? 'uinput -T -c' : 'uitest uiInput click'
  const path = '/data/local/tmp/switch-' + randomUUID() + '.png'
  const stamp = key => 'echo tab-' + key + ' $(date +%s%N)'
  const taps = points.map(({ x, y }) => {
    assert.ok(Number.isSafeInteger(x) && x > 0 && x < target.columns &&
      Number.isSafeInteger(y) && y > target.top && y < target.end)
    return x + ' ' + y
  })
  target.foreground('before tab taps')
  try {
    // Harmony's -c consumes the whole command. Run two down/up pairs
    // in one process so neither process startup nor a shell timestamp
    // separates the touches. -i pauses for 50 ms in addition to the
    // injector's own per-event delays. The dock measures the UP interval.
    const tapsInOrder = sequence
      ? input + ' ' + taps.map(xy => '-d ' + xy + ' -u ' + xy).join(' -i ' + requestedPairPause + ' ') + ' && ' + stamp('sequenceEnd')
      : taps.map((xy, i) => input + ' ' + xy + ' && ' + stamp('up' + i)).join(android ? ' && sleep 0.06 && ' : ' && ')
    const log = target.shell([stamp('start'), tapsInOrder,
      'sleep 0.1', stamp('capture'), (android ? 'screencap -p ' : 'snapshot_display -t png -f ') + path,
      stamp('end')].join(' && '))
    target.foreground('after tab taps')
    const times = {}
    for (const [, key, value] of log.matchAll(/tab-(\w+) (\d{13})(?:\d{6})?\b/g)) times[key] = Number(value)
    const frame = target.receive(path)
    assert.equal(frame.toString('hex', 0, 8), '89504e470d0a1a0a', 'Expected tab PNG')
    return { frame, times, input, requestedPairPause }
  } finally { target.shell('rm -f ' + path) }
}

// A compositor acknowledgement can arrive after the next DOWN is due.
// Schedule all four requests from the same monotonic origin, in order on
// one CDP session. Only measured page callbacks count towards acceptance.
export async function replayTabPair(cdp, points, native, web, readContacts) {
  assert.ok(points.length === 2 && contactPair(native), 'Missing or unordered native tab contacts')
  const pending = []
  web.releaseRequested = []
  const origin = performance.now()
  const remaining = timestamp => timestamp - native.down[0] - (performance.now() - origin)
  let error
  function dispatch(type, touchPoints) {
    // Handle rejection immediately but finish the contact, including its
    // corresponding UP, before reporting the failure.
    pending.push(cdp.send('Input.dispatchTouchEvent', { type, touchPoints }).catch(reason => {
      error ??= reason || new Error('Touch dispatch rejected')
    }))
  }
  try {
    for (let i = 0; i < 2; i++) {
      const waitForDown = remaining(native.down[i])
      if (waitForDown > 0) await pause(waitForDown)
      if (error) break
      web.requested.push(Date.now())
      dispatch('touchStart', [points[i]])
      const waitForUp = remaining(native.up[i])
      if (waitForUp > 0) await pause(waitForUp)
      web.releaseRequested.push(Date.now())
      dispatch('touchEnd', [])
      // Observe synchronous failures even when the next deadline has
      // already elapsed. A pending browser response never blocks a tap.
      await Promise.resolve()
    }
    await Promise.all(pending)
    if (error) throw error
  } catch (reason) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }).catch(() => {})
    throw reason
  }
  const { down, up } = await readContacts()
  web.down = down
  web.up = up
  assert.equal(down?.length, 2, 'Missing H5 tab touchstart')
  assert.equal(up?.length, 2, 'Missing H5 tab touchend')
  assert.ok(contactPair(web), 'Unordered H5 tab contacts')
}

export async function auditTabs({ browser, target, platform, size, root, output, report }) {
  const { columns, top, end, scale } = target
  if (platform === 'harmony') {
    const help = target.shell('uinput -h 2>&1 || true')
    target = { ...target, ...harmonyTouchOptions(help) }
  }
  const grid = physicalGrid(columns, end - top, scale)
  const { page, cdp, items, snap } = await openPhysical(browser, grid, root, platform, report.errors)
  try {
    await waitForTab(page, 0)
    const bar = await page.locator('.bottom-nav__bar:visible').last().boundingBox()
    const regions = { page: { x: 0, y: 0, w: columns, h: end - top },
      body: { x: 0, y: 0, w: columns, h: Math.floor(bar.y * scale) } }
    for (const step of switches) {
      const name = platform + '-tab-' + step.key
      const row = { name, errors: ['incomplete transition'] }
      report.results.push(row)
      const pair = async (phase, web, app) => {
        writeFileSync(join(output, name + '-' + phase + '-h5.png'), web)
        writeFileSync(join(output, name + '-' + phase + '-native.png'), app)
        assert.equal(app.readUInt32BE(20), target.rows, 'Native viewport changed during tab animation')
        row[phase] = await page.evaluate(readPair, { reference: web.toString('base64'), frame: app.toString('base64'),
          top, regions, size, remember: phase !== 'settled', repeat: phase !== 'before',
          roundTrip: step.roundTrip ? phase : undefined })
      }
      const points = []
      for (const index of step.taps) {
        const r = await items.filter({ hasText: tabs[index] }).last().boundingBox()
        assert.ok(r?.width >= 44 && r.height >= 44)
        points.push({ x: Math.round((r.x + r.width / 2) * scale), y: top + Math.round((r.y + r.height / 2) * scale) })
      }
      await pair('before', await snap(), target.capture())
      const { frame, times, input } = captureTab(target, platform, points)
      row.input = input
      row.native = times
      writeFileSync(join(output, name + '-moving-native.png'), frame)
      await pause(700)
      try {
        const taps = readTabTaps({ shell: target.shell, platform, build: basename(dirname(root)) },
          times.start, times.end, points.length)
        times.down = taps.map(t => t.down)
        times.up = taps.map(t => t.up)
      } catch (error) {
        // Record the remaining images for diagnosis without treating command
        // completion as evidence of a touch in the app.
        row.traceError = 'Unverified tab callbacks: ' + error.message
        // A single command has no per-touch shell times. Never substitute
        // the nominal pause or fabricate a missing tap for the browser.
        if (input === 'uinput -T') throw new Error(row.traceError)
        times.up = points.map((_, i) => times['up' + i])
      }
      times.offset = times.capture - times.up.at(-1)
      const web = row.h5 = { up: [], requested: [] }
      // Timestamp the actual touchend rather than Playwright's reply. Read
      // interrupted state on the second DOWN, without a host query in front of it.
      await page.evaluate(({ label, roundTrip, count }) => {
        const state = () => ({
          turn: document.documentElement.dataset.mobileTabTurn,
          originActive: [...document.querySelectorAll('.bottom-nav__item--active')].some(el =>
            el.getBoundingClientRect().width > 0 && el.textContent.includes(label))
        })
        const trace = window.__tabReplay = { down: [], up: [], state }
        const start = () => {
          trace.down.push(Date.now())
          if (roundTrip && trace.up.length === 1) trace.interrupted = state()
        }
        const end = () => {
          trace.up.push(Date.now())
          if (trace.up.length === count) {
            window.removeEventListener('touchstart', start, true)
            window.removeEventListener('touchend', end, true)
          }
        }
        window.addEventListener('touchstart', start, { capture: true, passive: true })
        window.addEventListener('touchend', end, { capture: true, passive: true })
      }, { label: tabs[step.from], roundTrip: step.roundTrip, count: points.length })
      const contacts = () => page.evaluate(() => {
        const { down, up } = window.__tabReplay
        return { down, up }
      })
      if (points.length === 2 && times.down) {
        await replayTabPair(cdp, points.map(({ x, y }) => ({ x: x / scale, y: (y - top) / scale })), times, web, contacts)
      } else {
        for (const [i, point] of points.entries()) {
          if (i) await pause(Math.max(0, web.up[0] + times.up[i] - times.up[0] - Date.now()))
          web.requested.push(Date.now())
          await page.touchscreen.tap(point.x / scale, (point.y - top) / scale)
          Object.assign(web, await contacts())
          assert.equal(web.up.length, i + 1, 'Missing H5 tab touchend')
        }
      }
      await pause(Math.max(0, web.up.at(-1) + times.offset - Date.now()))
      web.capture = Date.now()
      web.offset = web.capture - web.up.at(-1)
      const [image, state] = await Promise.all([snap(), page.evaluate(() => {
        const trace = window.__tabReplay
        delete window.__tabReplay
        return { ...trace.state(), interrupted: trace.interrupted }
      })])
      web.end = Date.now()
      if (step.roundTrip) row.interrupted = state.interrupted
      row.direction = state.turn
      row.originActive = state.originActive
      if (step.roundTrip) row.returnMode = immediateCancellation(step, row) ? 'cancelled-before-arrival' : 'reverse-slide'
      await pair('moving', image, frame)
      await waitForTab(page, step.taps.at(-1))
      await pair('settled', await snap(), target.capture())
      row.errors = tabErrors(step, row)
    }
  } finally { await page.close() }
}

export function tabTable({ results, coverage, errors }) {
  const rows = results.map(row => {
    const [platform, , key] = row.name.split('-')
    const cells = ['before', 'moving', 'settled'].map(phase => {
      if (!row[phase]) return '<td>未完成</td>'
      const path = row.name + '-' + phase
      return '<td>' + row[phase].stats.page.changed + ' / ' + row[phase].scaled.stats.page.changed +
        ' <a href="' + path + '-h5.png">H5</a> <a href="' + path + '-native.png">原生</a></td>'
    })
    return '<tr><th>' + (platform === 'android' ? '安卓' : '鸿蒙') + ' · ' + switches.find(s => s.key === key).label +
      '</th><td>' + (row.h5?.offset ?? '—') + ' / ' + (row.native?.offset ?? '—') + '</td>' + cells.join('') +
      '<td>' + (row.errors.length ? '未通过' : '通过') + (row.returnMode === 'cancelled-before-arrival' ? ' · 入场前取消' : '') + '</td></tr>'
  })
  return '<h2>横向切页 · 通过 ' + coverage.passed + ' / ' + coverage.expected + '</h2>' +
    '<p>各阶段为原图 / 同源缩放差异像素。动态点取最后一次抬手后的单张图。异常 ' + errors.length +
    ' 项。详见 report.json 中的 tabTransitions。</p><table><tr><th>场景</th><th>采样偏移 H5 / 原生（毫秒）</th>' +
    '<th>切换前</th><th>切换中</th><th>稳定后</th><th>判定</th></tr>' + rows.join('') + '</table>'
}
