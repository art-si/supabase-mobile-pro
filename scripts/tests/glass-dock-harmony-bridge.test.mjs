import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'
import { computed, effectScope, nextTick, reactive, ref, watch } from 'vue'

function source(file, deps = {}, uni = {}, clock = Date) {
  const path = new URL('../../packages/mobile-core/' + file, import.meta.url)
  const value = file.startsWith('src/')
    ? coreSource(file.slice(4))
    : readFileSync(path, 'utf8').replace(/^@Concurrent$/m, '')
  const { outputText } = ts.transpileModule(value, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const api = {}
  Function('exports', 'require', 'uni', 'console', 'Date', outputText)(api, id => {
    assert.ok(id in deps, id)
    return deps[id]
  }, uni, { info() {}, warn() {} }, clock)
  return api
}

const helper = 'src/native-harmony-dock.ts'
const bridge = 'uni_modules/mobile-pro-harmony/utssdk/app-harmony/HarmonyDock.ets'
const next = () => new Promise(resolve => setImmediate(resolve))
const palette = { page: 0xebf0f5, track: 0xf0f0f0 }
const lens = x => ({ x, w: 100, h: 70, up: 1, size: 1, zoom: 1.16 })
const png = new ArrayBuffer(1)
test('the optical texture colours only labelled slots and retains premultiplied glyph coverage', () => {
  const { tintDockLabels } = source(helper)
  const bytes = new Uint8Array(12 * 52 * 4)
  const point = (x, y) => (12 * y + x) * 4
  for (const [x, y] of [[2, 12], [2, 39], [7, 39], [10, 39]]) bytes.set([15, 20, 25, 128], point(x, y))
  const original = bytes.slice()
  tintDockLabels(bytes.buffer, 12, 52, 1, [true, false, true], 0x0f6b5b)
  original.set([8, 54, 46, 128], point(2, 39))
  original.set([8, 54, 46, 128], point(10, 39))
  assert.deepEqual(bytes, original)
})
test('the visual installer registers native ink, wash and type without replacing app transports', () => {
  const calls = []
  const bridge = {
    decodeDockInk() {}, paintHarmonyDock() {}, getHarmonyWashBounds() {}, paintHarmonyWash() {},
    watchSystemFontScale() { calls.push('scale') }
  }
  const { installHarmonyVisuals, installHarmonyServices } = source('src/harmony-services.ts', {
    '@/uni_modules/mobile-pro-harmony': bridge,
    './native-harmony-dock': {
      setHarmonyDockRenderer(api) {
        assert.equal(api.decode, bridge.decodeDockInk)
        assert.equal(api.paint, bridge.paintHarmonyDock)
        calls.push('dock')
      }
    },
    './native-workspace-wash': {
      setHarmonyWashReader: reader => assert.equal(reader, bridge.getHarmonyWashBounds),
      setHarmonyWashPainter: painter => assert.equal(painter, bridge.paintHarmonyWash)
    },
    './system-insets': { setNativeTextStyles() {} },
    './harmony-type-roles': {},
    './upload-progress': { setMultipartUpload() { calls.push('upload') } },
    './json-request': { setJsonTransport() { calls.push('request') } }
  })
  installHarmonyVisuals()
  assert.deepEqual(calls, ['dock', 'scale'])
  calls.length = 0
  installHarmonyServices()
  assert.deepEqual(calls, ['upload', 'request'])
})

function ink(width = 320, height = 52) {
  const data = new Uint8Array(width * height * 4)
  for (const t of [.125, .375, .625, .875]) {
    for (const s of [.25, .75]) data[(Math.floor(s * height) * width + Math.floor(t * width)) * 4 + 3] = 255
  }
  return data.buffer
}

test('only the lifted foreground inherits the rail border, without wrapping adjacent rows', () => {
  const { insetDockInk } = source(helper, {}, {})
  for (const density of [1, 1.995]) {
    const image = new Uint32Array(7 * 5).map((_, i) => i + 1)
    const inset = Math.round(density)
    insetDockInk(image.buffer, 7, 5, density, density)
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 7; col++) {
        const expected = row < inset || col < inset ? 0 : (row - inset) * 7 + col - inset + 1
        assert.equal(image[row * 7 + col], expected)
      }
    }
  }
})

