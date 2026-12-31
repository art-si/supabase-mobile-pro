import { review } from './render-review.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { emulatorTarget } from './render-diff.mjs'
import { readInputTrace, refractionSubmitted } from './render-input-trace.mjs'

export const motionPhases = ['press', 'drag', 'release', 'settle']
// The simulator can spend > 1s encoding a PNG. Leave 3s after the
// press sample and 2.7s after the drag sample (uinput caps total at 15s).
const hold = 4000, travel = 6000, fraction = .55
const live = motionPhases.slice(0, 3)

function epoch(value) {
  return /^\d{13}(?:\d{6})?$/.test(value) ? Number(value.slice(0, 13)) : NaN
}

// Stay in the active tab so release springs back to the original target.
// A route transition or a second tap would obscure the spring's return.
export function motionPath(box) {
  assert.ok(box && box.width >= 44 && box.height >= 44, 'Missing first tab touch area')
  const y = box.y + box.height / 2
  const point = t => ({ x: box.x + box.width * (.5 + .4 * t), y })
  return { start: point(0), middle: point(fraction), end: point(1) }
}

// Take the screenshots inside the emulator. A round trip through the host
// between UP and screencap can easily miss the entire release animation.
export function injectedPoints(path, target) {
  return Object.fromEntries(Object.entries(path).map(([key, { x, y }]) => {
    const px = Math.round(x * target.scale), py = Math.round(target.top + y * target.scale)
    assert.ok(Number.isSafeInteger(px) && px > 0 && Number.isSafeInteger(py) && py > target.top && py < target.end)
    return [key, { x: px, y: py }]
  }))
}

// Both H5 runs must receive the exact coordinates that the simulator took,
// including the rounding performed by its integer touch injector.
export function replayPath(points, scale, top) {
  assert.ok(Number.isFinite(scale) && scale > 0 && Number.isFinite(top))
  return Object.fromEntries(Object.entries(points).map(([key, point]) =>
    [key, { x: point.x / scale, y: (point.y - top) / scale }]))
}

function captureNative(platform, serial, target, path, output, times) {
  const android = platform === 'android'
  assert.match(serial || '', android ? /^emulator-\d+$/ : /^127\.0\.0\.1:\d+$/)
  const run = (...args) => execFileSync(android ? 'adb' : 'hdc',
    [android ? '-s' : '-t', serial, ...args], { windowsHide: true, timeout: 45000 }).toString()
  const shell = command => run('shell', command)
  emulatorTarget(platform, serial, shell(android ? 'getprop ro.kernel.qemu' : 'param get const.product.model'))
  const coord = ({ x, y }) => x + ' ' + y
  const [a, b, c] = [path.start, path.middle, path.end].map(coord)
  const base = '/data/local/tmp/dock-' + randomUUID()
  const file = phase => base + '-' + phase + '.png'
  const stamp = key => 'echo dock-' + key + ' $(date +%s%N)'
  const snap = phase => [stamp(phase),
    (android ? 'screencap -p ' : 'snapshot_display -t png -f ') + file(phase),
    stamp(phase + 'End')].join(' && ')
  const motion = (type, point) => 'input touchscreen motionevent ' + type + ' ' + point
  // Harmony's -g generates DOWN, a hold, continuous MOVE and UP. Each
  // background snapshot must finish before the next phase can be certified.
  const gesture = android ? [
    stamp('inputStart'), motion('DOWN', a), stamp('down'), 'sleep 1', snap('press'), 'sleep 0.1',
    stamp('moveStart'), motion('MOVE', b), stamp('move'), 'sleep 0.08', snap('drag'),
    motion('MOVE', c), stamp('endMove'), motion('UP', c), stamp('up'), 'sleep 0.05', snap('release')
  ].join(' && ') : [
    stamp('down'),
    '(sleep 1 && ' + snap('press') + ') & p=$!',
    '(sleep ' + (hold + fraction * travel) / 1000 + ' && ' + snap('drag') + ') & d=$!',
    // uinput already waits after injecting UP. Start the screenshot as
    // soon as it returns, before more of the release spring has elapsed.
    'uinput -T -g ' + a + ' ' + c + ' ' + hold + ' ' + (hold + travel) +
      ' && ' + stamp('up') + ' && ' + snap('release'),
    'wait $p', 'wait $d'
  ].join('; ')
  const frames = {}, errors = {}
  target.foreground('gesture start')
  try {
    const log = shell(gesture)
    for (const [, key, value] of log.matchAll(/dock-(\w+) (\d+)\b/g)) times[key] = epoch(value)
    if (!android) times.move = times.down + hold
    assert.ok(times.up, 'No confirmed native release: ' + log.slice(-300))
    target.foreground('gesture end')
    for (const phase of live) {
      const dest = join(output, file(phase).split('/').at(-1))
      try {
        if (android) run('pull', file(phase), dest)
        else run('file', 'recv', file(phase), dest)
        frames[phase] = readFileSync(dest)
        unlinkSync(dest)
        assert.equal(frames[phase].toString('ascii', 1, 4), 'PNG')
      } catch (error) {
        errors[phase] = error.message
      }
    }
    return { frames, times, errors, shell, now: () => epoch(shell('date +%s%N').trim()) }
  } finally {
    if (android && !times.up) shell(motion('CANCEL', a))
    shell('rm -f ' + live.map(file).join(' '))
  }
}

