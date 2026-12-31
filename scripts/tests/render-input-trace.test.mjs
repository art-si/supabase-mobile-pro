import { coreSource } from '../mobile-core-source.mjs'
import '../fixtures/use-render-control.mjs'
import { review } from '../render-review.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import test from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import { createMobileViteConfig } from '../mobile-runtime.mjs'
import { readInputTrace, readTabTaps, refractionSubmitted } from '../render-input-trace.mjs'

const build = 'build-testQA'
const root = resolve(import.meta.dirname, '../..')
const start = 1798271607000
const times = {
  inputStart: start, down: start + 30, press: start + 1000, pressEnd: start + 1500,
  drag: start + 7300, dragEnd: start + 7520, up: start + 10100,
  release: start + 10106, releaseEnd: start + 10400
}

test('the native define requires both an isolated QA stage and its current build token', t => {
  const context = mkdtempSync(join(tmpdir(), 'dock-config-'))
  const plugin = join(context, 'node_modules/@dcloudio/vite-plugin-uni')
  mkdirSync(plugin, { recursive: true })
  writeFileSync(join(plugin, 'index.js'), "module.exports = () => ({name: 'uni'})\n")
  const keys = ['MOBILE_X_PROJECT', 'UNI_CLI_CONTEXT', 'UNI_PLATFORM', 'UNI_APP_PLATFORM', 'MOBILE_PRO_QA_DOCK']
  const saved = keys.map(key => process.env[key])
  t.after(() => {
    keys.forEach((key, i) => {
      if (saved[i] == null) delete process.env[key]
      else process.env[key] = saved[i]
    })
    rmSync(context, { recursive: true, force: true })
  })
  // H5 resolves the real project folder when selecting its icon pipeline.
  const stages = join(root, 'artifacts/render-check')
  mkdirSync(stages, { recursive: true })
  const qa = mkdtempSync(join(stages, 'build-'))
  t.after(() => rmdirSync(qa))
  const token = basename(qa)
  function flag(platform, app = qa, project = app) {
    process.env.UNI_CLI_CONTEXT = context
    process.env.UNI_PLATFORM = platform
    delete process.env.UNI_APP_PLATFORM
    process.env.MOBILE_X_PROJECT = join(project, 'dist/uni-app-x/project-123456')
    return createMobileViteConfig(app).define?.__MOBILE_PRO_QA_DOCK__
  }
  delete process.env.MOBILE_PRO_QA_DOCK
  assert.equal(flag('app-harmony'), false)
  process.env.MOBILE_PRO_QA_DOCK = token
  assert.equal(flag('app-harmony'), JSON.stringify(token))
  assert.equal(flag('app-android'), JSON.stringify(token))
  assert.equal(flag('app-ios'), false)
  assert.equal(flag('h5'), undefined)
  assert.equal(flag('app-harmony', join(context, token)), false)
  assert.equal(flag('app-android', qa, context), false)
  process.env.MOBILE_PRO_QA_DOCK = 'build-old123'
  assert.equal(flag('app-android'), false)
})

function load(name, deps = {}, globals = {}) {
  const source = coreSource(name + '.ts')
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022
  } })
  const api = {}
  Function('exports', 'require', ...Object.keys(globals), outputText)(api, key => deps[key], ...Object.values(globals))
  return api
}

function gesture(flag, cancel = false, shortTaps = false) {
  let now = start + 15
  const timers = [], logs = []
  const { useLiquidDock } = load('use-liquid-dock', {
    vue: { ...vue, onMounted() {}, onBeforeUnmount() {} },
    './frame-scheduler': { createFrameScheduler: () => ({ schedule() {}, cancel() {} }) },
    './glass-physics': load('glass-physics'),
    './vendor/liquid-glass/glass-tab-bar-motion': {
      createTabBarMotion: () => ({ layout() {}, press() {}, step() {}, move() {}, held: true, over: 0, release() {} })
    }
  }, {
    ...(flag === undefined ? {} : { __MOBILE_PRO_QA_DOCK__: flag }),
    Date: { now: () => now }, console: { info: line => logs.push(line) },
    setTimeout(fn, delay) { assert.ok(delay > 400); timers.push(fn) }
  })
  const dock = useLiquidDock({
    fluid: 'travel', active: () => 0, key: () => '0', count: () => 4, enabled: () => true,
    width: () => 336, height: () => 62, viewport: () => 360, covered: () => false,
    glass: () => true, isAction: () => false, select() {}
  })
  const point = x => ({ clientX: x, clientY: 723.5, target: 'private' })
  if (shortTaps) {
    for (const x of [135, 298]) {
      dock.touchStart({ touches: [point(x)] })
      now += 18
      dock.touchEnd({ changedTouches: [point(x)] })
      now += 80
    }
    timers.forEach(fn => fn())
    return logs
  }
  dock.touchStart({ touches: [point(60)] })
  now = start + 36
  dock.reportRefraction?.()
  now = start + 4030
  dock.touchMove({ touches: [point(62)] })
  now = start + 4900
  dock.touchMove({ touches: [], changedTouches: [point(66)] })
  now = start + 4921
  dock.reportRefraction?.()
  now = start + 9998
  dock.touchMove({ touches: [point(92)] })
  now = start + 10003
  if (cancel) dock.cancel()
  else dock.touchEnd({ changedTouches: [point(92)] })
  now = start + 10025
  dock.reportRefraction?.()
  now = start + 10051
  dock.reportRefraction?.()
  assert.equal(logs.length, 0)
  timers.forEach(fn => fn())
  return logs
}

