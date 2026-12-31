import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function load(name, globals = {}, transform = source => source) {
  const { outputText } = ts.transpileModule(transform(coreSource((name.endsWith('.vue') ? name : name + '.ts'))), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const exports = {}
  runInNewContext(outputText, { ...globals, exports })
  return exports
}

const model = load('vendor/liquid-glass/glass-wave-model')
const native = load('native-glass-wave', { require: () => model })

test('native fronts track the original Sweep clock and button bounds at phone and tablet scales', () => {
  for (const [width, height] of [[393, 852], [320, 620], [1133, 744]]) {
    const k = Math.sqrt(width * height / (393 * 852))
    const w = width / k, h = height / k
    for (const [from, type, source] of [
      ['center', 'center', { x: 10 / k, y: 200 / k, w: 250 / k, h: 48 / k }],
      ['bottom', 'vertical', { x: 24, y: h - 20, w: w - 48, h: 40 }],
      ['top', 'vertical', { x: 24, y: -20, w: w - 48, h: 40 }],
      ['left', 'horizontal', { x: -20, y: 24, w: 40, h: h - 48 }],
      ['right', 'horizontal', { x: w - 20, y: 24, w: 40, h: h - 48 }]
    ]) {
      const wave = native.createNativeWave({ width, height, from, dark: true, trigger: { x: 10, y: 200, w: 250, h: 48 } })
      const style = model.defaultStyle(type)
      style.cornerRadius = 0
      assert.equal(wave.durationMs, model.duration(style) * 1000)
      for (const ms of [0, 80, 250, 470, 590, 780, 950, 1200, 1600, 2150, 3000, wave.durationMs]) {
        const expected = model.waveFront(ms / wave.durationMs, source, w, h, style)
        assert.deepEqual(wave.sample(ms), expected)
        const layers = wave.layers()
        assert.ok(layers.length <= 20)
        assert.doesNotMatch(JSON.stringify(layers), /NaN|Infinity/)
        if (ms === 590) assert.ok(layers.some(row => row.borderColor))
      }
      assert.equal(wave.layers().length, 0)
    }
  }
})

test('light surfaces attenuate the crest and the lens, missing trigger falls back to centre', () => {
  const options = { width: 393, height: 852, from: 'center', colors: ['#223344'] }
  const light = native.createNativeWave(options)
  const dark = native.createNativeWave({ ...options, dark: true })
  assert.equal(light.style.strength, dark.style.strength * model.LIGHT.colour)
  assert.equal(light.style.blur, dark.style.blur * model.LIGHT.blur)
  const { ox, oy } = light.sample(500)
  assert.deepEqual([ox, oy], [196.5, 426])
  assert.equal(light.layers()[0].borderColor, '#223344')
})

test('native Sweep applies the requested change once, even without a host or with stale geometry', async () => {
  for (const host of [undefined, () => { throw Error('detached') }, () => {}]) {
    const vue = { inject: () => host, nextTick: async () => {} }
    const { useGlassSweep } = load('glass-sweep', { require: () => vue }, s =>
      s.replace(/\/\/ #ifdef H5[\s\S]*?\/\/ #endif/g, ''))
    let calls = 0
    await useGlassSweep()('turn', () => { calls++ })
    assert.equal(calls, 1)
  }
})

test('leaving an H5 page cancels only its pending sweep and blocks a stale change', async () => {
  let unmount, finish, wait, apply
  const work = new Promise(resolve => { finish = resolve })
  const vue = { onBeforeUnmount: fn => { unmount = fn }, nextTick: async () => {} }
  const glassRenderer = { sweep: async () => (trigger, from, change, colors, pending) => {
    wait = pending
    apply = change
    return true
  } }
  const { useGlassSweep } = load('glass-sweep', {
    AbortController, matchMedia: () => ({ matches: false }),
    document: {
      getElementById: () => ({ isConnected: true, closest: () => true }),
      querySelector: () => null
    },
    require: name => name === 'vue' ? vue : { glassRenderer }
  }, source => source.replace(/\/\/ #ifdef APP && VUE3-VAPOR[\s\S]*?\/\/ #endif/g, ''))
  let calls = 0
  await useGlassSweep()('pay', () => { calls++ }, 'center', null, work)
  const cancelled = assert.rejects(wait, { name: 'AbortError' })
  unmount()
  await cancelled
  finish()
  await work
  await apply()
  assert.equal(calls, 0)
})

function mountedLayer(update, from = 'bottom') {
  let now = 0, pending, disposed, done = 0
  const layers = { value: [] }
  const vue = {
    onMounted: fn => fn(),
    onBeforeUnmount: fn => { disposed = fn },
    shallowRef: () => layers
  }
  load('components/MobileGlassWaveLayer.vue', {
    require: name => name === 'vue' ? vue : name === '../glass-bridge' ? { updateGlassWave: update } : native,
    defineProps: () => ({ request: { host: 'workspace-1', width: 393, height: 852, from } }),
    defineEmits: () => () => { done++ },
    Date: { now: () => now },
    setTimeout: fn => { pending = fn; return 1 },
    clearTimeout: () => { pending = undefined }
  }, s => s.split('<script setup lang="ts">')[1].split('</script>')[0])
  return {
    tick(ms) { now = ms; const fn = pending; pending = undefined; fn?.() },
    stop: disposed, layers, done: () => done, pending: () => !!pending
  }
}

test('reversing a wave releases the previous Android lens once and cancels its next frame', () => {
  const frames = []
  const layer = mountedLayer((host, width) => { frames.push([host, width]); return 1 })
  layer.tick(620)
  assert.ok(layer.layers.value.length > 0)
  layer.stop()
  layer.stop()
  layer.tick(1100)
  assert.equal(layer.pending(), false)
  assert.equal(layer.done(), 0)
  assert.deepEqual(frames, [['workspace-1', 393], ['workspace-1', 393], ['workspace-1', 0]])
})

test('disabled animation exits immediately and an absent plugin falls back without retrying', () => {
  const reduced = mountedLayer(() => 0)
  assert.equal(reduced.done(), 1)
  assert.equal(reduced.pending(), false)
  let calls = 0
  const fallback = mountedLayer(() => { calls++; throw Error('old client') })
  fallback.tick(670)
  assert.ok(fallback.layers.value.length > 0)
  fallback.tick(7000)
  assert.equal(calls, 1)
  assert.equal(fallback.done(), 1)
  assert.equal(fallback.pending(), false)
})

test('a centre sweep keeps the pressed region steady while an edge sweep leaves no protected spot', () => {
  for (const [direction, radius] of [['center', 29], ['top', 0]]) {
    const samples = []
    const layer = mountedLayer((...args) => { samples.push(args[10]); return 1 }, direction)
    layer.tick(600)
    assert.deepEqual(samples, [radius, radius])
    layer.stop()
  }
})