// Replay measured input/snapshot intervals. Android starts a separate process
// for each event, and PNG encoding can hold a touch for several extra frames.
// Use only event timestamps, before inspecting any pixels from either renderer.
export function motionReplay(platform, t) {
  const android = platform === 'android'
  assert.ok(android || platform === 'harmony')
  const ordered = [t.down, t.press, t.pressEnd, ...(android ? [t.moveStart] : []),
    t.move, t.drag, t.dragEnd, ...(android ? [t.endMove] : []), t.up, t.release, t.releaseEnd]
  assert.ok(ordered.every((v, i) => Number.isSafeInteger(v) && (!i || v >= ordered[i - 1])) &&
    t.releaseEnd - t.down <= 45000, 'Missing, out-of-order or implausible motion timestamps')
  return {
    press: t.press - t.down, move: t.move - t.down, drag: t.drag - t.move,
    endMove: t.endMove == null ? travel : t.endMove - t.move,
    up: t.up - t.move, release: t.release - t.up
  }
}

// The shell only knows when an injector starts and returns. The native
// callbacks and the snapshot utility both use the emulator's epoch clock.
// Preserve the shell window separately so a late callback stays visible.
export function observedInputTimes(platform, commands, input) {
  const times = { ...commands, down: input.down, move: input.firstRaw, endMove: input.lastRaw, up: input.up }
  assert.ok(!input.cancelled && input.count >= 2 && input.firstRaw < input.lastRaw &&
    times.dragEnd < times.endMove && times.endMove <= times.up, 'Missing or out-of-order MOVE callbacks')
  motionReplay(platform, times)
  return times
}

// Runs in the offline reference page. Browser delivery can be several frames
// away from both the host's dispatch and the CDP acknowledgement.
function observeWebGesture() {
  const controller = new AbortController()
  const trace = { count: 0, starts: 0, ends: 0, cancelled: false }
  let finger, pending
  // A passive listener may run after CDP resolves. Only wait for a missing
  // callback, and never retry an input command to obtain one.
  function read(key) {
    if (trace[key] != null || trace.cancelled) return trace
    return new Promise(resolve => {
      const timeout = setTimeout(finish, 1000)
      function finish() {
        clearTimeout(timeout)
        pending = undefined
        resolve(trace)
      }
      pending = () => {
        if (trace[key] != null || trace.cancelled) finish()
      }
    })
  }
  function record(event) {
    const now = Date.now()
    if (event.type === 'touchstart') {
      trace.starts++
      trace.down = now
      finger = event.changedTouches[0]?.identifier
    } else if (event.type === 'touchmove') {
      if (!trace.count++) trace.move = now
      trace.endMove = now
    } else if (event.type === 'touchend') {
      trace.ends++
      trace.up = now
    } else trace.cancelled = true
    if (!event.isTrusted || event.changedTouches.length !== 1 ||
        event.changedTouches[0].identifier !== finger || event.touches.length > 1)
      trace.cancelled = true
    pending?.()
  }
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'])
    window.addEventListener(type, record, { passive: true, capture: true, signal: controller.signal })
  return { read, controller }
}