function harness(canvas = { width: 360, height: 94 }, submitMs = 0, readPhase) {
  const snapshots = [], removed = [], decode = [], tasks = [], reads = [], writes = [], visibility = []
  let now = 0
  const tick = ms => { now += ms }
  const filePath = 'cache/dock.png'
  const uni = {
    getElementById(id) {
      assert.equal(id, 'ink-only')
      return { takeSnapshot: options => snapshots.push(options) }
    },
    getFileSystemManager() {
      return {
        readFile(options) {
          assert.equal(options.filePath, filePath)
          options.success({ data: png })
        },
        unlink: ({ filePath }) => removed.push(filePath)
      }
    }
  }
  const ctx = {
    canvas,
    getImageData(x, y, width, height) {
      reads.push({ x, y, width, height })
      return { width, height, data: new Uint8ClampedArray(width * height * 4) }
    },
    clearRect(...args) { writes.push(args) },
    putImageData(tile, left, top) { tick(submitMs); writes.push([tile.data[0], left, top]) }
  }
  const api = source(helper, {}, uni, { now: () => now })
  assert.equal(api.harmonyDock('unused', () => assert.fail()), undefined)
  api.setHarmonyDockRenderer({
    decode(buffer, width, height) {
      assert.equal(buffer, png)
      return new Promise(resolve => decode.push(() => resolve(ink(width, height))))
    },
    paint(buffer, args, sample) {
      assert.equal(buffer.byteLength, args[0] * args[1] * 4)
      return new Promise(resolve => tasks.push({
        args, sample, finish: (value = 1) => resolve(new Uint8Array(args[8] * args[9] * 4).fill(value).buffer)
      }))
    }
  })
  const dock = api.harmonyDock('ink-only', value => visibility.push(value), readPhase)
  const prepare = () => dock.prepare(ctx, 336, 62, [true, true, true, true])
  const deliver = i => snapshots[i].success({ tempFilePath: filePath })
  const start = async () => {
    const ready = prepare()
    deliver(0)
    await next()
    decode[0]()
    assert.equal(await ready, true)
    assert.equal(reads.length, 1)
  }
  return { start, prepare, deliver, removed, dock, decode, tasks, reads, writes, visibility, filePath, tick }
}

test('a fractional backing store never submits a partial image row to the refraction worker', async () => {
  const h = harness({ width: 720.5, height: 188.5 })
  await h.start()
  assert.deepEqual(h.reads, [{ x: 0, y: 0, width: 272, height: 188 }])
  h.dock.paint(lens(40), palette, false)
  assert.deepEqual(h.tasks[0].args.slice(0, 6), [640, 104, 336, 62, 2, 2])
  assert.deepEqual(h.tasks[0].args.slice(8, 10), [272, 188])
  h.tasks[0].finish()
  await next()
  assert.deepEqual(h.visibility, [true])
})

test('warm-up uses a small real tile exactly once, never presents it and does not hold up live frames', async () => {
  const h = harness()
  const prime = () => h.dock.prime(1, 4, palette, false)
  await prime()
  assert.equal(h.tasks.length, 0)
  await h.start()
  const warm = prime()
  await prime()
  assert.equal(h.tasks.length, 1)
  assert.equal(h.tasks[0].sample, -1)
  assert.deepEqual(h.tasks[0].args.slice(6, 12), [132, 19, 18, 18, 128, 88])
  h.dock.paint(lens(40), palette, false)
  assert.equal(h.tasks.length, 2)
  assert.equal(h.tasks[1].sample, 1)
  h.tasks[1].finish(7)
  await next()
  h.tasks[0].finish(9)
  await warm
  assert.deepEqual(h.writes, [[0, 0, 360, 94], [7, 0, 0]])
  assert.deepEqual(h.visibility, [true])
})

test('release invalidates held requests before the next frame even under budget', async () => {
  let phase = 1
  const h = harness(undefined, 0, () => phase)
  await h.start()
  h.dock.paint(lens(40), palette, false)
  h.dock.paint(lens(60), palette, false)
  phase++
  h.tick(5)
  h.tasks[0].finish()
  await next()
  assert.equal(h.tasks.length, 1)
  assert.deepEqual(h.writes, [])
  assert.deepEqual(h.visibility, [])
  h.dock.paint(lens(50), palette, false)
  h.tasks[1].finish()
  await next()
  assert.deepEqual(h.visibility, [true])
})

test('release keeps a freshly submitted texture while the next spring frame is in flight', async () => {
  const h = harness(undefined, 13)
  await h.start()
  h.dock.paint(lens(70), palette, false)
  h.tick(17)
  h.tasks[0].finish()
  await next()
  h.tick(17)
  h.dock.paint({ ...lens(68), up: .78 }, palette, false)
  assert.deepEqual(h.visibility, [true])
  h.tick(17)
  h.dock.paint({ ...lens(65), up: .57 }, palette, false)
  assert.deepEqual(h.visibility, [true, false])
  h.tasks[1].finish()
  await next()
  assert.equal(h.visibility.at(-1), true)
})