test('native QA reports one deferred line with raw MOVE distinct from the 5px drag threshold', () => {
  assert.deepEqual(gesture(undefined), [])
  assert.deepEqual(gesture(false), [])
  const expected = ['PRO_DOCK_QA_V2', build, 1, start + 15, start + 4030, start + 9998,
    start + 4900, start + 9998, start + 10003, 3].join(' ')
  const submissions = [start + 36, start + 4921, start + 10025]
  assert.deepEqual(gesture(build), [[expected, 0, ...submissions].join(' ')])
  assert.deepEqual(gesture(build, true), [[expected, 1, ...submissions].join(' ')])
})

const expected = { build, pid: 3637, sequence: 1, down: start + 15, firstRaw: start + 4030,
  lastRaw: start + 9998, firstApplied: start + 4900, lastApplied: start + 9998,
  up: start + 10003, count: 3, cancelled: false,
  submitted: { press: start + 36, drag: start + 4921, release: start + 10025 } }

test('moving a fallback, an earlier gesture or a late optical submission cannot certify a sample', () => {
  for (const phase of ['press', 'drag', 'release']) {
    assert.equal(refractionSubmitted(phase, expected, times), true)
    for (const at of [undefined, 0, start, times[phase] + 1]) {
      assert.equal(refractionSubmitted(phase, { ...expected, submitted: { [phase]: at } }, times), false)
    }
  }
  assert.equal(refractionSubmitted('settle', expected, times), true)
})
const payload = gesture(build)[0]
const row = (message, pid = 3637, tag = 'A03d00/JSAPP') =>
  '12-26 16:06:42.616  ' + pid + '  3754 I ' + tag + ': ' + message + ' at _mobile-core/use-liquid-dock.ts:53'

test('real dock tap callbacks can certify a quick switch without accepting them as a drag', () => {
  const lines = gesture(build, false, true).map(message => row(message))
  assert.equal(lines.length, 2)
  for (const platform of ['android', 'harmony']) {
    const source = data => ({ platform, build, shell: cmd => cmd.startsWith('pidof ') ? '3637' : data.join('\n') })
    const taps = readTabTaps(source(lines), start, start + 500, 2)
    assert.deepEqual(taps.map(item => [item.up - start, item.count]), [[33, 0], [131, 0]])
    assert.throws(() => readTabTaps(source(lines), start, start + 500, 1), /ambiguous/)
    assert.throws(() => readTabTaps(source(lines.toReversed()), start, start + 500, 2), /sequence/)
    assert.throws(() => readTabTaps(source([row(payload)]), start, times.releaseEnd, 1), /sequence/)
    assert.throws(() => readInputTrace({ ...source([lines[0]]), times: { ...times, down: start } }), /Incomplete/)
  }
})

test('Android and Harmony extract event epochs from the QA PID and ignore stale lines and log headers', () => {
  for (const platform of ['android', 'harmony']) {
    let reads = 0
    const shell = cmd => {
      if (cmd.startsWith('pidof ')) return platform === 'android' ? '3637\n' : ' 3637 ' + review.packages.harmony + '\n'
      assert.ok(cmd.includes(platform === 'android' ? 'logcat -d --pid=3637' : 'hilog -x -P 3637'))
      assert.ok(cmd.includes('-e PRO_DOCK_QA_V2'))
      if (!reads++) return ''
      return [row(payload, 1234), row(payload.replace(String(expected.down), String(start - 50000))),
        row(payload, 3637, platform === 'android' ? 'JSConsole' : 'A03d00/JSAPP')].join('\n')
    }
    const clock = platform === 'android' ? times : { ...times, inputStart: undefined, down: start }
    assert.deepEqual(readInputTrace({ shell, platform, build, times: clock }), expected)
    assert.equal(reads, 2)
  }
})

test('missing, cancelled, ambiguous, malformed and out-of-phase records cannot certify an input', () => {
  const read = (data, window = times, pid = '3637') => readInputTrace({
    shell: cmd => cmd.startsWith('pidof ') ? pid : data, platform: 'android', times: window, build
  })
  assert.throws(() => read(''), /Missing/)
  assert.throws(() => read(row(payload), times, '3637 3638'), /ambiguous/)
  assert.throws(() => read(row(payload), { ...times, inputStart: undefined }), /window/)
  assert.throws(() => read(row(payload, 4999)), /Missing/)
  assert.throws(() => read(row(payload) + '\n' + row(payload)), /ambiguous/)
  assert.throws(() => read(row(payload.replace(build, 'build-wrong1'))), /build/)
  assert.throws(() => read(row(payload.slice(0, payload.lastIndexOf(' ')))), /Malformed/)
  assert.throws(() => read(row(gesture(build, true)[0])), /cancelled/)
  assert.throws(() => read(row(payload.replace(String(expected.up), String(times.release + 1)))), /phases/)
  assert.throws(() => read(row(payload.replace(String(expected.firstRaw), String(times.press)))), /phases/)
})