export function verifyWebGesture(platform, trace) {
  const { starts, ends, count, cancelled, down, move, endMove, up } = trace
  assert.ok(!cancelled && starts === 1 && ends === 1 &&
    (platform === 'android' ? count === 2 : count >= 2 && count <= 60) &&
    [down, move, endMove, up].every(Number.isSafeInteger) &&
    down < move && move < endMove && endMove <= up, 'Missing, repeated or invalid H5 touch callbacks')
}

// Issue the final pair in order on one absolute timeline. Waiting for the
// last MOVE's acknowledgement here can turn a 19 ms flick into a held drag.
export async function sendWebRelease(origin, replay, until, move, up, now = Date.now) {
  const deadline = origin + replay.endMove
  await until(deadline)
  // When encoding the drag frame outlasts the deadline, preserve the
  // measured MOVE → UP interval. Never compress both inputs into one tick.
  // The trace still reports the actual lateness of both browser events.
  const late = Math.max(0, now() - deadline)
  const moved = move().then(() => null, error => error)
  await until(origin + replay.up + late)
  await up()
  const error = await moved
  if (error) throw error
}

export async function captureWeb(page, path, platform, replay, physical) {
  // Resolve once before DOWN. Locator retries and the font readiness wait
  // in page.screenshot() can otherwise outlast a short release animation.
  const lens = await page.locator('.bottom-nav__bar--tab-travel:visible .bottom-nav__indicator').last().elementHandle()
  assert.equal(await page.evaluate(() => devicePixelRatio), physical?.density ?? 1, 'Unexpected H5 density')
  const cdp = physical?.cdp ?? await page.context().newCDPSession(page)
  const frames = {}, requested = {}, times = { requested }, lenses = {}
  const until = async deadline => {
    const delay = deadline - Date.now()
    if (delay > 0) await pause(delay)
  }
  const dispatch = async (type, point) => {
    const now = Date.now()
    if (type === 'touchStart') requested.down = now
    if (type === 'touchMove') {
      requested.move ??= now
      requested.endMove = now
    }
    if (type === 'touchEnd') requested.up = now
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
  }
  let observer
  const snap = async phase => {
    times[phase] = Date.now()
    const [image, region] = await Promise.all([
      cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip: physical?.clip }),
      lens.evaluate(element => {
        const rect = element.getBoundingClientRect()
        const rail = element.closest('.bottom-nav__bar')
        const x = Math.max(0, Math.floor(rect.left)), y = Math.max(0, Math.floor(rect.top))
        return {
          x, y, w: Math.min(innerWidth, Math.ceil(rect.right)) - x,
          h: Math.min(innerHeight, Math.ceil(rect.bottom)) - y,
          // web-glass.ts sets data-glass-moving only after a shader draw.
          optics: {
            lifted: element.classList.contains('bottom-nav__indicator--travel'),
            painted: rail.matches('[data-glass-host="dock"][data-glass-moving]')
          }
        }
      })
    ])
    frames[phase] = Buffer.from(image.data, 'base64')
    lenses[phase] = region
    times[phase + 'End'] = Date.now()
  }
  try {
    observer = await page.evaluateHandle(observeWebGesture)
    const read = key => observer.evaluate((gesture, key) => gesture.read(key), key)
    await dispatch('touchStart', path.start)
    const { down } = await read('down')
    assert.ok(Number.isSafeInteger(down), 'Missing H5 touchstart')
    await until(down + replay.press)
    await snap('press')
    await until(down + replay.move)
    times.moveStart = Date.now()
    let origin = times.moveStart
    const drag = point => dispatch('touchMove', point)
    if (platform === 'harmony') {
      const mid = until(origin + replay.drag).then(() => snap('drag')).catch(error => error)
      for (let i = 1; i < 60; i++) {
        await until(origin + (i - 1) * replay.endMove / 59)
        await drag({ x: path.start.x + (path.end.x - path.start.x) * i / 60, y: path.start.y })
      }
      const error = await mid
      if (error) throw error
    } else {
      await drag(path.middle)
      origin = (await read('move')).move
      assert.ok(Number.isSafeInteger(origin), 'Missing H5 touchmove')
      await until(origin + replay.drag)
      await snap('drag')
    }
    await sendWebRelease(origin, replay, until, () => drag(path.end), () => dispatch('touchEnd'))
    const trace = await read('up')
    verifyWebGesture(platform, trace)
    Object.assign(times, trace)
    await until(times.up + replay.release)
    await snap('release')
    return { frames, times, lenses }
  } finally {
    if (requested.down && !requested.up) await dispatch('touchCancel').catch(() => {})
    if (observer) {
      await observer.evaluate(({ controller }) => controller.abort()).catch(() => {})
      await observer.dispose()
    }
    if (!physical) await cdp.detach()
    await lens.dispose()
  }
}