test('an overloaded worker skips obsolete spring geometry and hides the previous frame during a large drag', async () => {
  const h = harness()
  await h.start()
  h.dock.paint(lens(55), palette, false)
  h.tick(1563)
  h.dock.paint(lens(85), palette, false)
  h.tasks[0].finish()
  await next()
  assert.equal(h.writes.length, 0)
  h.tick(70)
  h.tasks[1].finish(2)
  await next()
  assert.deepEqual(h.visibility, [true])
  h.dock.paint(lens(120), palette, false)
  assert.deepEqual(h.visibility, [true, false])
  h.dock.rest()
  h.tasks[2].finish(3)
  await next()
  assert.equal(h.writes.length, 2)
})

test('only transparent complete artwork can become a dock foreground', () => {
  const { validDockInk, dockSurface } = source(helper)
  const labels = [true, true, true, true]
  const valid = data => validDockInk(data, 320, 52, labels)
  assert.equal(valid(ink()), true)
  assert.equal(valid(new Uint8Array(320 * 52 * 4).fill(255).buffer), false)
  const partial = new Uint8Array(ink())
  partial.fill(0, 320 * 52 * 2)
  assert.equal(valid(partial.buffer), false)
  assert.equal(validDockInk(partial.buffer, 320, 52, labels.map(() => false)), true)
  assert.equal(valid(ink(640, 104)), false)
  const frame = dockSurface(336, 62, 3.5)
  assert.equal(parseFloat(frame.left) + parseFloat(frame.width) / 2, 167)
  assert.equal(parseFloat(frame.top) + parseFloat(frame.height) / 2, 30)
  assert.ok(Math.abs(parseFloat(frame.width) * 3.5 - 720) < 2)
})

test('font or theme invalidation discards in-flight decode and unmount also disposes a late temporary file', async () => {
  const h = harness()
  const first = h.prepare()
  h.deliver(0)
  await next()
  assert.deepEqual(h.removed, [h.filePath])
  h.dock.clear()
  h.decode[0]()
  assert.equal(await first, false)
  const second = h.prepare()
  h.dock.clear()
  h.deliver(1)
  assert.equal(await second, false)
  h.dock.paint(lens(60), palette, true)
  assert.deepEqual(h.removed, [h.filePath, h.filePath])
  assert.equal(h.decode.length, 1)
  assert.equal(h.tasks.length, 0)
  assert.equal(h.reads.length, 0)
})

test('the worker coalesces skipped frames and never restores old ink after release, interruption or navigation', async () => {
  const h = harness()
  await h.start()
  h.dock.paint(lens(48), palette, false)
  h.dock.paint(lens(80), palette, false)
  h.dock.paint(lens(136), palette, true)
  assert.equal(h.tasks.length, 1)
  h.tasks[0].finish(5)
  await next()
  assert.equal(h.tasks.length, 2)
  assert.equal(h.tasks[1].args[10], 136)
  assert.deepEqual(h.tasks[1].args.slice(-3), [palette.page, palette.track, 1])
  assert.deepEqual(h.writes, [[0, 0, 360, 94], [5, 0, 0]])
  h.dock.rest()
  h.dock.paint(lens(240), palette, false)
  h.tasks[1].finish(6)
  await next()
  assert.equal(h.writes.length, 2)
  assert.equal(h.tasks[2].args[10], 240)
  h.tasks[2].finish(7)
  await next()
  assert.equal(h.writes[3][0], 7)
  h.dock.paint(lens(280), palette, false)
  h.dock.clear()
  h.tasks[3].finish(8)
  await next()
  assert.deepEqual(h.visibility, [true, false, true, false])
  assert.equal(h.writes.length, 4)
  assert.equal(h.reads.length, 1)
})

test('ImageKit releases both resources for premultiplied or straight RGBA, bad bounds and read failure', async () => {
  const releases = []
  const size = { width: 320, height: 52 }
  let fail = false, wholePage = false, alphaType = 2
  const image = {
    PixelMapFormat: { RGBA_8888: 3 }, AlphaType: { PREMUL: 2, UNPREMUL: 3 },
    createImageSource: () => ({
      getImageInfo: () => ({ size: wholePage ? { width: 320, height: 680 } : size }),
      createPixelMap: () => ({
        getImageInfo: () => ({ pixelFormat: 3, alphaType, size }),
        getPixelBytesNumber: () => 320 * 52 * 4,
        readPixelsToBuffer(out) {
          if (fail) throw Error('read')
          new Uint8Array(out).set(new Uint8Array(ink()))
          if (alphaType === 3) new Uint8Array(out).set([128, 64, 255, 128])
        },
        release: () => releases.push('pixels')
      }),
      release: () => releases.push('source')
    })
  }
  const taskpool = { execute: (fn, data) => fn(data) }
  const { HarmonyDock } = source(bridge, { '@kit.ImageKit': { image }, '@kit.ArkTS': { taskpool }, './DockLens.ets': {} })
  const read = () => HarmonyDock.decode(png, 320, 52)
  assert.deepEqual(await read(), ink())
  alphaType = 3
  assert.deepEqual([...new Uint8Array(await read(), 0, 4)], [64, 32, 128, 128])
  fail = true
  await assert.rejects(read, /read/)
  wholePage = true
  await assert.rejects(read, /bounds/)
  assert.deepEqual(releases, ['pixels', 'source', 'pixels', 'source', 'pixels', 'source', 'source'])
})

test('TaskPool retains the input on consecutive frames and propagates dispatch failures', async () => {
  class Task {
    constructor(fn, data, metrics) { Object.assign(this, { fn, data, metrics }) }
    setTransferList(transfer) { this.transfer = transfer }
  }
  const priorities = []
  const taskpool = {
    Task, Priority: { IDLE: 3, MEDIUM: 1 },
    execute(task, priority) {
      priorities.push(priority)
      assert.deepEqual(task.transfer, [])
      return task.fn(structuredClone(task.data, { transfer: task.transfer }), task.metrics)
    }
  }
  const file = 'uni_modules/mobile-pro-harmony/utssdk/app-harmony/DockLens.ets'
  const { HarmonyDock } = source(bridge, { '@kit.ImageKit': {}, '@kit.ArkTS': { taskpool }, './DockLens.ets': source(file) })
  const data = ink()
  const args = [320, 52, 336, 62, 1, 1, 63, 47, 1, 1, 50, 104, 70, 1, 1, 1.16, 0, 0xffffff, 0]
  const frame = () => HarmonyDock.paint(data, args, 0)
  await HarmonyDock.paint(data, args, -1)
  assert.deepEqual(await frame(), await frame())
  assert.deepEqual(priorities, [3, 1, 1])
  assert.equal(data.byteLength, 320 * 52 * 4)
  taskpool.execute = () => { throw Error('stopped') }
  await assert.rejects(frame, /Dock worker unavailable.*stopped/)
})