// Preserve both sample windows. Pair by gesture phase, never by selecting
// the least different image from a burst. A late screenshot is a failure.
export function motionTiming(phase, t) {
  const start = t[phase], end = t[phase + 'End']
  const from = { press: t.down, drag: t.move, release: t.up, settle: t.up }[phase]
  const until = { press: t.moveStart ?? t.move, drag: t.endMove ?? t.up, release: t.up + 400, settle: Infinity }[phase]
  const valid = [t.down, t.move, t.up, start, end, from].every(Number.isFinite) &&
    t.down < t.move && t.move < t.up && from <= start && start <= end && start < until &&
    (phase === 'release' ? end < t.settle : end < until) &&
    (phase !== 'settle' || t.releaseEnd < start)
  const tailMs = phase === 'release' && Number.isFinite(t.endMove) ? t.up - t.endMove : undefined
  return { start, end, offsetMs: start - from, valid, tailMs }
}

// Verify that the dock itself moved, and returned to its initial state.
// Changes to a clock, feed, or loading spinner cannot prove lens motion.
async function changes(page, frames, target, glass, reset) {
  return page.evaluate(async ({ images, top, end, glass, reset }) => {
    if (reset) window.dockAudit = {}
    const changed = {}
    for (const [key, src] of Object.entries(images)) {
      const image = new Image()
      image.src = 'data:image/png;base64,' + src
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = innerWidth * 3
      canvas.height = innerHeight
      // Use the same CPU readback path as compare(). Changing between GPU
      // and software resampling can produce a change on identical PNGs.
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      const y = key === 'frame' ? top : 0, h = key === 'frame' ? end - top : image.height
      const x = key === 'frame' ? innerWidth : 0
      // Match the report's destination rect too. Fractional scaling on
      // a translated canvas can round a boundary sample differently.
      if (key === 'frame') ctx.drawImage(image, 0, y, image.width, h, x, 0, innerWidth, innerHeight)
      else ctx.drawImage(image, 0, 0)
      const pixels = ctx.getImageData(x, 0, innerWidth, innerHeight).data
      const record = window.dockAudit[key] ??= { initial: pixels, previous: pixels }
      const diff = prior => window.compareRegion(prior, pixels, innerWidth, glass).changed
      changed[key] = { fromInitial: diff(record.initial), fromPrevious: diff(record.previous) }
      record.previous = pixels
      if (key === 'frame') {
        // Check the original device samples too. A one-channel change can
        // vanish when several physical pixels are reduced to one CSS pixel.
        const sx = image.width / innerWidth, sy = h / innerHeight
        const x0 = Math.floor(glass.x * sx), y0 = Math.floor(glass.y * sy)
        const w = Math.ceil((glass.x + glass.w) * sx) - x0
        const height = Math.ceil((glass.y + glass.h) * sy) - y0
        canvas.width = w
        canvas.height = height
        ctx.drawImage(image, -x0, -y0 - y)
        const physical = ctx.getImageData(0, 0, w, height).data
        if (reset) record.original = { pixels: physical, w, height }
        if (w !== record.original.w || height !== record.original.height) throw Error('Native gesture viewport changed')
        changed[key].physicalFromInitial = window.compareRegion(record.original.pixels, physical, w,
          { x: 0, y: 0, w, h: height }).changed
      }
    }
    return changed
  }, { images: { frame: frames.frame.toString('base64'), reference: frames.reference.toString('base64') },
    top: target.top, end: target.end, glass, reset })
}

function evidenceErrors(phase, timing, changes, optics) {
  const errors = []
  for (const key of ['frame', 'reference']) {
    if (!timing[key]?.valid) errors.push(key + ' missing or late ' + phase)
    const delta = changes[key]
    if (!(delta?.fromPrevious > 0)) errors.push(key + ' no change since preceding phase')
    if (phase === 'settle' ? delta?.fromInitial !== 0 : !(delta?.fromInitial > 0))
      errors.push(key + (phase === 'settle' ? ' did not reset' : ' indistinguishable from rest'))
  }
  if (phase === 'release') {
    const { frame, reference } = timing
    if (Math.abs(frame?.tailMs - reference?.tailMs) > 1000 / 60)
      errors.push('last MOVE to UP skew exceeds one 60 Hz frame')
    if (Math.abs(frame?.offsetMs - reference?.offsetMs) > 1000 / 60)
      errors.push('release capture skew exceeds one 60 Hz frame')
  }
  if (phase !== 'settle' && !(optics?.lifted && optics.painted))
    errors.push('H5 glass lens not painted during ' + phase)
  if (phase === 'settle' && changes.frame.physicalFromInitial !== 0)
    errors.push('native dock did not reset at device resolution')
  return errors
}

export function motionErrors(phase, timing, changes, stats, optics, evidence = evidenceErrors(phase, timing, changes, optics)) {
  const errors = [...evidence]
  if (stats?.page?.changed !== 0 || stats?.glass?.changed !== 0) errors.push('pixel mismatch')
  return errors
}

export async function auditMotion({ page, target, platform, config, compare, settledFrames, report, output }) {
  const rows = motionPhases.map(phase => ({
    name: platform + '-motion-' + phase, phase, platform, passed: false, errors: ['missing frame']
  }))
  report.motion ??= []
  report.motion.push(...rows)
  const item = page.locator('.bottom-nav__item--active:visible').filter({ hasText: review.routes[0].label }).last()
  const path = motionPath(await item.boundingBox())
  const { glass, lens } = report.results.at(-1).regions
  const initial = await settledFrames(page, target, platform + '-before-gesture')
  writeFileSync(join(output, platform + '-before-gesture-native.png'), initial.frame)
  writeFileSync(join(output, platform + '-before-gesture-h5.png'), initial.reference)
  await changes(page, initial, target, glass, true)
  report.gestures ??= {}
  // Only the runner's synthetic command coordinates, never app touch data.
  const points = injectedPoints(path, target)
  const gesture = report.gestures[platform] = { commands: {}, points }
  const app = captureNative(platform, config.serial, target, points, output, gesture.commands)
  const build = basename(dirname(report.root))
  try {
    // The QA host emits one record after UP so logging never delays a
    // gesture frame. Wait only after all three PNGs have been collected.
    await pause(900)
    const input = readInputTrace({ shell: app.shell, platform, times: gesture.commands, build })
    gesture.input = input
    app.times = observedInputTimes(platform, gesture.commands, input)
  } catch (error) {
    // Keep the real pictures for diagnosis but do not certify a gesture
    // from command timing alone, even when every pixel happened to match.
    gesture.traceError = error.message
    app.times = { ...gesture.commands }
  }
  gesture.app = app.times
  const replay = motionReplay(platform, app.times)
  gesture.replay = replay
  const web = await captureWeb(page, replayPath(points, target.scale, target.top), platform, replay)
  gesture.web = web.times
  await pause(1200)
  app.times.settle = app.now()
  web.times.settle = Date.now()
  const last = await settledFrames(page, target, rows.at(-1).name)
  web.times.settleEnd = Date.now()
  app.times.settleEnd = app.now()
  await item.waitFor()
  for (const row of rows) {
    const { phase, name } = row
    const frame = motionTiming(phase, app.times), reference = motionTiming(phase, web.times)
    row.timing = { frame, reference, offsetDifferenceMs: frame.offsetMs - reference.offsetMs }
    if (app.errors[phase]) {
      row.errors.push(app.errors[phase])
      continue
    }
    const pair = phase === 'settle' ? last : { frame: app.frames[phase], reference: web.frames[phase] }
    row.changes = await changes(page, pair, target, glass, false)
    const { optics, ...rect } = web.lenses[phase] ?? lens
    row.optics = optics
    const result = await compare(page, pair, target, name, { glass, lens: rect })
    row.evidenceErrors = evidenceErrors(phase, row.timing, row.changes, optics)
    if (gesture.traceError) row.evidenceErrors.push('Unverified input timing: ' + gesture.traceError)
    else if (!refractionSubmitted(phase, gesture.input, gesture.commands))
      row.evidenceErrors.push('Native refraction missing or submitted after ' + phase + ' capture began')
    row.errors = motionErrors(phase, row.timing, row.changes, result.stats, optics, row.evidenceErrors)
    row.passed = !row.errors.length
  }
}