test('the native dock binds after mount, stays transparent initially and invalidates on every foreground change', async () => {
  const sfc = coreSource('components/MobileBottomNav.vue')
  const block = sfc.split('const owner = getCurrentInstance()!')[1].split('// #endif')[0]
  const { outputText } = ts.transpileModule('const owner = getCurrentInstance()!\n' + block, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  })
  for (const enabled of [false, true]) {
    const events = [], timers = new Map()
    const canLift = ref(true), shader = ref(false), face = ref()
    const props = reactive({ active: 'one', items: [{ key: 'one', label: 'Home' }] })
    const nativeInsets = ref({ '--mobile-type-nav': '12px' })
    let mount, unmount, hide, showPage, counter = 0
    const api = {
      computed, watch, ref, props, nativeInsets, canLift, shader,
      dockPageVisible: ref(true), dockDark: ref(false), index: ref(0),
      moving: ref(true), workbenchRail: ref(false),
      railWidth: ref(336), railHeight: ref(62), layered: ref(true), palette: ref(palette),
      dock: { face, inkId: 'dock', cover: ref(0) }, refracting: ref(false), inkFrame: ref({}),
      uni: { getWindowInfo: () => ({ pixelRatio: 3.5 }) },
      getCurrentInstance: () => ({ proxy: {} }),
      onMounted: fn => { mount = fn },
      onBeforeUnmount: fn => { unmount = fn },
      onPageHide: fn => { hide = fn },
      onPageShow: fn => { showPage = fn },
      setTimeout(fn) { timers.set(++counter, fn); return counter },
      clearTimeout: key => timers.delete(key),
      openTrackCanvas(id, owner, fn) { assert.ok(['dock-lens','dock'].includes(id)); fn({}) },
      paintDockFace() { events.push('vector'); return true },
      harmonyDock(id, show) {
        if (!enabled) return undefined
        assert.equal(id, 'dock-art')
        return {
          clear() { show(false) },
          rest() { show(false) },
          prepare() { events.push('sample'); return true },
          prime() { events.push('idle') },
          paint() { events.push('paint'); show(true) }
        }
      },
      dockSurface: () => ({})
    }
    const scope = effectScope()
    const host = scope.run(() => Function(...Object.keys(api), outputText +
      '\nreturn {canvasStyle,surfaceStyle}')(...Object.values(api)))
    assert.equal(timers.size, 0)
    mount()
    assert.equal(timers.size, Number(enabled))
    assert.equal(host.canvasStyle.value.opacity, 0)
    assert.equal(host.surfaceStyle.value.opacity, 0)
    for (const change of [
      () => { props.active = 'two' },
      () => { props.items[0].label = 'Updated' },
      () => { nativeInsets.value['--mobile-type-nav'] = '15px' },
      () => { api.palette.value = { page: 0, track: 0x34353b } },
      () => { api.workbenchRail.value = true }
    ]) {
      const before = counter
      change()
      await nextTick()
      assert.equal(counter - before, Number(enabled))
      assert.equal(timers.size, Number(enabled))
      for (const [id, timer] of timers) { timers.delete(id); timer() }
      await nextTick()
    }
    assert.deepEqual(events, enabled ? Array(5).fill(['sample', 'idle']).flat() : [])
    assert.equal(shader.value, false)
    if (enabled) {
      // During a partial fade the live slot and a bitmap of the same
      // glyph must never be visible together.
      events.length = 0
      api.refracting.value = true
      api.dock.cover.value = .5
      face.value = lens(48)
      await nextTick()
      assert.equal(host.surfaceStyle.value.opacity, 0)
      assert.equal(host.canvasStyle.value.opacity, .5)
      api.dock.cover.value = 1
      await nextTick()
      assert.equal(host.surfaceStyle.value.opacity, 1)
      assert.equal(host.canvasStyle.value.opacity, 0)
      // A reversal must discard the old colours while preserving the
      // moving lens. Capture the new resting selection exactly once.
      for (const active of ['one', 'two']) {
        props.active = active
        api.palette.value = { ...api.palette.value }
        await nextTick()
        assert.equal(host.surfaceStyle.value.opacity, 0)
        assert.equal(host.canvasStyle.value.opacity, 1)
        assert.equal(timers.size, 0)
      }
      face.value = undefined
      api.refracting.value = false
      await nextTick()
      assert.equal(host.surfaceStyle.value.opacity, 0)
      assert.equal(timers.size, 1)
      for (const [id, timer] of timers) { timers.delete(id); timer() }
      await nextTick()
      assert.deepEqual(events, ['vector', 'paint', 'vector', 'vector', 'sample', 'idle'])
    }
    canLift.value = false
    await nextTick()
    assert.equal(timers.size, 0)
    canLift.value = true
    await nextTick()
    assert.equal(timers.size, Number(enabled))
    // A fixed workbench can still have a glass plate, but no travelling lens.
    api.moving.value = false
    await nextTick()
    assert.equal(timers.size, 0)
    api.moving.value = true
    await nextTick()
    assert.equal(timers.size, Number(enabled))
    hide()
    assert.equal(api.dockPageVisible.value, false)
    assert.equal(timers.size, 0)
    showPage()
    assert.equal(api.dockPageVisible.value, true)
    unmount()
    scope.stop()
    assert.equal(timers.size, 0)
  }
})

test('a new gesture cannot keep a displaced texture from the previous phase', async () => {
  let phase = 1
  const h = harness(undefined, 0, () => phase)
  await h.start()
  h.dock.paint(lens(42), palette, false)
  h.tasks[0].finish()
  await next()
  phase++
  h.dock.paint(lens(42), palette, false)
  assert.deepEqual(h.visibility, [true])
  h.dock.paint(lens(99), palette, false)
  assert.deepEqual(h.visibility, [true, false])
})

test('a late ink snapshot cannot replace the texture prepared for the latest selection', async () => {
  const h = harness()
  const old = h.prepare()
  h.deliver(0)
  await next()
  const current = h.prepare()
  h.deliver(1)
  await next()
  h.decode[1]()
  assert.equal(await current, true)
  h.decode[0]()
  assert.equal(await old, false)
  assert.equal(h.reads.length, 1)
  assert.equal(h.removed.length, 2)
})

test('a slow Harmony drag keeps the refracted frame aligned across a one-pixel move', async () => {
  const h = harness()
  await h.start()
  h.dock.paint(lens(42), palette, false)
  h.tick(40)
  h.dock.paint(lens(43), palette, false)
  h.tasks[0].finish(9)
  await next()
  assert.deepEqual(h.writes, [[0, 0, 360, 94], [9, 1, 0]])
  h.tick(45)
  h.dock.paint(lens(44), palette, false)
  assert.deepEqual(h.visibility, [true])
  h.dock.paint(lens(53), palette, false)
  assert.deepEqual(h.visibility, [true, false])
})
